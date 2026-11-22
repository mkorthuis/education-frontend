import { BASE_API_URL } from '../config/constants';
import { buildUrl, fetchData } from '../utils/apiUtils';

// A private school's figures. The API keeps them apart from the public schools' (no district or state
// totals take them in), each from its own source: the school's reports to the state, the NCES Private
// School Survey, IRS Form 990s, the school's own website and the EFA program's reports. Years are
// school years by their end (2027 is 2026-27) unless a field says otherwise. Every list is oldest first.

interface PrivateSchoolOptions {
    school_id?: number;
    year?: number;
}

/** A year of NHED's restraint and seclusion report: the school's enrollment and counts, as it reported them */
export interface PrivateSchoolReport {
    school_id: number;
    year: number;
    enrollment: number | null;
    restraint_reports: number | null;
    restraints_bodily_harm: number | null;
    restraints_serious_injury_or_death: number | null;
    restraint_investigations_active: number | null;
    restraint_investigations_closed: number | null;
    seclusion_reports: number | null;
    seclusion_investigations_active: number | null;
    seclusion_investigations_closed: number | null;
}

/** Students on October 1, from NHED's nonpublic enrollment report: the total, ungraded students and the grades with students */
export interface PrivateSchoolEnrollment {
    school_id: number;
    year: number;
    total: number;
    ungraded_elementary: number;
    ungraded_secondary: number;
    grades: { grade_id: number; grade_name: string; enrollment: number }[];
}

/** The school's answers to the NCES Private School Survey, every two years */
export interface PrivateSchoolSurvey {
    school_id: number;
    year: number;
    /** Kindergarten to grade 12 and ungraded; and with preschool */
    students: number | null;
    students_with_preschool: number | null;
    /** Full-time-equivalent teachers, and NCES's kindergarten-to-grade-12 students per teacher */
    teachers_fte: number | null;
    students_per_teacher: number | null;
    /** The 12th graders the year before the survey, and the share of those graduates who went to a four-year college */
    seniors_prior_year: number | null;
    to_four_year_college_pct: number | null;
    grades: { grade_id: number; grade_name: string; students: number }[];
}

/** A Form 990 or 990-EZ return as filed; money in whole dollars */
export interface PrivateSchoolReturn {
    /** The last day of the filer's fiscal year: "2025-06-30" */
    tax_period_end: string;
    form: string;
    total_revenue: number | null;
    /** The year before's, from the same return */
    prior_total_revenue: number | null;
    contributions: number | null;
    total_expenses: number | null;
    prior_total_expenses: number | null;
    salaries_benefits: number | null;
    total_assets_eoy: number | null;
    total_liabilities_eoy: number | null;
    net_assets_eoy: number | null;
    employees: number | null;
    /** Program service revenue lines, as filed, with a category such as "tuition" or "room_and_board" */
    revenue_lines: { line_no: number; description: string; amount: number; category: string }[];
}

/** Who files the school's Form 990: the school itself, an operator whose return covers it, or no one */
export interface PrivateSchoolForm990 {
    school_id: number;
    status: 'own_return' | 'operator_return' | 'postcard_only' | 'not_required_religious' | 'no_irs_record' | 'placeholder';
    organization: { ein: string; name: string; founded: number | null; mission: string | null } | null;
    returns: PrivateSchoolReturn[];
}

export type TuitionRateType = 'standard' | 'day' | 'boarding' | 'parishioner' | 'non_parishioner' | 'international' | 'half_day' | 'full_day' | 'other';

/** A rate as the school groups them: a band of grades and a kind of rate */
export interface PrivateSchoolTuitionRate {
    rate_no: number;
    band: string;
    lowest_grade_id: number;
    lowest_grade: string;
    highest_grade_id: number;
    highest_grade: string;
    rate_type: TuitionRateType;
    rate_label: string | null;
    /** A year's tuition */
    tuition: number;
    /** The fees every student pays the school each year; null where the school names one without its amount */
    required_fee: number | null;
    fee_note: string | null;
    rate_note: string | null;
}

/** A school year's tuition, as the school publishes it on its own website */
export interface PrivateSchoolTuition {
    school_id: number;
    year: number;
    status: 'published' | 'not_published' | 'site_unavailable';
    source_url: string | null;
    /** The day the page was read: "2026-11-21" */
    retrieved_on: string;
    /** Who gets financial aid, as the school words it: "37% of students", "Nearly 35% of families", "74%" */
    with_aid: string | null;
    rates: PrivateSchoolTuitionRate[];
}

/** EFA money paid to the school by school year and category, and its EFA students by calendar year (listed at 10 or more) */
export interface PrivateSchoolEfa {
    school_id: number;
    providers: string[];
    payments: { year: number; category_code: string; category_name: string; amount: number }[];
    served: { calendar_year: number; students: number }[];
}

/** Everything the API has on a private school; empty lists, or null, where a source doesn't list it */
export interface PrivateSchoolData {
    reports: PrivateSchoolReport[];
    enrollment: PrivateSchoolEnrollment[];
    survey: PrivateSchoolSurvey[];
    form990: PrivateSchoolForm990 | null;
    tuition: PrivateSchoolTuition[];
    efa: PrivateSchoolEfa | null;
}

const get = (path: string, options: PrivateSchoolOptions, forceRefresh: boolean) =>
    fetchData(buildUrl(BASE_API_URL, path, options), forceRefresh);

export const privateSchoolApi = {
    getReports: (options: PrivateSchoolOptions = {}, forceRefresh = false): Promise<PrivateSchoolReport[]> =>
        get('safety/private-school/restraint-seclusion', options, forceRefresh),

    getEnrollment: (options: PrivateSchoolOptions = {}, forceRefresh = false): Promise<PrivateSchoolEnrollment[]> =>
        get('enrollment/private-school', options, forceRefresh),

    getSurvey: (options: PrivateSchoolOptions = {}, forceRefresh = false): Promise<PrivateSchoolSurvey[]> =>
        get('enrollment/private-school/survey', options, forceRefresh),

    getForm990: (options: Pick<PrivateSchoolOptions, 'school_id'> = {}, forceRefresh = false): Promise<PrivateSchoolForm990[]> =>
        get('finance/private-school/990', options, forceRefresh),

    getTuition: (options: PrivateSchoolOptions = {}, forceRefresh = false): Promise<PrivateSchoolTuition[]> =>
        get('finance/private-school/tuition', options, forceRefresh),

    getEfa: (options: Pick<PrivateSchoolOptions, 'school_id'> = {}, forceRefresh = false): Promise<PrivateSchoolEfa[]> =>
        get('education-freedom-account/private-school', options, forceRefresh),
};
