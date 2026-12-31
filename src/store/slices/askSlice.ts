import { createAction, createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import axios from 'axios';
import { RootState } from '@/store/store';
import { AskAnswer, askApi, AskEarlierTurn, AskPlace, AskSharedTurn } from '@/services/api/endpoints/ask';
import { trackEvent } from '@/utils/analytics';

// The Ask page's questions and answers, oldest first. Kept in memory only (never in browser storage,
// since family devices are shared), so Back from a linked page brings the answers back without asking
// again. Each answer's conversation is saved on the server with a link (its share_id), so a reload,
// or anyone with the link, loads it from there (loadConversation).

/** What went wrong, which picks the message the page shows */
export type AskErrorKind = 'limit' | 'unavailable' | 'tooLong' | 'network' | 'timeout' | 'server';

export interface AskTurn {
  /** The request's id */
  id: string;
  question: string;
  /** The earlier questions it was asked after, sent again if it's retried */
  context: AskEarlierTurn[];
  /** Asked taking more time, which a retry keeps */
  deep: boolean;
  /** The district or school whose Ask page it was asked on, which a retry keeps; that page shows only its own questions */
  place: AskPlace | null;
  /** The answer it followed up, by its share_id, which a retry keeps; the server continues that conversation */
  parent: string | null;
  status: 'loading' | 'succeeded' | 'failed';
  /** The answer's paragraphs written so far, while it's loading */
  partial: string[];
  response: AskAnswer | null;
  error: AskErrorKind | null;
  /** Its conversation's link, once it's answered and saved */
  shareId: string | null;
  /** The day it was answered (YYYY-MM-DD), for a turn loaded from a link: the answer is as it was then */
  askedOn: string | null;
}

/** A shared conversation being loaded from its link, or one that couldn't be */
export interface AskSharedLoad {
  shareId: string;
  status: 'loading' | 'missing' | 'failed';
}

export interface AskState {
  /** What's in the question field, sent or not; the home page and the Ask page share it */
  draft: string;
  turns: AskTurn[];
  /** Whether the next question is asked taking more time */
  moreTime: boolean;
  /** Whether Take More Time has any of today's answers left; assumed so until the server says it hasn't */
  moreTimeLeft: boolean;
  /** A shared conversation being loaded, or that couldn't be; none once it's on the page */
  shared: AskSharedLoad | null;
}

// The page keeps the latest questions; older ones drop off the top
export const MAX_TURNS = 10;
// How many earlier questions a new one brings, for follow-ups like "What about science?": every one
// still on the page
export const MAX_CONTEXT = MAX_TURNS;

/** The answered questions on the page, oldest first, as a follow-up's context. Declined and failed ones don't count. */
export const contextFrom = (turns: AskTurn[]): AskEarlierTurn[] =>
  turns
    .filter(turn => turn.status === 'succeeded' && turn.response && turn.response.status !== 'declined')
    .slice(-MAX_CONTEXT)
    .map(turn => ({ question: turn.question, answer: turn.response!.answer }));

/** A question, the earlier ones it follows, whether it's asked taking more time, the page it's about and the answer it follows */
export interface AskRequest {
  question: string;
  context: AskEarlierTurn[];
  deep?: boolean;
  place?: AskPlace | null;
  parent?: string | null;
}

const initialState: AskState = { draft: '', turns: [], moreTime: false, moreTimeLeft: true, shared: null };

const samePlace = (a: AskPlace | null, b: AskPlace | null) => a?.kind === b?.kind && a?.id === b?.id;

/** A shared conversation's turns as the page keeps them: answered, each after the ones before it */
const sharedTurns = (shared: AskSharedTurn[]): AskTurn[] =>
  shared.reduce<AskTurn[]>((turns, turn) => [...turns, {
    id: `shared-${turn.share_id}`,
    question: turn.question,
    context: contextFrom(turns),
    deep: turn.deep,
    place: turn.place,
    parent: turns.length ? turns[turns.length - 1].shareId : null,
    status: 'succeeded',
    partial: [],
    response: turn.answer,
    error: null,
    shareId: turn.share_id,
    askedOn: turn.asked_on,
  }], []);

const errorKind = (error: unknown): AskErrorKind => {
  if (!axios.isAxiosError(error)) return 'server';
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'timeout';
  if (!error.response) return 'network';
  if (error.response.status === 429) return 'limit';
  if (error.response.status === 503) return 'unavailable';
  if (error.response.status === 400) return 'tooLong';
  return 'server';
};

/** More of a question's answer, written so far */
export const showPartial = createAction<{ id: string; paragraphs: string[] }>('ask/showPartial');

export const askQuestion = createAsyncThunk<AskAnswer, AskRequest, { rejectValue: AskErrorKind }>(
  'ask/askQuestion',
  async ({ question, context, deep = false, place = null, parent = null }, { signal, rejectWithValue, dispatch, requestId }) => {
    // How Ask is used and how it does, never what was asked
    const asked = { follow_up: context.length > 0, more_time: deep };
    trackEvent('ask_question', asked);
    const failed = (kind: AskErrorKind) => {
      trackEvent('ask_failed', { ...asked, reason: signal.aborted ? 'canceled' : kind });
      return rejectWithValue(kind);
    };
    try {
      const answer = await askApi.ask(question, context, signal, deep, paragraphs => dispatch(showPartial({ id: requestId, paragraphs })), place, parent);
      // An answer with no text is no answer
      if (!answer || !Array.isArray(answer.answer) || answer.answer.length === 0) return failed('server');
      trackEvent('ask_answer', { ...asked, status: answer.status, cached: answer.cached });
      return answer;
    } catch (error) {
      return failed(errorKind(error));
    }
  }
);

/** Asks the server whether Take More Time has any of today's answers left */
export const checkMoreTime = createAsyncThunk('ask/checkMoreTime', () => askApi.moreTimeLeft());

/** A shared conversation from its link; 'missing' if there's none (or it's past a year), 'failed' if it couldn't be loaded */
export const loadConversation = createAsyncThunk<AskSharedTurn[], string, { rejectValue: AskSharedLoad['status'] }>(
  'ask/loadConversation',
  async (shareId, { rejectWithValue }) => {
    try {
      const turns = await askApi.conversation(shareId);
      if (!Array.isArray(turns) || turns.length === 0) return rejectWithValue('missing');
      return turns;
    } catch (error) {
      return rejectWithValue(axios.isAxiosError(error) && (error.response?.status === 404 || error.response?.status === 422) ? 'missing' : 'failed');
    }
  }
);

const askSlice = createSlice({
  name: 'ask',
  initialState,
  reducers: {
    setDraft: (state, action: PayloadAction<string>) => {
      state.draft = action.payload;
    },
    /** Drops one question, such as a failed one about to be asked again */
    removeTurn: (state, action: PayloadAction<string>) => {
      state.turns = state.turns.filter(turn => turn.id !== action.payload);
    },
    setMoreTime: (state, action: PayloadAction<boolean>) => {
      state.moreTime = action.payload;
    },
    /** Start over: no questions, an empty field */
    clearTurns: (state) => {
      state.turns = [];
      state.draft = '';
      state.shared = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(askQuestion.pending, (state, action) => {
        const { question, context, deep = false, place = null, parent = null } = action.meta.arg;
        state.turns.push({ id: action.meta.requestId, question, context, deep, place, parent, status: 'loading', partial: [], response: null, error: null, shareId: null, askedOn: null });
        state.turns = state.turns.slice(-MAX_TURNS);
        // The question moves into the thread; the field is ready for the next one
        state.draft = '';
      })
      .addCase(showPartial, (state, action) => {
        const turn = state.turns.find(item => item.id === action.payload.id);
        if (turn?.status === 'loading') turn.partial = action.payload.paragraphs;
      })
      .addCase(askQuestion.fulfilled, (state, action) => {
        const turn = state.turns.find(item => item.id === action.meta.requestId);
        if (!turn) return;
        turn.status = 'succeeded';
        turn.partial = [];
        turn.response = action.payload;
        turn.shareId = action.payload.share_id ?? null;
      })
      .addCase(askQuestion.rejected, (state, action) => {
        const turn = state.turns.find(item => item.id === action.meta.requestId);
        if (!turn) return;
        if (action.meta.aborted) {
          // Canceled: the question goes back in the field to edit
          state.turns = state.turns.filter(item => item.id !== turn.id);
          if (!state.draft) state.draft = turn.question;
          return;
        }
        turn.status = 'failed';
        turn.partial = [];
        turn.error = action.payload ?? 'server';
      })
      // If it can't be checked, the switch stays: the server gives the usual answer once there are none left
      .addCase(checkMoreTime.fulfilled, (state, action) => {
        state.moreTimeLeft = action.payload !== false;
        if (!state.moreTimeLeft) state.moreTime = false;
      })
      .addCase(loadConversation.pending, (state, action) => {
        state.shared = { shareId: action.meta.arg, status: 'loading' };
      })
      .addCase(loadConversation.fulfilled, (state, action) => {
        // The link's conversation takes the place of its page's questions
        const loaded = sharedTurns(action.payload);
        const place = loaded[0].place;
        state.turns = [...state.turns.filter(turn => !samePlace(turn.place, place)), ...loaded].slice(-MAX_TURNS);
        state.shared = null;
      })
      .addCase(loadConversation.rejected, (state, action) => {
        state.shared = { shareId: action.meta.arg, status: action.payload ?? 'failed' };
      });
  },
});

export const { setDraft, setMoreTime, removeTurn, clearTurns } = askSlice.actions;
export const selectAsk = (state: RootState) => state.ask;
export default askSlice.reducer;
