// The state's town enrollment report says it includes New Hampshire students who attend school in
// another state. For these districts it doesn't add up: its count matches only the students at New
// Hampshire schools, or whole grades that go out of state are missing. Checked December 30, 2026:
// - Bath: 51 counted in grades 7-12 in 2024-25; its town report has about 61 tuition students (full-time
//   equivalent), some of whom may choose St. Johnsbury Academy in Vermont.
// - Chatham: 3 counted; the district's 2026 annual report lists 40, 14 of them at Fryeburg Academy.
// - Cornish: 29 or 30 high school students counted in 2024 and 2025; the district's own table lists
//   about 31 at New Hampshire schools and another 15 in Vermont.
// - Lyme: the count for grades 9-12 is within 2 of the students at Hanover High in each of the six
//   years its town reports give (76 and 76 in October 2025), and leaves out the 14 to 26 who go
//   elsewhere, nearly all in Vermont.
// - Monroe: about ten students in grade 8 and seven or fewer in all of grades 9-12, year
//   after year.
// - Piermont: 12 counted in grades 9-12 in 2025-26; its budget lists 19 tuition students, who may choose
//   Oxbow, St. Johnsbury or Thetford in Vermont.
// - Rivendell: none of Orford's kindergarten to grade 5, who attend Samuel Morey in Vermont.
// - Rollinsford: 2 counted in grades 7-12, who attend Marshwood in Maine under a tuition agreement.
// - South Hampton: 16 counted in grades 9-12, the number at Winnacunnet, and none in the years its
//   high school students went to Massachusetts.
// The state does count these students for adequacy aid, by where they live: 291 in Rollinsford and 42 in
// Chatham for fiscal year 2026 (school year 2024-25), when this report shows 154 and 3. Of 233
// towns, nine have more students in the aid count than in the report in every year from FY2020 to FY2027:
// the seven above that aren't Chatham or South Hampton, Stewartstown (whose students may choose Canaan in
// Vermont) and Croydon, which sends none to another state that we know of and isn't noted here.

export interface StudentCountNote {
  /** Who the count leaves out */
  note: string;
  /** Students moving to or from out-of-state schools made the count rise or fall, so its change isn't shown */
  hideChange?: boolean;
}

const leavesOut = (state: string): StudentCountNote => ({ note: `Students attending ${state} schools not included in NH DOE's enrollment report` });

/** The note as a sentence of its own: "Students attending Vermont schools aren't included in NH DOE's enrollment report." */
export const countSentence = ({ note }: StudentCountNote): string => `${note.replace(' not included', " aren't included")}.`;

const NOTES: Record<number, StudentCountNote> = {
  39: leavesOut('Vermont'), // Bath
  91: { ...leavesOut('Maine'), hideChange: true }, // Chatham
  115: leavesOut('Vermont'), // Cornish
  327: leavesOut('Vermont'), // Lyme
  365: leavesOut('Vermont'), // Monroe
  435: leavesOut('Vermont'), // Piermont
  457: leavesOut('Vermont'), // Rivendell (Orford)
  463: { ...leavesOut('Maine'), hideChange: true }, // Rollinsford
  495: { ...leavesOut('Massachusetts'), hideChange: true }, // South Hampton
  501: leavesOut('Vermont'), // Stewartstown
};

/** What the state's count of the district's students leaves out, where it's known to be short */
export const studentCountNote = (districtId: number | undefined): StudentCountNote | undefined =>
  (districtId === undefined ? undefined : NOTES[districtId]);
