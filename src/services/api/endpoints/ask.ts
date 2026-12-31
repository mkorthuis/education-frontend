import axios, { AxiosError } from 'axios';
import axiosInstance from '../config/axios';
import { BASE_API_URL } from '../config/constants';

// Ask NH Education Facts: a visitor's question, answered by the backend from the site's data

export interface AskChart {
  title: string;
  kind: 'line' | 'bar';
  /** percent, dollars, count, number, or rate (a tax rate: dollars per $1,000 of property value) */
  unit: string;
  /** What the points are, e.g. "School year", "Class" or "Student group" */
  x_label: string;
  series: string[];
  /** One point per year or group, with a value per series (null where there's none) */
  points: { label: string; values: (number | null)[] }[];
  note?: string | null;
  /** The state test's results by year, drawn with the years the test changed and the year with no test */
  state_test?: boolean;
}

export interface AskTable {
  title: string;
  unit: string;
  columns: string[];
  /** Each column's unit (percent, dollars, count, number or rate); the first, the label column, is null */
  units: (string | null)[];
  rows: (number | string | null)[][];
  note?: string | null;
}

/** A page outside this site an answer relies on (a law, a study, an organization). The server only
 * returns links stored with its reference facts and national data, never one the AI wrote. */
export interface AskSource {
  label: string;
  url: string;
  /** The website, e.g. gc.nh.gov */
  site: string;
  /** When the fact was checked against this page (YYYY-MM-DD) */
  as_of?: string | null;
  /** What in the answer this source supports, one line per fact, written by AI with the answer */
  reasons?: string[];
}

export interface AskAnswer {
  /** answered, partial (part of the question), no_data (the site doesn't have it), general (an explanation
   * from general knowledge, not the site's data) or declined (off-topic or private) */
  status: 'answered' | 'partial' | 'no_data' | 'general' | 'declined';
  /** Plain-text paragraphs */
  answer: string[];
  charts: AskChart[];
  tables: AskTable[];
  /** Pages on this site, checked by the server */
  references: { label: string; path: string }[];
  follow_ups: string[];
  /** Missing from answers saved before outside sources existed */
  sources?: AskSource[];
  cached: boolean;
  /** Its conversation's link (/ask/<share_id>); none if it couldn't be saved */
  share_id?: string | null;
}

/** A turn of a shared conversation, as it was answered on the day it was asked */
export interface AskSharedTurn {
  share_id: string;
  question: string;
  deep: boolean;
  place: AskPlace | null;
  /** YYYY-MM-DD */
  asked_on: string;
  answer: AskAnswer;
}

export const ASK_MAX_LENGTH = 500;
/** Answers usually take 5 to 10 seconds; the visitor gets an error after this long */
export const ASK_TIMEOUT_MS = 45000;
/** Taking more time, the server allows 45 seconds, and 40 more for the usual answer if that fails */
export const ASK_DEEP_TIMEOUT_MS = 100000;

/** An earlier question on the Ask page and its answer, which a follow-up may refer to */
export interface AskEarlierTurn {
  question: string;
  answer: string[];
}

/** The district or school page a question was asked from: a question that names no place is about it */
export interface AskPlace {
  kind: 'district' | 'school';
  id: number;
}

/**
 * Reads the answer as it arrives: lines of JSON, {"partial": [paragraphs so far]} while it's being
 * written, then the answer, or {"detail"} if it failed. Spaces between lines keep the connection open.
 * A saved answer, or one from a server that doesn't stream, is just the answer, which reads the same.
 */
export const readAnswer = async (
  body: ReadableStream<Uint8Array> | string,
  onPartial: (paragraphs: string[]) => void,
  signal?: AbortSignal,
): Promise<AskAnswer> => {
  let answer: AskAnswer | null = null;
  // Shows the newest paragraphs among the lines; returns whatever's after the last whole line
  const readLines = (text: string): string => {
    const lines = text.split('\n');
    const rest = lines.pop() ?? '';
    let partial: string[] | null = null;
    for (const line of lines) {
      if (!line.trim()) continue;
      const value = JSON.parse(line);
      if (Array.isArray(value?.partial)) partial = value.partial;
      else answer = value;
    }
    if (partial) onPartial(partial);
    return rest;
  };

  if (typeof body === 'string') {
    readLines(`${body}\n`);
    return answer as unknown as AskAnswer;
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch (error) {
      // Canceled or timed out (axios's own errors, or the browser's abort when it doesn't pass them on),
      // or the connection dropped
      if (axios.isAxiosError(error) || axios.isCancel(error)) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw signal?.aborted ? error : new AxiosError('The answer took too long', AxiosError.ETIMEDOUT);
      }
      throw new AxiosError('The connection was lost', AxiosError.ERR_NETWORK);
    }
    if (chunk.done) break;
    rest = readLines(rest + decoder.decode(chunk.value, { stream: true }));
  }
  readLines(`${rest}${decoder.decode()}\n`);
  return answer as unknown as AskAnswer;
};

export const askApi = {
  /**
   * `history` is the page's earlier questions, oldest first, so "What about science?" knows what came
   * before. `deep` is Take More Time: Claude thinks longer, for complex questions. `onPartial` is given the
   * answer's paragraphs as they're written. `place` is the district or school page it was asked from.
   * `parent` is the share_id of the answer it follows: the server continues that saved conversation.
   */
  ask: async (
    question: string,
    history: AskEarlierTurn[],
    signal?: AbortSignal,
    deep = false,
    onPartial: (paragraphs: string[]) => void = () => {},
    place: AskPlace | null = null,
    parent: string | null = null,
  ): Promise<AskAnswer> => {
    // Fetch, which can hand over the answer as it arrives; the timeout runs until the last of it
    const response = await axiosInstance.post(
      `${BASE_API_URL}ask`,
      { question, history, stream: true, ...(deep && { deep: true }), ...(place && { place }), ...(parent && { parent }) },
      { timeout: deep ? ASK_DEEP_TIMEOUT_MS : ASK_TIMEOUT_MS, skipCache: true, signal, adapter: 'fetch', responseType: 'stream' },
    );
    return readAnswer(response.data, onPartial, signal);
  },

  /** Whether Take More Time has any of today's answers left (it has a set number a day) */
  moreTimeLeft: async (): Promise<boolean> => {
    const response = await axiosInstance.get<{ more_time: boolean }>(`${BASE_API_URL}ask/options`, { skipCache: true });
    return response.data.more_time;
  },

  /** A shared conversation, oldest first: the linked answer and the questions it followed */
  conversation: async (shareId: string): Promise<AskSharedTurn[]> => {
    const response = await axiosInstance.get(`${BASE_API_URL}ask/conversation/${encodeURIComponent(shareId)}`, { skipCache: true });
    return response.data.turns;
  },
};
