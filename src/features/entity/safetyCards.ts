import { shortYear } from '@/features/state/utils/phrases';
import {
  calculatePer100Students,
  calculatePercentageDifference,
  EARLIEST_YEAR,
  IN_SCHOOL_SUSPENSION_TYPE,
  OUT_OF_SCHOOL_SUSPENSION_TYPE,
} from '@/utils/safetyCalculations';

// What the safety page's cards say for a school or district in a year, beside the state. Plain
// functions: the cards draw them, and the pages written at build time (src/seo) print them as text.

export type SafetyCardKey = 'bullying' | 'harassment' | 'suspension' | 'restraint' | 'truancy' | 'serious';

/** A card's lines: the count, the note under it, and how it compares with the state */
export interface SafetyCardModel {
  key: SafetyCardKey;
  title: string;
  headline: string;
  note?: string;
  comparison?: string;
}

type Count = number | null | undefined;
interface EnrollmentRow { year: number; total_enrollment?: Count }

/** A place's rows, or the state's, of each kind the cards count */
export interface SafetyCardRows {
  bullying: { year: number; investigated_actual?: Count; reported?: Count }[];
  harassment: { year: number; incident_count?: Count; student_impact_count?: Count }[];
  disciplineCount: { year: number; count?: Count; count_type: { id: number } }[];
  restraint: { year: number; generated?: Count; closed_investigation?: Count }[];
  truancy: { year: number; count?: Count }[];
  enrollment: EnrollmentRow[];
}

/** Serious safety events of every year, which the card adds up */
export type SeriousSafetyRows = { year: number; count: number }[];

export interface DisciplineCountType { id: number; name: string }

const inYear = <T extends { year: number }>(rows: T[], year: number): T[] => rows.filter(row => row.year === year);
const total = <T>(rows: T[], value: (row: T) => Count): number => rows.reduce((sum, row) => sum + (value(row) || 0), 0);
const enrollmentIn = (rows: EnrollmentRow[], year: number): number => rows.find(row => row.year === year)?.total_enrollment || 0;
const plural = (count: number, word: string): string => `${word}${count === 1 ? '' : 's'}`;

/** "12% Higher Than State Average", by each place's count per 100 students */
const comparedWithState = (count: number, enrollment: number, stateCount: number, stateEnrollment: number): string => {
  const difference = calculatePercentageDifference(calculatePer100Students(count, enrollment), calculatePer100Students(stateCount, stateEnrollment));
  return `${difference === 0 ? 'Same as' : difference > 0 ? `${difference}% Higher Than` : `${-difference}% Lower Than`} State Average`;
};

type Pair<K extends keyof SafetyCardRows> = Pick<SafetyCardRows, K | 'enrollment'>;

export const bullyingCard = (place: Pair<'bullying'>, state: Pair<'bullying'>, year: number): SafetyCardModel => {
  const rows = inYear(place.bullying, year);
  const actual = total(rows, row => row.investigated_actual);
  const reported = total(rows, row => row.reported);
  const stateActual = total(inYear(state.bullying, year), row => row.investigated_actual);
  return {
    key: 'bullying',
    title: 'Bullying',
    headline: `${actual === 0 ? 'No' : actual} Bullying ${plural(actual, 'Incident')} In ${shortYear(year)}`,
    note: `(${reported === 0 ? 'None' : reported} Reported)`,
    comparison: comparedWithState(actual, enrollmentIn(place.enrollment, year), stateActual, enrollmentIn(state.enrollment, year)),
  };
};

export const harassmentCard = (place: Pair<'harassment'>, state: Pair<'harassment'>, year: number): SafetyCardModel => {
  const rows = inYear(place.harassment, year);
  const incidents = total(rows, row => row.incident_count);
  const impacted = total(rows, row => row.student_impact_count);
  const stateIncidents = total(inYear(state.harassment, year), row => row.incident_count);
  return {
    key: 'harassment',
    title: 'Harassments',
    headline: `${incidents === 0 ? 'No' : incidents} Harassment ${plural(incidents, 'Incident')} In ${shortYear(year)}`,
    note: `(${impacted === 0 ? 'No' : impacted} Impacted ${plural(impacted, 'Student')})`,
    comparison: comparedWithState(incidents, enrollmentIn(place.enrollment, year), stateIncidents, enrollmentIn(state.enrollment, year)),
  };
};

