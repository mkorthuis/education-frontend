// The state's town enrollment report says it includes New Hampshire students who attend school in
// another state. For these districts it doesn't add up: its count matches only the students at New
// Hampshire schools, or whole grades that go out of state are missing. Checked December 30, 2026:
// - Chatham: 3 counted; the district's 2026 annual report lists 40, 14 of them at Fryeburg Academy.
// - Cornish: 29 or 30 high school students counted in 2024 and 2025; the district's own table lists
//   about 31 at New Hampshire schools and another 15 in Vermont.
// - Lyme: the count for grades 9-12 is within 2 of the students at Hanover High in each of the six
//   years its town reports give (76 and 76 in October 2025), and leaves out the 14 to 26 who go
//   elsewhere, nearly all in Vermont.
// - Monroe: about ten students in grade 8 and seven or fewer in all of grades 9-12, year
//   after year.
// - Rivendell: none of Orford's kindergarten to grade 5, who attend Samuel Morey in Vermont.
// - Rollinsford: 2 counted in grades 7-12, who attend Marshwood in Maine under a tuition agreement.
// - South Hampton: 16 counted in grades 9-12, the number at Winnacunnet, and none in the years its
//   high school students went to Massachusetts.
// The state does count these students for adequacy aid, by where they live: 291 in Rollinsford and 42 in
// Chatham for fiscal year 2026 (school year 2024-25), when this report shows 154 and 3. The same comparison
// suggests a smaller gap in a few other border districts (Bath, Piermont, Stewartstown), not noted yet.

export interface StudentCountNote {
  /** Who the count leaves out */
  note: string;
  /** Students moving to or from out-of-state schools made the count rise or fall, so its change isn't shown */
  hideChange?: boolean;
}

const leavesOut = (state: string): StudentCountNote => ({ note: `Students attending ${state} schools not included in NH DOE's enrollment report` });

const NOTES: Record<number, StudentCountNote> = {
  91: { ...leavesOut('Maine'), hideChange: true }, // Chatham
  115: leavesOut('Vermont'), // Cornish
  327: leavesOut('Vermont'), // Lyme
  365: leavesOut('Vermont'), // Monroe
  457: leavesOut('Vermont'), // Rivendell (Orford)
  463: { ...leavesOut('Maine'), hideChange: true }, // Rollinsford
  495: { ...leavesOut('Massachusetts'), hideChange: true }, // South Hampton
};

/** What the state's count of the district's students leaves out, where it's known to be short */
export const studentCountNote = (districtId: number | undefined): StudentCountNote | undefined =>
  (districtId === undefined ? undefined : NOTES[districtId]);
