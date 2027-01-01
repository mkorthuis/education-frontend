// What the parts of the property tax page's results share

/** The small grey type of notes and sources */
export const noteSx = { fontSize: '0.875rem', lineHeight: '20px', color: 'text.secondary' } as const;

/** The highlighted last line of both tables of a home's tax */
export const SCHOOL_TAXES_LINE = 'Your School Taxes';

/** What state and federal money is, largest first: of the $970 million in 2025-26's reports, adequacy aid is $697 million,
 * federal special education grants $51 million, the state's special education aid $49 million, Title I $44 million,
 * federal school meals money $31 million and building aid $22 million */
export const AID = 'State money is mostly adequacy aid, a grant toward the cost of each student\'s education, plus special education and school building aid. '
  + 'Federal money is mostly special education grants, Title I for schools with many low-income students, and school meals. SWEPT is counted with property taxes.';

/** 0 to 100 */
export const percentOf = (part: number, whole: number): number => (100 * part) / whole;
