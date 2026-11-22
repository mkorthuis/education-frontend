import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { selectSchool, store } from '@/store/store';
import { fetchData } from '@/services/api/utils/apiUtils';
import { fetchAllSchoolData, fetchDistrictById } from '@/store/slices/locationSlice';
import { fixtureFor } from '@/features/state/test/stateApiFixtures';
import { downloadWorkbook } from '@/features/state/utils/excel';
import AskPage from '@/features/ask/AskPage';
import School from '../pages/School';
import SchoolEnrollment from '../components/Enrollment';
import BackToDistrict from '@/components/layout/public/BackToDistrict';
import { fullText } from '@/test/fullText';

vi.mock('@/services/api/utils/apiUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/utils/apiUtils')>();
  return { ...actual, fetchData: vi.fn() };
});
vi.mock('@/features/state/utils/excel', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/features/state/utils/excel')>()), downloadWorkbook: vi.fn() }));

const grades = (...names: string[]) => names.map(name => ({
  id: ['Preschool', 'Kindergarten', ...Array.from({ length: 12 }, (_, n) => `Grade ${n + 1}`)].indexOf(name) + 1,
  name,
}));
const HIGH = grades('Grade 9', 'Grade 10', 'Grade 11', 'Grade 12');
const PK5 = grades('Preschool', 'Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5');
const K6 = grades('Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6');

// Test results for all students in all grades, at a school or across its district
const result = (place: { school_id?: number; district_id: number }, year: number, subject: number, proficient: number) => ({
  id: (place.school_id ?? place.district_id) * 100000 + year * 10 + subject,
  year,
  school_id: place.school_id ?? null,
  district_id: place.district_id,
  assessment_subgroup_id: 1,
  assessment_subject_id: subject,
  grade_id: null,
  level_4_percentage: null,
  above_proficient_percentage: proficient,
  above_proficient_percentage_exception: null,
});
const enrollment = (schoolId: number, counts: Record<number, number>) =>
  Object.entries(counts).map(([year, count], index) => ({ id: schoolId * 100 + index, school_id: schoolId, grade_id: 11, year: Number(year), enrollment: count }));

const CONCORD = { id: 111, name: 'Concord', sau_id: 8, is_public: true, towns: [111], grades: [...PK5, ...HIGH] };
const JACKSON = { id: 271, name: 'Jackson', sau_id: 9, is_public: true, towns: [271], grades: K6 };
const CONCORD_HIGH = { id: 20, name: 'Concord High School', district_id: 111, town_id: 111, city: 'CONCORD', grades: HIGH };
const ABBOT_DOWNING = { id: 21, name: 'Abbot-Downing School', district_id: 111, grades: PK5 };
// A town that isn't one of the district's: the school's city stands in, in title case
const JACKSON_GRAMMAR = { id: 30, name: 'Jackson Grammar School', district_id: 271, town_id: 999, city: 'JACKSON', grades: K6 };
// A charter school: its "district" is its own board, which serves no town; Conway's district serves its town
const CONWAY = { id: 113, name: 'Conway', sau_id: 9, is_public: true, kind: 'district', towns: [113], grades: [...K6, ...HIGH] };
const ROBERT_FROST_BOARD = { id: 750, name: 'Robert Frost Charter School', sau_id: 450, is_public: false, kind: 'charter', towns: [], grades: HIGH };
const ROBERT_FROST = { id: 40, name: 'Robert Frost Charter School (H)', district_id: 750, town_id: 113, city: 'CONWAY', grades: HIGH, kind: 'charter' };
// A school no longer in the state's list: it keeps its page
const FORMER = { id: 22, name: 'Bluff School', district_id: 111, grades: PK5, is_current: false };
// A charter school that opened after the latest figures the state has published
const NEW_BOARD = { id: 751, name: 'Breakthrough Academy', sau_id: 451, is_public: false, kind: 'charter', towns: [], grades: HIGH };
const NEW_CHARTER = {
  id: 41, name: 'Breakthrough Academy (H)', district_id: 751, town_id: 113, city: 'CONWAY', grades: HIGH, kind: 'charter',
  open_date: '2026-09-01', not_yet_reported: ['enrollment', 'test_scores', 'graduation', 'safety'],
};
// A private school: its "district" is its operator, which serves no town. Its page's figures come
// from the API's private school endpoints, one for each source.
const K12 = grades('Kindergarten', ...Array.from({ length: 12 }, (_, n) => `Grade ${n + 1}`));
const CCA_OPERATOR = { id: 1022, name: 'Concord Christian Academy', sau_id: 1021, is_public: false, kind: 'private', towns: [], grades: K12 };
const CCA = {
  id: 20290, name: 'Concord Christian Academy', district_id: 1022, town_id: 111, city: 'Concord', grades: K12, kind: 'private',
  school_type: { id: 7, name: 'Christian School', code: 'CH' }, address1: '37 Regional Drive', state: 'NH', zip: '03301-8506',
  phone: '603-228-8888', principal_first_name: 'Rob', principal_last_name: 'Starner', webpage: 'https://www.concordchristian.org',
};
// Two more with figures: a Catholic high school, whose diocese files no Form 990 for it, and a
// kindergarten-to-grade-8 school, with no college figure
const DIOCESE = { id: 1006, name: 'Diocese of Manchester', sau_id: 1005, is_public: false, kind: 'private', towns: [], grades: HIGH };
const BRADY = {
  id: 20320, name: 'Bishop Brady High School', district_id: 1006, town_id: 111, city: 'Concord', grades: HIGH, kind: 'private',
  school_type: { id: 10, name: 'Parochial School', code: 'PA' },
};
const K8 = grades('Kindergarten', ...Array.from({ length: 8 }, (_, n) => `Grade ${n + 1}`));
const CROSSROADS_OPERATOR = { id: 1025, name: 'Crossroads Academy', sau_id: 1024, is_public: false, kind: 'private', towns: [], grades: K8 };
const CROSSROADS = {
  id: 26885, name: 'Crossroads Academy', district_id: 1025, town_id: 327, city: 'Lyme', grades: K8, kind: 'private',
  school_type: { id: 6, name: 'Other Private School', code: 'OT' },
};

// A private school's yearly reports to the state from 2018-19: its enrollment, and no restraints or seclusions
const privateReports = (schoolId: number, enrollments: number[]) => enrollments.map((enrollment, n) => ({
  school_id: schoolId, year: 2019 + n, enrollment, restraint_reports: 0, restraints_bodily_harm: 0,
  restraints_serious_injury_or_death: 0, restraint_investigations_active: 0, restraint_investigations_closed: 0,
  seclusion_reports: 0, seclusion_investigations_active: 0, seclusion_investigations_closed: 0,
}));
const GRADE_NAMES = ['Preschool', 'Kindergarten', ...Array.from({ length: 12 }, (_, n) => `Grade ${n + 1}`)];
// The state's enrollment report: students by grade id each year
const privateEnrollment = (schoolId: number, years: Record<number, Record<number, number>>) =>
  Object.entries(years).map(([year, byGrade]) => ({
    school_id: schoolId, year: Number(year), ungraded_elementary: 0, ungraded_secondary: 0,
    total: Object.values(byGrade).reduce((sum, students) => sum + students, 0),
    grades: Object.entries(byGrade).map(([id, enrollment]) => ({ grade_id: Number(id), grade_name: GRADE_NAMES[Number(id) - 1], enrollment })),
  }));
// The NCES Private School Survey's answers
const privateSurvey = (schoolId: number, year: number, answers: Record<string, number>) => [{
  school_id: schoolId, year, students: null, students_with_preschool: null, teachers_fte: null, students_per_teacher: null,
  seniors_prior_year: null, to_four_year_college_pct: null, grades: [], ...answers,
}];
// Who files its Form 990, with the latest return for a school or operator that files one
const form990 = (schoolId: number, status: string, filed?: Record<string, unknown>) => [{
  school_id: schoolId, status,
  organization: filed ? { ein: '000000000', name: 'Its filer', founded: null, mission: null } : null,
  returns: filed ? [{
    tax_period_end: '2025-06-30', form: '990', total_revenue: null, prior_total_revenue: null, contributions: null,
    total_expenses: null, prior_total_expenses: null, salaries_benefits: null, total_assets_eoy: null,
    total_liabilities_eoy: null, net_assets_eoy: null, employees: null, revenue_lines: [], ...filed,
  }] : [],
}];
// Its 2026-27 tuition as its website publishes it: a rate's grade band by grade ids, tuition and required fee
const rate = (band: string, [lowest, highest]: [number, number], tuition: number, requiredFee: number | null, rateType = 'standard', rateLabel: string | null = null) => ({
  rate_no: 0, band, lowest_grade_id: lowest, lowest_grade: GRADE_NAMES[lowest - 1], highest_grade_id: highest,
  highest_grade: GRADE_NAMES[highest - 1], rate_type: rateType, rate_label: rateLabel, tuition, required_fee: requiredFee,
  fee_note: null, rate_note: null,
});
const privateTuition = (schoolId: number, withAid: string | null, rates: ReturnType<typeof rate>[]) => [{
  school_id: schoolId, year: 2027, status: 'published', source_url: `https://example.org/${schoolId}/tuition`,
  retrieved_on: '2026-11-21', with_aid: withAid, rates: rates.map((row, n) => ({ ...row, rate_no: n + 1 })),
}];
// EFA tuition payments by school year, and its EFA students in calendar 2025
const privateEfa = (schoolId: number, payments: Record<number, number>, students: number) => [{
  school_id: schoolId, providers: ['Its name in the reports'],
  payments: Object.entries(payments).map(([year, amount]) => ({
    year: Number(year), category_code: 'private_school', category_name: 'Tuition and fees at a private school', amount,
  })),
  served: [{ calendar_year: 2025, students }],
}];
const CCA_TUITION = 'finance/private-school/tuition?school_id=20290';

// Responses by path under /api/v1/ and the school or district asked about; anything else is statewide
const FIXTURES: Record<string, unknown> = {
  'location/school/20': CONCORD_HIGH,
  'location/school/21': ABBOT_DOWNING,
  'location/school/22': FORMER,
  'location/district?school_id=22': [CONCORD],
  'enrollment/school/22': [],
  'assessment/school?school_id=22': [],
  'location/school/30': JACKSON_GRAMMAR,
  'location/district?school_id=20': [CONCORD],
  'location/district?school_id=21': [CONCORD],
  'location/district?school_id=30': [JACKSON],
  'location/district/271': JACKSON,
  'location/school?district_id=111': [CONCORD_HIGH, ABBOT_DOWNING],
  'location/school?district_id=271': [JACKSON_GRAMMAR],
  'location/town?district_id=111': [{ id: 111, name: 'Concord' }],
  'location/town?district_id=271': [{ id: 271, name: 'Jackson' }],
  'location/sau?district_id=111': [{ id: 8, name: 'Concord SAU Office' }],
  'location/sau?district_id=271': [{ id: 9, name: 'SAU 9 Office' }],
  'location/school/40': ROBERT_FROST,
  'location/district?school_id=40': [ROBERT_FROST_BOARD],
  'location/school?district_id=750': [ROBERT_FROST],
  'location/town?district_id=750': [],
  'location/sau?district_id=750': [{ id: 450, name: 'Robert Frost Charter School' }],
  'location/school/41': NEW_CHARTER,
  'location/district?school_id=41': [NEW_BOARD],
  'location/school?district_id=751': [NEW_CHARTER],
  'location/town?district_id=751': [],
  'location/sau?district_id=751': [{ id: 451, name: 'Breakthrough Academy' }],
  'location/school/20290': CCA,
  'location/district?school_id=20290': [CCA_OPERATOR],
  'location/school?district_id=1022': [CCA],
  'location/town?district_id=1022': [],
  'location/sau?district_id=1022': [{ id: 1021, name: 'Concord Christian Academy' }],
  'location/school/20320': BRADY,
  'location/district?school_id=20320': [DIOCESE],
  'location/school?district_id=1006': [BRADY],
  'location/town?district_id=1006': [],
  'location/sau?district_id=1006': [{ id: 1005, name: 'Diocese of Manchester' }],
  'location/school/26885': CROSSROADS,
  'location/district?school_id=26885': [CROSSROADS_OPERATOR],
  'location/school?district_id=1025': [CROSSROADS],
  'location/town?district_id=1025': [],
  'location/sau?district_id=1025': [{ id: 1024, name: 'Crossroads Academy' }],
  'safety/private-school/restraint-seclusion?school_id=20290': privateReports(20290, [221, 263, 272, 318, 346, 336]),
  'enrollment/private-school?school_id=20290': privateEnrollment(20290, { 2015: { 3: 100, 14: 98 }, 2026: { 1: 17, 2: 17, 3: 17, 14: 258 } }),
  'enrollment/private-school/survey?school_id=20290': privateSurvey(20290, 2024, { teachers_fte: 27.8, students_per_teacher: 11.65, seniors_prior_year: 30, to_four_year_college_pct: 73 }),
  'finance/private-school/990?school_id=20290': form990(20290, 'own_return', {
    total_revenue: 4449722, prior_total_revenue: 4137562, contributions: 282679, total_expenses: 4011237,
    prior_total_expenses: 3902719, salaries_benefits: 2013112, net_assets_eoy: 2313134, total_assets_eoy: 7261100,
    total_liabilities_eoy: 4947966, employees: 77, revenue_lines: [{ line_no: 1, description: 'Tuition', amount: 3737361, category: 'tuition' }],
  }),
  [CCA_TUITION]: privateTuition(20290, '85% of students', [
    rate('Kindergarten Readiness', [1, 1], 9700, 800, 'standard', 'Kindergarten Readiness (KR)'),
    rate('Kindergarten', [2, 2], 12200, 800),
    rate('Grades 9-11', [11, 13], 14250, 1000),
    rate('Grade 12', [14, 14], 14250, 1500),
  ]),
  'education-freedom-account/private-school?school_id=20290': privateEfa(20290, { 2022: 197762.57, 2025: 475929.36 }, 183),
  'safety/private-school/restraint-seclusion?school_id=20320': privateReports(20320, [304, 300, 257, 244, 239, 258]),
  'enrollment/private-school?school_id=20320': privateEnrollment(20320, { 2026: { 11: 60, 12: 70, 13: 64, 14: 64 } }),
  'enrollment/private-school/survey?school_id=20320': privateSurvey(20320, 2024, { teachers_fte: 25.4, students_per_teacher: 10.2, seniors_prior_year: 62, to_four_year_college_pct: 94 }),
  'finance/private-school/990?school_id=20320': form990(20320, 'not_required_religious'),
  'finance/private-school/tuition?school_id=20320': privateTuition(20320, 'More than 50% of students', [
    rate('Grades 9-12', [11, 14], 15950, 0),
    rate('Grades 9-12', [11, 14], 20950, 0, 'international'),
  ]),
  'education-freedom-account/private-school?school_id=20320': privateEfa(20320, { 2025: 300000 }, 100),
  'safety/private-school/restraint-seclusion?school_id=26885': privateReports(26885, [135, 126, 132, 122, 124, 114]),
  'enrollment/private-school?school_id=26885': privateEnrollment(26885, { 2026: { 2: 14, 3: 50, 10: 50 } }),
  'enrollment/private-school/survey?school_id=26885': privateSurvey(26885, 2024, { teachers_fte: 17.5, students_per_teacher: 6.5 }),
  'finance/private-school/990?school_id=26885': form990(26885, 'own_return', {
    total_revenue: 3728392, prior_total_revenue: 3018134, total_expenses: 3874939, prior_total_expenses: 3712207,
  }),
  'finance/private-school/tuition?school_id=26885': privateTuition(26885, null, [
    rate('Kindergarten', [2, 2], 15995, 0, 'full_day', 'Kindergarten (full day)'),
    rate('Grades 1-5', [3, 7], 24850, 0),
    rate('Grades 6-8', [8, 10], 25600, 0),
  ]),
  'education-freedom-account/private-school?school_id=26885': privateEfa(26885, {}, 14),
  'enrollment/school/41': [],
  'assessment/school?school_id=41': [],
  'outcome/outcome/graduation-cohort/school?school_id=41': [],
  'outcome/outcome/post-graduation/school?school_id=41': [],
  // The public districts, with the towns they serve
  'location/district': [CONCORD, JACKSON, CONWAY],
  'enrollment/school/40': enrollment(40, { 2016: 40, 2025: 52 }),
  'assessment/school?school_id=40': [result({ school_id: 40, district_id: 750 }, 2026, 1, 27)],
  'outcome/outcome/graduation-cohort/school?school_id=40': [{ school_id: 40, year: 2025, cohort_size: 12, graduate: 9, earned_hiset: 0, dropped_out: 1 }],
  'outcome/outcome/post-graduation/school?school_id=40': [],
  'enrollment/school/20': enrollment(20, { 2016: 1700, 2025: 1394 }),
  'enrollment/school/21': enrollment(21, { 2016: 434, 2025: 343 }),
  'enrollment/school/30': enrollment(30, { 2016: 37, 2025: 37 }),
  'assessment/school?school_id=20': [result({ school_id: 20, district_id: 111 }, 2015, 1, 31), result({ school_id: 20, district_id: 111 }, 2026, 1, 19), result({ school_id: 20, district_id: 111 }, 2026, 2, 58)],
  'assessment/school?school_id=21': [result({ school_id: 21, district_id: 111 }, 2026, 1, 55), result({ school_id: 21, district_id: 111 }, 2026, 2, 54)],
  'assessment/school?school_id=30': [result({ school_id: 30, district_id: 271 }, 2026, 1, 63), result({ school_id: 30, district_id: 271 }, 2026, 2, 69)],
  'assessment/district?district_id=111': [result({ district_id: 111 }, 2026, 1, 41), result({ district_id: 111 }, 2026, 2, 55)],
  'outcome/outcome/graduation-cohort/school?school_id=20': [
    { school_id: 20, year: 2015, cohort_size: 300, graduate: 246, earned_hiset: 0, dropped_out: 5 },
    { school_id: 20, year: 2025, cohort_size: 371, graduate: 271, earned_hiset: 13, dropped_out: 4 },
  ],
  'outcome/outcome/post-graduation/school?school_id=20': [
    { school_id: 20, year: 2025, value: 60, post_graduation_type: { id: 1, name: '4 Year College' } },
    { school_id: 20, year: 2025, value: 40, post_graduation_type: { id: 4, name: 'Employed' } },
  ],
};

const respond = (url: string): unknown => {
  const [rawPath, query = ''] = url.split('?');
  const path = rawPath.replace(/^\/api\/v1\//, '');
  const params = new URLSearchParams(query);
  const place = params.has('school_id') ? `?school_id=${params.get('school_id')}` : params.has('district_id') ? `?district_id=${params.get('district_id')}` : '';
  return FIXTURES[path + place] ?? (place ? undefined : fixtureFor(url));
};

// Every request is answered from the fixtures; a request with no fixture fails the page loudly.
// Set before each test because the Vitest config resets mocks.
beforeEach(() => {
  // As in .env.development and .env.production, which tests don't load
  vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
  vi.mocked(fetchData).mockImplementation(async (url: string) => {
    const fixture = respond(url);
    if (fixture === undefined) throw new Error(`No fixture for ${url}`);
    return structuredClone(fixture);
  });
});

const renderSchool = async (id: number) => {
  await store.dispatch(fetchAllSchoolData(id));
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/school/${id}`]}>
        <Routes>
          <Route path="/school/:id" element={<School />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

const TIMEOUT = { timeout: 3000 };

/** Renders as on a wide screen (from MUI's lg breakpoint, 1200px), where the overview goes two across */
const asWideScreen = () => vi.stubGlobal('matchMedia', (query: string) => ({
  matches: /min-width:\s*1200px/.test(query), media: query, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
}));
// Text queries and direct lookups: role queries by name walk every element of these long pages
const nav = (label: string) => document.querySelector<HTMLElement>(`nav[aria-label="${label}"]`);
const linkTo = (text: string) => screen.getByText(text).closest('a')!;

describe('School overview', () => {
  it('shows the school, its district, its pages and the district\'s other schools, with figures beside the district\'s and state\'s', async () => {
    await renderSchool(20);
    expect(screen.getByRole('heading', { level: 1, name: 'Concord High School' })).toBeInTheDocument();
    // From tablets up, the district is a link in the line under the title (phones have the back link)
    const districtLink = screen.getByText(fullText('Concord School District')).closest('a')!;
    expect(districtLink).toHaveAttribute('href', '/district/111');
    expect(districtLink.parentElement).toHaveTextContent('Located in Concord · Concord School District · Grades 9-12');

    const pages = nav('Concord High School pages')!;
    expect(pages.querySelectorAll('a')).toHaveLength(5);
    expect(pages.querySelector('[aria-disabled="true"]')).toBeNull();
    expect(linkTo('Academic Performance')).toHaveAttribute('href', '/school/20/academic');

    // A box to ask about the school beside its pages
    expect(screen.getByRole('heading', { level: 2, name: 'Ask About Concord High School' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your question about Concord High School')).toBeInTheDocument();

    // The district's own pages for what's reported district-wide
    const districtWide = [...nav('Concord School District data for the whole district')!.querySelectorAll('a')];
    expect(districtWide.map(link => [link.querySelector('h4')?.textContent, link.getAttribute('href')])).toEqual([
      ['Financials', '/district/111/financials'],
      ['Staff', '/district/111/staff'],
      ['Education Freedom Accounts', '/district/111/efa'],
    ]);
    expect(screen.getByText('District-Wide Data', { selector: 'h3' })).toBeInTheDocument();

    // The district's other schools, not this one
    const others = [...nav('Other schools in Concord School District')!.querySelectorAll('a')];
    expect(others.map(link => link.textContent)).toEqual(['Abbot-Downing SchoolPK-5']);
    expect(others[0]).toHaveAttribute('href', '/school/21');

    expect(await screen.findByText('1,394', {}, TIMEOUT)).toBeInTheDocument();
    expect(linkTo('Proficient in Math')).toHaveTextContent(/19%.*District 41%\s*Statewide 44%/);
    // The district's only high school: its graduation rate would be the district's, so only the state's
    const graduation = linkTo('Four-Year Graduation Rate');
    expect(graduation).toHaveTextContent('73.0%');
    expect(graduation).toHaveTextContent('Statewide 87.5%');
    expect(graduation).not.toHaveTextContent('District');
  });

  it('puts the box to ask beside the title on wide screens', async () => {
    asWideScreen();
    try {
      await renderSchool(20);
      expect(screen.queryByRole('heading', { level: 2, name: 'Ask About Concord High School' })).not.toBeInTheDocument();
      const field = screen.getByLabelText('Ask a question about Concord High School');
      expect(["Try: What is Concord High School's graduation rate?", 'Try: How much does Concord spend per student?'])
        .toContain(field.getAttribute('placeholder'));
      expect(field.compareDocumentPosition(nav('Concord High School pages')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('greys out graduation for a school without a grade 12', async () => {
    await renderSchool(21);
    const graduation = screen.getByText('Graduation / College').closest('[aria-disabled="true"]') as HTMLElement;
    expect(graduation).not.toBeNull();
    expect(within(graduation).getByText('Not available: no grade 12')).toBeInTheDocument();
    expect(await screen.findByText('343', {}, TIMEOUT)).toBeInTheDocument();
    expect(screen.queryByText('Four-Year Graduation Rate')).not.toBeInTheDocument();
  });

  it('compares a district\'s only school with the state alone', async () => {
    await renderSchool(30);
    expect(nav('Other schools in Jackson School District')).toBeNull();
    expect(screen.getByText(fullText('Jackson School District')).closest('a')!.parentElement).toHaveTextContent('Located in Jackson · Jackson School District · Grades K-6');
    expect(screen.queryByText('Other Schools in the District')).not.toBeInTheDocument();
    // No district test scores are requested: they'd be this school's own (an unexpected request fails)
    expect(await screen.findByText('63%', {}, TIMEOUT)).toBeInTheDocument();
    expect(linkTo('Proficient in Math')).toHaveTextContent('Statewide 44%');
    expect(linkTo('Proficient in Math')).not.toHaveTextContent('District');
  });

  it('shows a charter school with the district serving its town, never its own board as a district', async () => {
    await renderSchool(40);
    // The town is the link to its district, which is named for it
    const conway = await screen.findByLabelText('Conway School District', { selector: 'a' }, TIMEOUT);
    expect(conway).toHaveTextContent(/^Conway$/);
    expect(conway).toHaveAttribute('href', '/district/113');
    expect(conway).toHaveAttribute('aria-label', 'Conway School District');
    expect(conway.parentElement).toHaveTextContent('Located in Conway · Public charter school · Grades 9-12');
    expect(screen.queryByText(/Robert Frost Charter School School District/)).not.toBeInTheDocument();
    expect(screen.queryByText('District-Wide Data')).not.toBeInTheDocument();
    expect(screen.getByText('About Charter Schools')).toBeInTheDocument();
    // Compared with the state alone (a request for its board's test scores would fail)
    expect(await screen.findByText('27%', {}, TIMEOUT)).toBeInTheDocument();
    expect(linkTo('Proficient in Math')).toHaveTextContent('Statewide 44%');
    expect(linkTo('Proficient in Math')).not.toHaveTextContent('District');
  });
});

describe('A private school', () => {
  it('has one page of its own: its facts, its figures from each source and how to reach it, with no tabs', async () => {
    await renderSchool(20290);
    expect(screen.getByRole('heading', { level: 1, name: 'Concord Christian Academy' })).toBeInTheDocument();
    // Its town links the district serving it, as a charter school's does; its operator isn't a school district
    const concord = await screen.findByLabelText('Concord School District', { selector: 'a' }, TIMEOUT);
    expect(concord).toHaveAttribute('href', '/district/111');
    expect(concord.parentElement).toHaveTextContent('Located in Concord · Private Christian school · Grades K-12');
    expect(screen.queryByText(/Concord Christian Academy School District/)).not.toBeInTheDocument();
    expect(selectSchool(store.getState()).availablePages).toEqual([]);
    expect(nav('Concord Christian Academy pages')).toBeNull();

    expect(screen.getByText('About Private Schools')).toBeInTheDocument();
    expect(screen.getByText(/^Data about private schools is limited\. .* Please contact the private school for more information\.$/)).toBeInTheDocument();
    // Its students from the state's enrollment report, once its figures have loaded
    expect((await screen.findByText('Reported to the state')).closest('.MuiCard-root')).toHaveTextContent(/309.*25\/26.*Since 14\/15/);
    const efaStudents = screen.getByText('Students Using an EFA').closest('.MuiCard-root');
    expect(efaStudents).toHaveTextContent(/183.*2025.*From the EFA program/);
    expect(efaStudents).not.toHaveTextContent(/Calendar year|draft/);
    expect(screen.getByText('Students per Teacher').closest('.MuiCard-root')).toHaveTextContent(/11\.7.*23\/24.*27\.8 full-time teachers/);
    expect(screen.getByText('Graduates to 4-Year College').closest('.MuiCard-root')).toHaveTextContent(/73%.*22\/23.*30 seniors/);
    // Its own Form 990
    expect(screen.getByText('Finances (IRS Form 990)')).toBeInTheDocument();
    expect(screen.getByText('Total Revenue').closest('.MuiCard-root')).toHaveTextContent(/\$4\.45M.*84% tuition and fees.*6% gifts/);
    // A family's year with the required fee, from the lowest grade's to the highest's (not the preschool program's),
    // and who gets aid as the school words it
    expect(screen.getByText('Tuition and Fees').closest('.MuiCard-root')).toHaveTextContent(/\$13,000–\$15,750.*26\/27.*A year, by grade.*85% of students get financial aid/);
    const efaPayments = screen.getByText(fullText('Paid With EFAs')).closest('.MuiCard-root');
    expect(efaPayments).toHaveTextContent(/\$475,929.*24\/25.*Since 21\/22.*From the EFA program/);
    expect(efaPayments).not.toHaveTextContent('draft');
    expect(screen.getByText('Restraints').closest('.MuiCard-root')).toHaveTextContent('None reported since 18/19');
    // Every rate, preschool's too, with the page it's from, after the enrollment; the page's Excel download
    // has them, so the table has no CSV of its own
    const sections = [...document.querySelectorAll('section[aria-labelledby]')].map(section => document.getElementById(section.getAttribute('aria-labelledby')!)?.textContent);
    expect(sections).toEqual(['Key School Figures', 'Enrollment', 'Tuition', 'Contact']);
    expect(screen.getByText('Tuition and Fees in 26/27')).toBeInTheDocument();
    expect(screen.queryByText('A year, as the school publishes it')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /CSV/ })).not.toBeInTheDocument();
    expect(screen.getByText('Kindergarten Readiness').closest('tr')).toHaveTextContent(/\$9,700.*\$800.*\$10,500/);
    expect(screen.getByText("the school's website")).toHaveAttribute('href', 'https://example.org/20290/tuition');
    expect(screen.getByText(/read November 21, 2026/)).toBeInTheDocument();
    expect(screen.getByText('Students By Grade')).toBeInTheDocument();
    // How to reach it, without a table of what the state collects or a list of sources
    expect(screen.getByText('Contact', { selector: 'h2' })).toBeInTheDocument();
    expect(screen.queryByText('What the State Collects')).not.toBeInTheDocument();
    expect(screen.queryByText('Sources', { selector: 'h2' })).not.toBeInTheDocument();
  });

  it('downloads everything on the page, every year of it, as one workbook', async () => {
    await renderSchool(20290);
    await screen.findByText('Key School Figures');
    await userEvent.click(screen.getByRole('button', { name: 'Download Excel' }));
    const [fileName, sheets] = vi.mocked(downloadWorkbook).mock.calls[0];
    expect(fileName).toBe('concord-christian-academy-data.xlsx');
    expect(sheets.map(sheet => sheet.name)).toEqual([
      'Students', 'Students by Grade', 'Tuition', 'EFA Payments', 'EFA Students', 'Private School Survey', 'Finances', 'Safety', 'Notes',
    ]);
    const sheet = (name: string) => sheets.find(one => one.name === name)!;
    expect(sheet('Students').rows).toEqual([['2014-15', 198], ['2025-26', 309]]);
    expect(sheet('Tuition').rows[0]).toEqual(['2026-27', 'Kindergarten Readiness', '', 9700, 800, 10500, '']);
    expect(sheet('Finances').rows[0].slice(0, 4)).toEqual(['June 30, 2025', '990', 4449722, 3737361]);
  });

  it("leaves out the figures a school doesn't have: no Form 990 from a church school, and international students' rate", async () => {
    await renderSchool(20320);
    expect((await screen.findByLabelText('Concord School District', { selector: 'a' }, TIMEOUT)).parentElement).toHaveTextContent('Located in Concord · Private Catholic school · Grades 9-12');
    expect((await screen.findByText('Reported to the state')).closest('.MuiCard-root')).toHaveTextContent(/258.*25\/26/);
    expect(screen.getByText('Graduates to 4-Year College').closest('.MuiCard-root')).toHaveTextContent('94%');
    expect(screen.getByText('Students Using an EFA').closest('.MuiCard-root')).toHaveTextContent('100');
    expect(screen.queryByText('Finances (IRS Form 990)')).not.toBeInTheDocument();
    expect(screen.queryByText('Total Revenue')).not.toBeInTheDocument();
    // Tuition alone, with no required fee in it (the label shows twice: wide screens' and phones'); the
    // international students' rate is in the table, not the tile
    const tile = screen.getAllByText('Tuition', { selector: '.MuiCard-root *' })[0].closest('.MuiCard-root');
    expect(tile).toHaveTextContent(/\$15,950.*26\/27.*More than 50% of students get financial aid/);
    expect(tile).not.toHaveTextContent('20,950');
    expect(screen.getByText('International').closest('tr')).toHaveTextContent('$20,950');
  });

  it('leaves out the college figure for a school without a grade 12, and says when it spent more than it took in', async () => {
    await renderSchool(26885);
    await screen.findByText('Reported to the state');
    expect(screen.getByText('Students Using an EFA').closest('.MuiCard-root')).toHaveTextContent('14');
    expect(screen.queryByText('Graduates to 4-Year College')).not.toBeInTheDocument();
    expect(screen.getByText('Total Spending').closest('.MuiCard-root')).toHaveTextContent('Deficit of $146.5K');
    const tuition = screen.getAllByText('Tuition', { selector: '.MuiCard-root *' })[0].closest('.MuiCard-root');
    expect(tuition).toHaveTextContent(/\$15,995–\$25,600.*A year, by grade/);
    expect(tuition).not.toHaveTextContent('financial aid');
    // The EFA program reports no payments to it
    expect(screen.queryByText(fullText('Paid With EFAs'))).not.toBeInTheDocument();
  });

  it("says when a school doesn't publish its tuition, and counts its students from its restraint reports when the enrollment report has none", async () => {
    const saved = { ...FIXTURES };
    FIXTURES['finance/private-school/tuition?school_id=26885'] = [{
      school_id: 26885, year: 2027, status: 'not_published', source_url: null, retrieved_on: '2026-11-21', with_aid: null, rates: [],
    }];
    FIXTURES['enrollment/private-school?school_id=26885'] = privateEnrollment(26885, { 2025: { 3: 20 }, 2026: {} });
    try {
      await renderSchool(26885);
      expect(await screen.findByText(fullText("Crossroads Academy doesn't publish its tuition on its website. Please contact the school for its rates."))).toBeInTheDocument();
      expect(screen.queryByText('Tuition', { selector: '.MuiCard-root *' })).not.toBeInTheDocument();
      expect(screen.getByText('Reported to the state').closest('.MuiCard-root')).toHaveTextContent(/114.*23\/24/);
      expect(screen.queryByText('Students By Grade')).not.toBeInTheDocument();
    } finally {
      Object.assign(FIXTURES, saved);
    }
  });

  it("says when its figures can't be loaded, and offers to try again", async () => {
    const tuition = FIXTURES[CCA_TUITION];
    delete FIXTURES[CCA_TUITION];
    try {
      await renderSchool(20290);
      expect(await screen.findByText("This school's figures could not be loaded.")).toBeInTheDocument();
      expect(screen.queryByText('Key School Figures')).not.toBeInTheDocument();
      FIXTURES[CCA_TUITION] = tuition;
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByText('Key School Figures')).toBeInTheDocument();
    } finally {
      FIXTURES[CCA_TUITION] = tuition;
    }
  });

  it('links the district serving its town on phones, as a charter school does', async () => {
    await store.dispatch(fetchAllSchoolData(20290));
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/school/20290']}>
          <BackToDistrict />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByRole('link', { name: 'Back to Concord School District' }, TIMEOUT)).toHaveAttribute('href', '/district/111');
  });
});

describe('A school that opened after the latest figures', () => {
  it('says under its facts when it opened and that state data is minimal, and greys out the pages with no data, keeping their lines', async () => {
    await renderSchool(41);
    expect(screen.getByText('School Opened on September 1, 2026. State data currently minimal.')).toHaveStyle({ fontStyle: 'italic' });
    const pages = nav('Breakthrough Academy (H) pages')!;
    const greyed = (title: string) => within(pages).getByText(title).closest('[aria-disabled="true"]') as HTMLElement;
    expect(within(greyed('Academic Performance')).getByText('Test scores by subject and grade')).toBeInTheDocument();
    expect(within(greyed('Graduation / College')).getByText("Graduation and graduates' plans")).toBeInTheDocument();
    expect(within(greyed('Safety')).getByText('Bullying, truancy and incidents')).toBeInTheDocument();
    expect(within(greyed('Enrollment')).getByText('Students by year and grade')).toBeInTheDocument();
    expect(within(greyed('Enrollment')).getByText('School Opened on September 1, 2026. No state data yet.')).toBeInTheDocument();
    expect(within(pages).getByText('Contact Information').closest('[aria-disabled="true"]')).toBeNull();
  });

  it('says nothing of the kind for a school the state has reported on', async () => {
    await renderSchool(40);
    expect(screen.queryByText(/State data currently minimal/)).not.toBeInTheDocument();
  });

  it('says in one line that there\'s no enrollment, rather than showing empty charts and projected zeros', async () => {
    await store.dispatch(fetchAllSchoolData(41));
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/school/41/enrollment']}>
          <SchoolEnrollment />
        </MemoryRouter>
      </Provider>
    );
    expect(await screen.findByText('The state hasn\'t reported enrollment for this school.', {}, TIMEOUT)).toBeInTheDocument();
    expect(screen.queryByText('Enrollment Projections')).not.toBeInTheDocument();
    // The page says why, as the overview does
    expect(screen.getByText('School Opened on September 1, 2026. State data currently minimal.')).toBeInTheDocument();
  });
});

describe('A school no longer in the state\'s list', () => {
  it('keeps its page without a box to ask about it, since the Ask has no data on it', async () => {
    await renderSchool(22);
    expect(screen.getByRole('heading', { level: 1, name: 'Bluff School' })).toBeInTheDocument();
    expect(screen.queryByText(/^Ask About/)).not.toBeInTheDocument();
    // Its Ask tab is greyed out, saying why
    const ask = store.getState().page.school.availablePages.find(tab => tab.shortName === 'Ask')!;
    expect(ask.enabled).toBe(false);
    expect(ask.tooltip).toMatch(/no longer in the state's list/);
  });
});

describe("The school's own Ask page", () => {
  it('is titled for the school', async () => {
    await store.dispatch(fetchAllSchoolData(20));
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/school/20/ask']}>
          <Routes>
            <Route path="/school/:id/ask" element={<AskPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Ask About Concord High School' })).toBeInTheDocument();
    expect(screen.getByText(/^Ask about this school, or how it compares with other schools and the state\./)).toBeInTheDocument();
    // Opened without a question: examples about the school to try, its district's spending among them
    expect(screen.getByRole('button', { name: 'What do Concord High School graduates do after high school?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'How much does Concord spend per student?' })).toBeInTheDocument();
  });
});

describe('Back to the district', () => {
  const renderAt = (path: string) =>
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[path]}>
          <BackToDistrict />
        </MemoryRouter>
      </Provider>
    );

  it('links a charter school to the district serving its town', async () => {
    await store.dispatch(fetchAllSchoolData(40));
    renderAt('/school/40/academic');
    const back = await screen.findByRole('link', { name: 'Back to Conway School District' }, TIMEOUT);
    expect(back).toHaveAttribute('href', '/district/113');
  });

  it('links every school page back to the school\'s district', async () => {
    await store.dispatch(fetchAllSchoolData(20));
    renderAt('/school/20/academic');
    const back = screen.getByRole('link', { name: 'Back to Concord School District' });
    expect(back).toHaveAttribute('href', '/district/111');
    expect(back).toHaveTextContent('Concord School District');
  });

  it('shows nothing off school pages, or before the school\'s own district is loaded', async () => {
    await store.dispatch(fetchAllSchoolData(20));
    const { unmount } = renderAt('/district/111');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    unmount();
    // A district left over from an earlier page isn't this school's
    await store.dispatch(fetchDistrictById(271));
    renderAt('/school/20');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
