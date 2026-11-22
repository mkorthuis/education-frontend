import type { School } from '@/store/slices/locationSlice';
import type {
  PrivateSchoolForm990, PrivateSchoolReturn, PrivateSchoolTuition, PrivateSchoolTuitionRate, TuitionRateType,
} from '@/services/api/endpoints/privateSchools';
import { shortYear } from '@/features/state/utils/phrases';

// What a private school's page makes of its figures (see usePrivateSchoolData): which tuition rates its
// tile spans, what a rate is called, and the period of a Form 990.

/** A private school: run by its own board, a church or a company, not a school district */
export const isPrivateSchool = (school: Pick<School, 'kind'> | null | undefined): boolean => school?.kind === 'private';

/** What kind of private school it is, by the state's type code, in the line under its name */
const PRIVATE_LABELS: Record<string, string> = {
  CH: 'Private Christian school',
  PA: 'Private Catholic school',
  PR: 'Private prep school',
  IO: 'Private special-education school',
  IN: 'Private special-education school',
};

export const privateSchoolLabel = (school: Pick<School, 'school_type'>): string =>
  PRIVATE_LABELS[school.school_type?.code ?? ''] ?? 'Private school';

/** A private special-education school, by the state's type code (In-State Special Education, In-State Private Special Education) */
export const isSpecialEducationSchool = (school: { school_type?: { code?: string | null } | null }): boolean =>
  ['IO', 'IN'].includes(school.school_type?.code ?? '');

/** A date from the API ("2026-11-21") in words: "November 21, 2026" */
export const longDate = (date: string): string =>
  new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

// ---------------------------------------------------------------- Tuition

/** The latest school year of tuition, published or not; none where the school's site couldn't be read */
export const latestTuition = (rows: PrivateSchoolTuition[]): PrivateSchoolTuition | undefined => {
  const latest = rows[rows.length - 1];
  return latest?.status === 'site_unavailable' ? undefined : latest;
};

/** A year's cost of a rate: its tuition and required fee (a fee with no amount adds nothing) */
export const rateCost = (rate: PrivateSchoolTuitionRate): number => rate.tuition + (rate.required_fee ?? 0);

/**
 * The rates the tuition tile spans: a family's year in school, so not international students' rates,
 * not preschool programs where the school teaches kindergarten up, and not half-day, part-week or
 * other rates beside its full-time ones. A school with only those gets them.
 */
export const headlineRates = (rates: PrivateSchoolTuitionRate[]): PrivateSchoolTuitionRate[] => {
  const local = rates.filter(rate => rate.rate_type !== 'international');
  const school = local.filter(rate => rate.highest_grade_id > 1);
  const fullTime = school.filter(rate => rate.rate_type !== 'half_day' && rate.rate_type !== 'other');
  return [fullTime, school, local, rates].find(set => set.length > 0) ?? [];
};

/** What a span of rates differs by, after "A year": "by grade", "day to boarding" */
export const ratesDifferBy = (rates: PrivateSchoolTuitionRate[]): string | undefined => {
  const types = new Set(rates.map(rate => rate.rate_type));
  if (types.has('day') && types.has('boarding')) return 'day to boarding';
  if (types.has('boarding')) return 'with room and board';
  if (types.has('parishioner')) return 'lower for parish members';
  return new Set(rates.map(rateCost)).size > 1 ? 'by grade' : undefined;
};

const RATE_TYPE_LABELS: Record<TuitionRateType, string> = {
  standard: '',
  day: 'Day',
  boarding: 'Boarding',
  parishioner: 'Parish member',
  non_parishioner: 'Not a parish member',
  international: 'International',
  half_day: 'Half day',
  full_day: 'Full day',
  other: 'Other',
};

/**
 * A rate's kind, in the tuition table: the school's own name for it, or its type's. A name that only
 * restates the grades ("Kindergarten (K5)" for "Kindergarten") gives way to the type's.
 */
export const rateKind = (rate: PrivateSchoolTuitionRate): string => {
  const label = rate.rate_label;
  return label && !label.toLowerCase().startsWith(rate.band.toLowerCase()) ? label : RATE_TYPE_LABELS[rate.rate_type];
};

// ---------------------------------------------------------------- Form 990

/** The return the page shows: the latest, from the school or the operator whose return covers it */
export const latestReturn = (form990: PrivateSchoolForm990 | null): PrivateSchoolReturn | undefined =>
  form990 && (form990.status === 'own_return' || form990.status === 'operator_return')
    ? form990.returns[form990.returns.length - 1]
    : undefined;

/**
 * A return's fiscal year, labeled as the site labels years: a year ending in December by the calendar
 * year ("2024"), any other by the school year it ends ("24/25" for one ending in June 2025)
 */
export const fiscalYear = (taxPeriodEnd: string): { year: number; calendar: boolean; label: string } => {
  const [year, month] = taxPeriodEnd.split('-').map(Number);
  const calendar = month === 12;
  return { year, calendar, label: calendar ? String(year) : shortYear(year) };
};
