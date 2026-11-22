import { AskEarlierTurn, AskPlace } from '@/services/api/endpoints/ask';

// How a question reaches the Ask page

export const ASK_PATH = '/ask';

// A shared conversation's address ends with its last answer's share_id: /ask/k3J9xQ2mWb
const CHAT = '(?:\\/([A-Za-z0-9]{1,16}))?';
const ASK_ADDRESS = new RegExp(`^\\/ask${CHAT}\\/?$`);
const PLACE_ASK_ADDRESS = new RegExp(`^\\/(district|school)\\/(\\d+)\\/ask${CHAT}\\/?$`);

/**
 * The Ask page for a district's or school's questions (/district/111/ask), or for any place's (/ask);
 * with `chat`, the conversation that answer's share_id ends (/ask/k3J9xQ2mWb), which anyone with the
 * link sees as it was answered
 */
export const askPathFor = (place: AskPlace | null, chat?: string | null) =>
  `${place ? `/${place.kind}/${place.id}/ask` : ASK_PATH}${chat ? `/${chat}` : ''}`;

/** The district or school an Ask page is for, from its address; none for /ask */
export const placeAt = (pathname: string): AskPlace | null => {
  const match = pathname.match(PLACE_ASK_ADDRESS);
  return match ? { kind: match[1] as AskPlace['kind'], id: Number(match[2]) } : null;
};

/** The shared conversation an Ask page's address names, if any */
export const chatAt = (pathname: string): string | null =>
  pathname.match(PLACE_ASK_ADDRESS)?.[3] ?? pathname.match(ASK_ADDRESS)?.[1] ?? null;

/**
 * How a question opens the Ask page: in the history entry's state, not the address, which takes the
 * answer's share link once it's answered (see AskPage). `context` is the earlier questions it follows,
 * kept with it so a reload asks it the same way, and `parent` the share_id of the answer it follows,
 * whose saved conversation the server continues.
 */
export const askState = (question: string, context: AskEarlierTurn[] = [], deep = false, parent: string | null = null) =>
  ({ state: { question, context, deep, parent } });

/** The answer a history entry's question follows up, by its share_id */
export const parentIn = (state: unknown): string | null => {
  const parent = (state as { parent?: unknown } | null)?.parent;
  return typeof parent === 'string' && parent ? parent : null;
};

/** Whether two places are the same, or both none */
export const samePlace = (a: AskPlace | null, b: AskPlace | null) => a?.kind === b?.kind && a?.id === b?.id;

/** Whether a history entry's question is asked taking more time */
export const deepIn = (state: unknown): boolean => (state as { deep?: unknown } | null)?.deep === true;

/** The earlier questions a history entry's question follows */
export const contextIn = (state: unknown): AskEarlierTurn[] => {
  const context = (state as { context?: unknown } | null)?.context;
  return Array.isArray(context) ? context.filter((turn): turn is AskEarlierTurn => typeof turn?.question === 'string' && Array.isArray(turn?.answer)) : [];
};

/** The question a history entry carries, if any */
export const questionIn = (state: unknown): string => {
  const question = (state as { question?: unknown } | null)?.question;
  return typeof question === 'string' ? question.trim() : '';
};
