import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from 'react-redux';
import { Alert, Box, Button, CircularProgress, Divider, GlobalStyles, Skeleton, Typography, useMediaQuery } from '@mui/material';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import { visuallyHidden } from '@/components/ds';
import { PAGE_WIDTH, type } from '@/theme/tokens';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { RootState } from '@/store/store';
import { askQuestion, AskTurn, clearTurns, contextFrom, loadConversation, removeTurn, selectAsk, setDraft } from '@/store/slices/askSlice';
import { selectCurrentDistrict, selectCurrentSchool } from '@/store/slices/locationSlice';
import { ASK_MAX_LENGTH, AskEarlierTurn, AskPlace } from '@/services/api/endpoints/ask';
import { LOOK_UP_HASH } from '@/features/search/placeOptions';
import { districtTitle } from '@/features/district/utils/labels';
import AskAnswerView, { AnswerInProgress } from './AskAnswerView';
import AskForm from './AskForm';
import { AI_NOTE, DECLINED_MESSAGE, MORE_TIME_LOADING_TEXT, ERRORS, EXAMPLE_QUESTIONS, LOADING_TEXT, PLACE_EXAMPLE, readyMessage } from './askCopy';
import { askPathFor, askState, chatAt, contextIn, deepIn, parentIn, placeAt, questionIn, samePlace } from './askRoute';
import MoreTimeToggle from './MoreTimeToggle';
import { usePlaceExamples } from './usePlaceExamples';
import { useReadyQuestions } from './useReadyQuestions';
import QuestionButtons from './QuestionButtons';
import { keepNames } from '@/components/ui/Untranslated';

// The Ask page: the visitor's questions and their answers, oldest first, with the question field
// under the latest. Each question is its own history entry (see askState), so Back and Forward step
// through them. Once a question is answered, its entry's address becomes the answer's link
// (/ask/k3J9xQ2mWb), which anyone can open to see the conversation as it was answered: a reload or a
// shared link loads it from the server, and a follow-up continues it. A district or school has its own
// Ask page (/district/111/ask), under its tabs, where a question that names no place is about it; each
// page shows only its own questions.

const STILL_WORKING_MS = 15000;
// Questions to try before anything is asked: two rows of three on wide screens
const MAX_EXAMPLES = 6;
// Room for the fixed header, and on a district's or school's page the tabs under it from tablets up
const HEADER_PX = 72;
const HEADER_WITH_TABS_PX = 128;
// For the page's own changes of address, which would otherwise scroll to the top as a new page does
// (see ScrollToTop): the page scrolls to the question itself
const KEEP_SCROLL = { keepScroll: true };

/** "Asked on November 22, 2026", for a question from a shared link: its answer is as it was that day */
const askedOnText = (date: string) =>
  `Asked on ${new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`;

/** Whether a question on the page is this one: the same words after the same earlier questions, asked the same way about the same place */
const isAsked = (turn: AskTurn, question: string, context: AskEarlierTurn[], deep: boolean, place: AskPlace | null) =>
  turn.question === question && turn.deep === deep && samePlace(turn.place, place)
  && turn.context.length === context.length && turn.context.every((earlier, index) => earlier.question === context[index].question);

/** The spinner and "still working" note while a question is being answered */
const Working: React.FC<{ deep: boolean; onCancel: () => void; onStillWorking: () => void }> = ({ deep, onCancel, onStillWorking }) => {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [stillWorking, setStillWorking] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => { setStillWorking(true); onStillWorking(); }, STILL_WORKING_MS);
    return () => window.clearTimeout(timer);
    // Once, when the question is asked
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
        {reduceMotion ? <HourglassEmptyOutlinedIcon aria-hidden fontSize="small" color="action" /> : <CircularProgress size={20} aria-hidden />}
        <Typography variant="body1">{stillWorking ? 'Still working. Thanks for waiting.' : deep ? MORE_TIME_LOADING_TEXT : LOADING_TEXT}</Typography>
      </Box>
      <Box aria-hidden>
        {['100%', '92%', '60%'].map(width => <Skeleton key={width} variant="text" width={width} animation={reduceMotion ? false : 'pulse'} />)}
      </Box>
      <Button onClick={onCancel} sx={{ mt: 1, textTransform: 'none' }}>Cancel</Button>
    </Box>
  );
};

const AskPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const navigate = useNavigate();
  const location = useLocation();
  const question = questionIn(location.state);
  const place = placeAt(location.pathname);
  const chat = chatAt(location.pathname);
  const path = askPathFor(place);
  const { turns: allTurns, moreTime, shared } = useAppSelector(selectAsk);
  // This page's questions: the questions on a district's Ask page are its own
  const turns = useMemo(() => allTurns.filter(turn => samePlace(turn.place, place)), [allTurns, place?.kind, place?.id]);
  // The latest answer on the page: a follow-up continues its saved conversation, and its link is the
  // page's address. None if it couldn't be saved; the follow-up then sends the earlier questions itself.
  const latestLink = [...turns].reverse().find(turn => turn.status === 'succeeded')?.shareId ?? null;
  const sharedHere = shared && shared.shareId === chat ? shared : null;
  const district = useAppSelector(selectCurrentDistrict);
  const school = useAppSelector(selectCurrentSchool);
  // The place's name once its page's data has loaded
  const placeName = place?.kind === 'district' ? (district?.id === place.id ? districtTitle(district.name) : null)
    : place?.kind === 'school' && school?.id === place.id ? school.name : null;
  const title = !place ? 'Ask About New Hampshire Schools' : `Ask About ${placeName ?? (place.kind === 'district' ? 'This District' : 'This School')}`;
  // The title names the place, so the intro needn't
  const intro = !place ? 'Ask about any district or school, or the whole state.'
    : place.kind === 'district' ? 'Ask about this district, or how it compares with other districts and the state.'
    : 'Ask about this school, or how it compares with other schools and the state.';
  const headerPx = place ? HEADER_WITH_TABS_PX : HEADER_PX;
  // Questions to try before anything is asked: about the place, once its data has loaded
  const placeExamples = usePlaceExamples(place);
  // Those with a checked answer already saved come first, and open it at once
  const readyQuestions = useReadyQuestions(place);
  const examples = [...readyQuestions.map(ready => ready.question), ...(place ? placeExamples : EXAMPLE_QUESTIONS)].slice(0, MAX_EXAMPLES);
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [announcement, setAnnouncement] = useState('');
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const requests = useRef(new Map<string, { abort: () => void }>());
  const sections = useRef(new Map<string, HTMLElement>());
  const statuses = useRef(new Map<string, AskTurn['status']>());
  // The link the address just took for a new answer, so taking it doesn't scroll back to the question
  const linked = useRef<string | null>(null);

  // Clear, then set, so a repeated message is announced again
  const announce = (message: string) => {
    setAnnouncement('');
    window.setTimeout(() => setAnnouncement(message), 100);
  };

  /** Brings a question to the top of the screen, focusing its heading when it's new */
  const showTurn = (id: string, focus: boolean) => {
    const section = sections.current.get(id);
    if (!section) return;
    if (focus) section.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    section.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  /**
   * Brings a question to the top of the screen once it's answered: until then there may be too little
   * under it to scroll that far. Not when the reader has already scrolled into the answer.
   */
  const settleOn = (id: string) => {
    const top = sections.current.get(id)?.getBoundingClientRect().top;
    if (top !== undefined && top >= headerPx) showTurn(id, false);
  };

  const focusField = (select = false) => {
    const field = fieldRef.current;
    if (!field) return;
    field.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    field.focus({ preventScroll: true });
    if (select) field.select();
  };

  const ask = (text: string, context: AskEarlierTurn[], deep: boolean, parent: string | null) => {
    const request = dispatch(askQuestion({ question: text, context, deep, place, parent }));
    requests.current.set(request.requestId, request);
    announce(deep ? MORE_TIME_LOADING_TEXT : 'Looking up the answer. This usually takes 5 to 10 seconds.');
    window.requestAnimationFrame(() => showTurn(request.requestId, true));
  };

  // The conversation a link names (a shared link, a reload, or Back to an answered question): bring it
  // into view if it's on the page, or load it, moving to its own page if it was asked on another
  const showChat = (shareId: string) => {
    const existing = store.getState().ask.turns.find(turn => turn.shareId === shareId && samePlace(turn.place, place));
    if (existing) {
      if (linked.current !== shareId) window.requestAnimationFrame(() => showTurn(existing.id, false));
      linked.current = null;
      return;
    }
    // From the top, wherever the page before was: its address may keep the scroll (see KEEP_SCROLL)
    window.scrollTo(0, 0);
    dispatch(loadConversation(shareId)).then(action => {
      if (!loadConversation.fulfilled.match(action)) return;
      const owner = action.payload[0].place;
      if (!samePlace(owner, place)) navigate(askPathFor(owner, shareId), { replace: true });
    });
  };

  // The question this history entry carries: ask it, unless it's already here (Back, Forward or a
  // return from a linked page), in which case bring its answer back into view
  useEffect(() => {
    if (!question) {
      if (chat) showChat(chat);
      return;
    }
    // The store's latest, not this render's, so a second run of this effect can't ask twice
    const current = store.getState().ask.turns;
    const context = contextIn(location.state);
    const deep = deepIn(location.state);
    const existing = [...current].reverse().find(turn => isAsked(turn, question, context, deep, place) && turn.status !== 'failed');
    if (existing) {
      window.requestAnimationFrame(() => showTurn(existing.id, false));
      return;
    }
    if (question.length > ASK_MAX_LENGTH) {
      dispatch(setDraft(question));
      announce(ERRORS.tooLong.message);
      return;
    }
    current.filter(turn => isAsked(turn, question, context, deep, place)).forEach(turn => dispatch(removeTurn(turn.id)));
    ask(question, context, deep, parentIn(location.state));
    // Once per history entry
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // Announce each answer as it arrives; the latest's link becomes the address, to copy and share
  useEffect(() => {
    turns.forEach((turn, index) => {
      const was = statuses.current.get(turn.id);
      statuses.current.set(turn.id, turn.status);
      if (was !== 'loading' || turn.status === 'loading') return;
      const isLatest = index === turns.length - 1;
      if (turn.status === 'succeeded' && turn.response) {
        announce(turn.response.status === 'declined' ? DECLINED_MESSAGE : readyMessage(turn.response));
        if (turn.shareId && isLatest) {
          linked.current = turn.shareId;
          navigate(askPathFor(place, turn.shareId), { replace: true, state: KEEP_SCROLL });
        }
      } else if (turn.status === 'failed' && turn.error) {
        announce(ERRORS[turn.error].message);
      }
      if (isLatest) window.requestAnimationFrame(() => settleOn(turn.id));
    });
  }, [turns]);

  /**
   * Each question gets its own history entry, which asks it after the questions answered on the page,
   * continuing the latest answer's conversation, taking more time if that's switched on. Its address
   * is the conversation's until its own answer's link takes its place.
   */
  const submit = (text: string) => {
    const { state } = askState(text, contextFrom(turns), moreTime, latestLink);
    navigate(askPathFor(place, latestLink), { state: { ...state, ...KEEP_SCROLL } });
  };

  const tryExample = (text: string) => {
    const ready = readyQuestions.find(({ question: asked }) => asked === text);
    if (ready) navigate(askPathFor(place, ready.chat));
    else submit(text);
  };

  const retry = (turn: AskTurn) => {
    dispatch(removeTurn(turn.id));
    ask(turn.question, turn.context, turn.deep, turn.parent);
  };

  const edit = (turn: AskTurn) => {
    dispatch(setDraft(turn.question));
    window.requestAnimationFrame(() => focusField(true));
  };

  const cancel = (turn: AskTurn) => {
    requests.current.get(turn.id)?.abort();
    announce('Question canceled.');
    // So Back or a reload doesn't ask it again: the address goes back to the conversation before it
    if (turn.question === question) navigate(askPathFor(place, turn.parent), { replace: true });
    window.requestAnimationFrame(() => focusField());
  };

  const startOver = () => {
    turns.forEach(turn => requests.current.get(turn.id)?.abort());
    dispatch(clearTurns());
    navigate(path, { replace: true });
    announce('Questions cleared.');
    window.requestAnimationFrame(() => focusField());
  };

  const errorActions = (turn: AskTurn) => {
    const action = turn.error ? ERRORS[turn.error].action : 'retry';
    if (action === 'retry') return <Button onClick={() => retry(turn)} sx={{ textTransform: 'none' }}>Try Again</Button>;
    if (action === 'edit') return <Button onClick={() => edit(turn)} sx={{ textTransform: 'none' }}>Edit Your Question</Button>;
    return (
      <>
        <Button component={RouterLink} to={`/${LOOK_UP_HASH}`} sx={{ textTransform: 'none' }}>Look Up a Place</Button>
        <Button component={RouterLink} to="/state" sx={{ textTransform: 'none' }}>See Statewide Data</Button>
      </>
    );
  };

  const hasTurns = turns.length > 0;
  const loading = turns.some(turn => turn.status === 'loading');

  return (
    // The full width of the page; only an answer's paragraphs keep to reading width
    <Box sx={{ width: '100%', maxWidth: PAGE_WIDTH, py: 3 }}>
      {/* Keep focused and scrolled-to items clear of the fixed header */}
      <GlobalStyles styles={{ html: { scrollPaddingTop: headerPx } }} />
      <Typography component="h1" sx={{ ...type.pageTitle, mb: 1 }}>{keepNames(title, [district?.name, school?.name])}</Typography>
      <Typography variant="body1" sx={{ mb: 4 }}>
        {intro} Answers use this site's data, with charts, tables and links to the sources.
      </Typography>

      {turns.map(turn => (
        <Box
          key={turn.id}
          component="section"
          aria-labelledby={`question-${turn.id}`}
          aria-busy={turn.status === 'loading'}
          ref={(element: HTMLElement | null) => { if (element) sections.current.set(turn.id, element); else sections.current.delete(turn.id); }}
          // A little room under the header, which the page's scroll padding already clears
          sx={{ scrollMarginTop: '16px' }}
        >
          <Box sx={{ borderLeft: '3px solid', borderColor: 'grey.300', pl: 1.5, mb: 3 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.8125rem' }}>
              {turn.askedOn ? askedOnText(turn.askedOn) : 'You asked'}{turn.deep ? ', taking more time' : ''}
            </Typography>
            <Typography
              id={`question-${turn.id}`}
              component="h2"
              tabIndex={-1}
              sx={{ fontSize: '1.125rem', fontWeight: 600, lineHeight: 1.4, m: 0, overflowWrap: 'anywhere', '&:focus': { outline: 'none' } }}
            >
              {turn.question}
            </Typography>
          </Box>

          {/* Its text shows as it's written */}
          {turn.status === 'loading' && (turn.partial.length > 0
            ? <AnswerInProgress paragraphs={turn.partial} onCancel={() => cancel(turn)} />
            : <Working deep={turn.deep} onCancel={() => cancel(turn)} onStillWorking={() => announce('Still working.')} />)}

          {turn.status === 'failed' && turn.error && (
            <Alert severity={ERRORS[turn.error].severity} role="none" action={<Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>{errorActions(turn)}</Box>}
              sx={{ alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' }, '& .MuiAlert-action': { ml: { xs: 0, sm: 'auto' }, pl: { xs: 0, sm: 2 } } }}>
              {ERRORS[turn.error].message}
            </Alert>
          )}

          {turn.status === 'succeeded' && turn.response?.status === 'declined' && (
            <Alert severity="info" role="none" action={<Button onClick={() => edit(turn)} sx={{ textTransform: 'none' }}>Edit Your Question</Button>}
              sx={{ alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
              {DECLINED_MESSAGE}
            </Alert>
          )}

          {turn.status === 'succeeded' && turn.response && turn.response.status !== 'declined' && (
            <AskAnswerView answer={turn.response} onAsk={submit} />
          )}

          <Divider sx={{ my: 5 }} />
        </Box>
      ))}

      {/* A shared link's conversation, while it loads or if it can't be shown */}
      {sharedHere?.status === 'loading' && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 4 }}>
          <CircularProgress size={20} aria-hidden />
          <Typography variant="body1">Loading the conversation…</Typography>
        </Box>
      )}
      {sharedHere?.status === 'missing' && (
        <Alert severity="info" role="none" sx={{ mb: 4 }}>
          That conversation wasn&apos;t found. Links to answers last a year. Ask your own question below.
        </Alert>
      )}
      {sharedHere?.status === 'failed' && (
        <Alert severity="error" role="none" sx={{ mb: 4, alignItems: 'center' }}
          action={<Button onClick={() => chat && dispatch(loadConversation(chat))} sx={{ textTransform: 'none' }}>Try Again</Button>}>
          The conversation couldn&apos;t be loaded.
        </Alert>
      )}

      <Box component="section" aria-labelledby="ask-form-heading">
        <Typography id="ask-form-heading" component="h2" sx={hasTurns ? { ...type.sectionTitle, m: 0, mb: 2 } : visuallyHidden}>
          {hasTurns ? 'Continue the Discussion' : 'Your Question'}
        </Typography>
        <AskForm
          id="ask-question"
          label={hasTurns ? 'Ask your next question' : 'Your question'}
          onAsk={submit}
          onMessage={announce}
          fieldRef={fieldRef}
          disabled={loading}
          controls={<MoreTimeToggle />}
          // A district's or school's page: an example that needn't name it, showing as on its overview
          placeholder={place ? PLACE_EXAMPLE : undefined}
          showExample={Boolean(place)}
        />

        {/* Only before anything is asked on the page */}
        {!hasTurns && examples.length > 0 && (
          <>
            <Typography id="ask-examples" variant="body1" sx={{ mt: 3, mb: 1 }}>Or try one of these:</Typography>
            <QuestionButtons labelledBy="ask-examples" questions={examples} onAsk={tryExample} columns={3} />
          </>
        )}

        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>{AI_NOTE}</Typography>
        {hasTurns && (
          <Button onClick={startOver} sx={{ mt: 2, textTransform: 'none' }}>Clear All Questions</Button>
        )}
      </Box>

      {/* The one place this page announces anything */}
      <Box role="status" aria-live="polite" aria-atomic="true" sx={visuallyHidden}>{announcement}</Box>
    </Box>
  );
};

export default AskPage;
