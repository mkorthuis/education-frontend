import type { School } from '@/store/slices/locationSlice';

// What a private school's page shows beyond the state's school list: figures the API doesn't load
// yet, hard-coded from their sources for one school, Concord Christian Academy, to show what such a
// page would hold. Every figure is from the source named beside it; the research behind them, with
// copies of the sources, is in personas/private-school-data-research.md and
// additional-data/raw/private-schools/. Years are school years by their end, as elsewhere on the
// site: 2024 is 2023-24.

export interface PrivateSchoolProfile {
  /** Students on October 1, preschool included, as the school reported them to NHED */
  enrollment: { year: number; students: number }[];
  /** Students by grade id (1 is preschool, 2 kindergarten, 3 to 14 grades 1 to 12) in one year */
  enrollmentByGrade: { year: number; source: string; students: Record<number, number> };
  /** Restraints and seclusions reported to NHED under RSA 126-U */
  restraintSeclusion: { year: number; restraints: number; seclusions: number }[];
  /** Students paying here with an Education Freedom Account, in a calendar year */
  efaStudents: { calendarYear: number; students: number };
  /** The school's answers to the NCES Private School Survey */
  survey: {
    year: number;
    /** Full-time-equivalent teachers, kindergarten to grade 12 */
    teachers: number;
    /** NCES's ratio: kindergarten to grade 12 students per full-time-equivalent teacher */
    studentsPerTeacher: number;
    /** Seniors the year before the survey, and the share of graduates going on to a four-year college */
    seniors: number;
    toFourYearCollege: number;
  };
  /** From the school's IRS Form 990 */
  finances: {
    /** The last day of the fiscal year ("2025-06-30") */
    yearEnd: string;
    totalRevenue: number;
    /** The year before's, from the same filing */
    priorTotalRevenue: number;
    tuitionAndFees: number;
    contributions: number;
    totalExpenses: number;
    priorTotalExpenses: number;
    salariesAndBenefits: number;
    netAssets: number;
    totalAssets: number;
    totalLiabilities: number;
    employees: number;
    ein: string;
    filingsUrl: string;
  };
}

const PROFILES: Record<number, PrivateSchoolProfile> = {
  // Concord Christian Academy, Concord (NHED school id 20290)
  20290: {
    // NHED nonpublic enrollment by school, 2018-19 to 2021-22, and the enrollment column of NHED's
    // nonpublic restraint and seclusion reports, 2022-23 and 2023-24 (the two agree in the years both cover)
    enrollment: [
      { year: 2019, students: 221 },
      { year: 2020, students: 263 },
      { year: 2021, students: 272 },
      { year: 2022, students: 318 },
      { year: 2023, students: 346 },
      { year: 2024, students: 336 },
    ],
    // NCES Private School Survey 2023-24 (PPIN 00852543): its grades add up to the state's 336
    enrollmentByGrade: {
      year: 2024,
      source: 'NCES Private School Survey',
      students: { 1: 12, 2: 22, 3: 20, 4: 21, 5: 16, 6: 24, 7: 20, 8: 25, 9: 37, 10: 26, 11: 27, 12: 34, 13: 31, 14: 21 },
    },
    // NHED nonpublic restraint and seclusion reports, 2018-19 to 2023-24
    restraintSeclusion: [2019, 2020, 2021, 2022, 2023, 2024].map(year => ({ year, restraints: 0, seclusions: 0 })),
    // Children's Scholarship Fund NH, "Number Served Last Year" (calendar 2025, marked DRAFT)
    efaStudents: { calendarYear: 2025, students: 183 },
    // NCES Private School Survey 2023-24: NUMTEACH, STTCH_RT, P350 and P360
    survey: { year: 2024, teachers: 27.8, studentsPerTeacher: 11.7, seniors: 30, toFourYearCollege: 73 },
    // IRS Form 990 for July 2024 to June 2025, from the IRS e-file data
    finances: {
      yearEnd: '2025-06-30',
      totalRevenue: 4449722,
      priorTotalRevenue: 4137562,
      tuitionAndFees: 3737361,
      contributions: 282679,
      totalExpenses: 4011237,
      priorTotalExpenses: 3902719,
      salariesAndBenefits: 2013112,
      netAssets: 2313134,
      totalAssets: 7261100,
      totalLiabilities: 4947966,
      employees: 77,
      ein: '20-5009013',
      filingsUrl: 'https://projects.propublica.org/nonprofits/organizations/205009013',
    },
  },
};

/** A private school: run by its own board, a church or a company, not a school district */
export const isPrivateSchool = (school: Pick<School, 'kind'> | null | undefined): boolean => school?.kind === 'private';

/** The figures for a private school's page, for the schools that have them */
export const privateProfile = (schoolId: number): PrivateSchoolProfile | undefined => PROFILES[schoolId];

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
