import { compactDollars } from './tenYears';

// What the numbers under a town's school taxes don't show by themselves: notes below the list, and where its tuition goes.
// Most notes are worked out from the district's DOE-25, each said only where the figures call for it. A few facts the
// report can't give are below.

/** What a district paid other districts and schools for its students in a year (/finance/tuition-paid) */
export interface TuitionPaid {
  year: number;
  regular: number;
  vocational: number;
}

/** What the notes need of a district's report */
export interface NoteFacts {
  district_id: number;
  name: string;
  /** The report's fiscal year (2026: 2025-26) */
  year: number;
  /** General fund spending in dollars, by kind and altogether, without money put into savings */
  amounts: Record<string, number>;
  total: number;
  /** Put into the district's trust and reserve funds */
  savings: number;
}

/** The districts with notes so far: SAU 9 and SAU 13. The rules hold for any; add the rest once these read well. */
const WITH_NOTES = new Set([
  5, 35, 91, 113, 159, 236, 271, // SAU 9: Albany, Bartlett, Chatham, Conway, Eaton, Hart's Location, Jackson
  187, 333, 525, // SAU 13: Freedom, Madison, Tamworth
]);
export const hasNotes = (districtId: number): boolean => WITH_NOTES.has(districtId);

/**
 * Where a district's tuition goes, in 2025-26. From SAU 9's list of tuition contracts (sau9.org/tuitions, read December
 * 31, 2026) but for Chatham (its 2026 annual report: MSAD 72 to grade 8, then Fryeburg Academy), and Tamworth's second
 * school (its 2026-27 agreement with Moultonborough Academy, and the one before).
 */
const GOES_TO: Record<number, string> = {
  5: "Conway's schools",
  35: 'Kennett High School',
  91: 'schools in Maine',
  159: "Conway's schools",
  187: 'Kennett Middle and Kennett High',
  236: "Bartlett's school",
  271: "Bartlett's school (grades 7 and 8) and Kennett High",
  333: 'Kennett Middle and Kennett High',
  525: 'Kennett High and Moultonborough Academy',
};

/** What the report can't say, by district and the fiscal year it's true of */
const BY_HAND: Record<number, { year: number; note: string; replaces?: 'savings' }[]> = {
  // Its 2025-26 DOE-25 has $6.37M for buildings, with $1,324,619 taken from the facilities maintenance fund and spent. From
  // 2015-16 to 2023-24 buildings cost $4.6M to $5.4M a year in 2026 dollars, with under $0.2M from the fund. One repair it
  // paid for is the middle school's walls ($590,990: Facilities Committee minutes, April 22 and August 21, 2025). In place
  // of the note on what it put into savings, which the assumptions cover.
  113: [{ year: 2026, replaces: 'savings', note: 'Buildings is higher than usual because of about $1.3M in repairs paid from savings.' }],
  // Budgets of $968,989 and $1,291,161 (2026 annual report)
  91: [{ year: 2026, note: "Chatham's 26/27 budget is 33% higher than 25/26's, so this bill may be split differently than shown." }],
};

/**
 * What a district's tuition line is, naming where it goes where that's known. A district that runs no school has no
 * principal's office.
 */
export const tuitionTip = (district: { district_id: number; name: string }, spending: Record<string, number>): string => {
  const goesTo = GOES_TO[district.district_id] ?? "other districts' schools";
  const pays = spending.principals ? `What ${district.name} pays for its students at ${goesTo}.` : `${district.name} has no schools of its own, so it pays for its students at ${goesTo}.`;
  return `${pays} It also covers buildings, offices and other costs there. Tuition for special education is under Special Education.`;
};

export const benefitsNote = (name: string): string => `${name} reports staff benefits on their own line. Most districts count them under Teaching and other lines.`;

/** The notes for a district, most useful first */
export const spendingNotes = ({ district_id, name, year, amounts, total, savings }: NoteFacts): string[] => {
  const notes: string[] = [];
  const written = (BY_HAND[district_id] ?? []).filter(entry => entry.year === year);
  if (amounts.benefits) {
    notes.push(benefitsNote(name));
  }
  const saved = total > 0 ? savings / total : 0;
  if (saved >= 0.05 && !written.some(entry => entry.replaces === 'savings')) {
    notes.push(`${name} also put ${compactDollars(savings)} into savings, equal to ${Math.round(100 * saved)}% of its spending. It isn't included.`);
  }
  return [...notes, ...written.map(entry => entry.note)];
};