/** In-school and out-of-school suspensions together, with the out-of-school ones in the note */
export const suspensionCard = (place: Pair<'disciplineCount'>, state: Pair<'disciplineCount'>, countTypes: DisciplineCountType[], year: number): SafetyCardModel => {
  const inSchool = countTypes.find(type => type.name.includes(IN_SCHOOL_SUSPENSION_TYPE));
  const outOfSchool = countTypes.find(type => type.name.includes(OUT_OF_SCHOOL_SUSPENSION_TYPE));
  const counts = (rows: SafetyCardRows['disciplineCount']) => {
    const ofType = (type?: DisciplineCountType) => inYear(rows, year).find(row => row.count_type.id === type?.id)?.count || 0;
    return { inSchool: ofType(inSchool), outOfSchool: ofType(outOfSchool) };
  };
  const own = counts(place.disciplineCount);
  const stateCounts = counts(state.disciplineCount);
  const suspensions = own.inSchool + own.outOfSchool;
  return {
    key: 'suspension',
    title: 'Suspensions and Expulsions',
    headline: `${suspensions === 0 ? 'No' : suspensions} ${plural(suspensions, 'Suspension')} in ${shortYear(year)}`,
    note: `(${own.outOfSchool} Out-of-School ${plural(own.outOfSchool, 'Suspension')})`,
    comparison: comparedWithState(suspensions, enrollmentIn(place.enrollment, year), stateCounts.inSchool + stateCounts.outOfSchool, enrollmentIn(state.enrollment, year)),
  };
};

export const restraintCard = (place: Pair<'restraint'>, state: Pair<'restraint'>, year: number): SafetyCardModel => {
  const rows = inYear(place.restraint, year);
  const restraints = total(rows, row => row.generated);
  const closed = total(rows, row => row.closed_investigation);
  const stateRestraints = total(inYear(state.restraint, year), row => row.generated);
  return {
    key: 'restraint',
    title: 'Restraints and Seclusions',
    headline: `${restraints === 0 ? 'No' : restraints} ${plural(restraints, 'Restraint')} in ${shortYear(year)}`,
    note: `(${closed === restraints ? 'All' : closed} Investigated and Closed)`,
    comparison: comparedWithState(restraints, enrollmentIn(place.enrollment, year), stateRestraints, enrollmentIn(state.enrollment, year)),
  };
};

/** Truant students, and their share of the students enrolled (none without an enrollment) */
export const truancyCard = (place: Pair<'truancy'>, state: Pair<'truancy'>, year: number): SafetyCardModel => {
  const truant = total(inYear(place.truancy, year), row => row.count);
  const enrollment = enrollmentIn(place.enrollment, year);
  const stateTruant = total(inYear(state.truancy, year), row => row.count);
  return {
    key: 'truancy',
    title: 'Truancies',
    headline: `${truant} Truant ${plural(truant, 'Student')} in ${shortYear(year)}`,
    note: enrollment > 0 ? `(${Math.round((truant / enrollment) * 100)}% of Students)` : undefined,
    comparison: comparedWithState(truant, enrollment, stateTruant, enrollmentIn(state.enrollment, year)),
  };
};

/** Every serious safety event on record, since the first year with one (zero counts are stored too) */
export const seriousSafetyCard = (rows: SeriousSafetyRows): SafetyCardModel => {
  const events = total(rows, row => row.count);
  const reportedYears = rows.filter(row => row.count > 0).map(row => row.year);
  return {
    key: 'serious',
    title: 'Serious Safety Events',
    headline: events > 0 ? `${events} Serious Safety Events Since ${Math.min(...reportedYears)}` : `No Serious Safety Events Since ${shortYear(EARLIEST_YEAR)}`,
  };
};

/** The six cards in the page's order */
export const safetyCards = (
  place: SafetyCardRows & { serious: SeriousSafetyRows },
  state: SafetyCardRows,
  countTypes: DisciplineCountType[],
  year: number,
): SafetyCardModel[] => [
  bullyingCard(place, state, year),
  harassmentCard(place, state, year),
  suspensionCard(place, state, countTypes, year),
  restraintCard(place, state, year),
  truancyCard(place, state, year),
  seriousSafetyCard(place.serious),
];
