import { compactDollars } from './tenYears';

// What the numbers under a town's school taxes don't show by themselves: notes below the list, and where its tuition goes.
// Some are worked out here from the district's DOE-25, each said only where the figures call for it. What the report can't
// say is written by hand in the backend, with its source: assets/spending-notes/spending-notes.csv there.

/** What a district paid other districts and schools for its students in a year (/finance/tuition-paid) */
export interface TuitionPaid {
  year: number;
  regular: number;
  vocational: number;
}

/** A row written by hand (/finance/spending-notes) */
export interface WrittenNote {
  /** note: a sentence; tuition: where the students it pays tuition for go */
  kind: 'note' | 'tuition';
  /** The fiscal year of the report it's about */
  year: number;
  text: string;
}

/** What the notes need of a district and its report */
export interface NoteFacts {
  name: string;
  /** The report's fiscal year (2026: 2025-26) */
  year: number;
  /** General fund spending in dollars, by kind and altogether, without money put into savings */
  amounts: Record<string, number>;
  total: number;
  /** Put into the district's trust and reserve funds */
  savings: number;
  written: WrittenNote[];
}

/**
 * What a district's tuition line is, naming where it goes where that's known: as of its report, or the last year before it
 * that was looked up. A district that runs no school has no principal's office.
 */
export const tuitionTip = ({ name, year, amounts, written }: NoteFacts): string => {
  const [known] = written.filter(note => note.kind === 'tuition' && note.year <= year).sort((a, b) => b.year - a.year);
  const goesTo = known?.text ?? "other districts' schools";
  const pays = amounts.principals ? `What ${name} pays for its students at ${goesTo}.` : `${name} has no schools of its own, so it pays for its students at ${goesTo}.`;
  return `${pays} It also covers buildings, offices and other costs there. Tuition for special education is under Special Education.`;
};

// Less than this put into savings isn't worth a note: the assumptions say it's left out
const A_LOT_SAVED = 0.1;

/** The notes for a district, most useful first. `one` is false where the town pays into two, so each says whose it is. */
export const spendingNotes = ({ name, year, amounts, total, savings, written }: NoteFacts, one = true): string[] => {
  const saved = total > 0 ? savings / total : 0;
  return [
    ...(amounts.benefits ? [`${name} reports some staff benefits on their own line. Most districts count them under Teaching and other lines.`] : []),
    ...(saved >= A_LOT_SAVED ? [`${name} also put ${compactDollars(savings)} into savings, equal to ${Math.round(100 * saved)}% of its spending. It isn't included.`] : []),
    ...written.filter(note => note.kind === 'note' && note.year === year).map(note => (one || note.text.startsWith(name) ? note.text : `${name}: ${note.text}`)),
  ];
};
