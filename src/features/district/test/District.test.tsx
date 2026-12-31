import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { store } from '@/store/store';
import { fetchData } from '@/services/api/utils/apiUtils';
import { fetchAllDistrictData } from '@/store/slices/locationSlice';
import { fixtureFor } from '@/features/state/test/stateApiFixtures';
import AskPage from '@/features/ask/AskPage';
import District from '../pages/District';
import { districtFacts, districtPhoneTitle, gradeRange, listNames, serviceTerms } from '../utils/labels';
import { fullText } from '@/test/fullText';

vi.mock('@/services/api/utils/apiUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/utils/apiUtils')>();
  return { ...actual, fetchData: vi.fn() };
});

const grades = (...names: string[]) => names.map(name => ({
  id: ['Preschool', 'Kindergarten', ...Array.from({ length: 12 }, (_, n) => `Grade ${n + 1}`)].indexOf(name) + 1,
  name,
}));
const K8 = grades('Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8');
const PK5 = grades('Preschool', 'Kindergarten', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5');
const HIGH = grades('Grade 9', 'Grade 10', 'Grade 11', 'Grade 12');

// District test results for all students in all grades; a null share with an exception is one the
// state withheld as under 10% or over 90%
const result = (districtId: number, year: number, subject: number, proficient: number | null, exception: string | null = null) => ({
  id: districtId * 100000 + year * 10 + subject,
  year,
  district_id: districtId,
  school_id: null,
  assessment_subgroup_id: 1,
  assessment_subject_id: subject,
  grade_id: null,
  level_4_percentage: null,
  above_proficient_percentage: proficient,
  above_proficient_percentage_exception: exception,
});
const plans = (districtId: number, year: number, counts: Record<string, number>) =>
  Object.entries(counts).map(([name, value], index) => ({ district_id: districtId, year, value, post_graduation_type: { id: index + 1, name } }));

// Each district's responses, by path under /api/v1/; anything else is a statewide request
const DISTRICTS: Record<number, Record<string, unknown>> = {
  111: {
    'location/district/111': { id: 111, name: 'Concord', sau_id: 8, is_public: true, towns: [111], grades: [...PK5, ...grades('Grade 6', 'Grade 7', 'Grade 8'), ...HIGH] },
    'location/school': [
      { id: 2, name: 'Concord High School', district_id: 111, grades: HIGH },
      { id: 1, name: 'Abbot-Downing School', district_id: 111, grades: PK5 },
    ],
    'location/town': [{ id: 111, name: 'Concord' }],
    'location/sau': [{ id: 8, name: 'Concord SAU Office' }],
    'finance/per-pupil/district': [
      { id: 1, year: 2015, total: 15000, district_id: 111 },
      { id: 2, year: 2025, total: 24351, district_id: 111 },
    ],
    'enrollment/town': [
      { id: 1, town_id: 111, grade_id: 3, year: 2015, enrollment: 2500 },
      { id: 2, town_id: 111, grade_id: 4, year: 2015, enrollment: 2000 },
      { id: 3, town_id: 111, grade_id: 3, year: 2026, enrollment: 2000 },
      { id: 4, town_id: 111, grade_id: 4, year: 2026, enrollment: 1701 },
    ],
    'education-freedom-account/entry': [
      { id: 1, town_id: 111, year: 2022, entry_type_id: 1, value: 50 },
      { id: 2, town_id: 111, year: 2027, entry_type_id: 1, value: 377 },
    ],
    'staff/district/teacher-average-salary': [
      { id: 1, district_id: 111, year: 2015, salary: 70000 },
      { id: 2, district_id: 111, year: 2026, salary: 90763 },
    ],
    'assessment/district': [result(111, 2015, 1, 43), result(111, 2015, 2, 51), result(111, 2026, 1, 41), result(111, 2026, 2, 55)],
    'outcome/outcome/graduation-cohort/district': [
      { district_id: 111, year: 2015, cohort_size: 300, graduate: 246, earned_hiset: 0, dropped_out: 5 },
      { district_id: 111, year: 2025, cohort_size: 371, graduate: 271, earned_hiset: 13, dropped_out: 4 },
    ],
    // The class of 2025: 45% planning college, plans unknown for 35%
    'outcome/outcome/post-graduation/district': [
      ...plans(111, 2015, { '4 Year College': 60, 'Less 4 Year College': 15, Employed: 20, Unknown: 5 }),
      ...plans(111, 2025, { '4 Year College': 40, 'Less 4 Year College': 5, Employed: 20, Unknown: 35 }),
    ],
  },
  // Runs no schools
  5: {
    'location/district/5': { id: 5, name: 'Albany', sau_id: 9, is_public: true, towns: [5], grades: K8 },
    'location/school': [],
    'location/town': [{ id: 5, name: 'Albany' }],
    'location/sau': [{ id: 9, name: 'SAU 9 Office' }],
    'finance/per-pupil/district': [],
    'enrollment/town': [
      { id: 5, town_id: 5, grade_id: 3, year: 2015, enrollment: 90 },
      { id: 6, town_id: 5, grade_id: 3, year: 2026, enrollment: 67 },
    ],
    'education-freedom-account/entry': [{ id: 3, town_id: 5, year: 2027, entry_type_id: 1, value: 3 }],
  },
  // Sends its students to Maine, whom the state's count leaves out
  91: {
    'location/district/91': { id: 91, name: 'Chatham', sau_id: 9, is_public: true, towns: [91], grades: K8 },
    'location/school': [],
    'location/town': [{ id: 91, name: 'Chatham' }],
    'location/sau': [{ id: 9, name: 'SAU 9 Office' }],
    'finance/per-pupil/district': [],
    'enrollment/town': [
      { id: 8, town_id: 91, grade_id: 3, year: 2016, enrollment: 1 },
      { id: 9, town_id: 91, grade_id: 3, year: 2026, enrollment: 3 },
    ],
    'education-freedom-account/entry': [],
  },
  // A K-8 district whose latest math result was withheld as over 90%
  327: {
    'location/district/327': { id: 327, name: 'Lyme', sau_id: 76, is_public: true, towns: [327], grades: K8 },
    'location/school': [{ id: 3, name: 'Lyme Elementary School', district_id: 327, grades: K8 }],
    'location/town': [{ id: 327, name: 'Lyme' }],
    'location/sau': [{ id: 76, name: 'SAU 76 Office' }],
    'finance/per-pupil/district': [{ id: 3, year: 2025, total: 33556, district_id: 327 }],
    'enrollment/town': [{ id: 7, town_id: 327, grade_id: 3, year: 2026, enrollment: 252 }],
    'education-freedom-account/entry': [],
    'staff/district/teacher-average-salary': [{ id: 3, district_id: 327, year: 2026, salary: 85054 }],
    'assessment/district': [result(327, 2015, 1, 69), result(327, 2026, 1, null, 'SCORE_OVER_90'), result(327, 2026, 2, 85)],
    'location/district/327/receiving': [
      receiving({ grade_low: 9, grade_high: 12, arrangement: 'tuition_contract', starts: '2026-07-01', ends: '2034-06-30',
        receiving_district_id: 142, receiving_district_name: 'Dresden', schools: [{ id: 20240, name: 'Hanover High School', grade_low: 9, grade_high: 12 }] }),
      receiving({ grade_low: 9, grade_high: 12, arrangement: 'choice', receiving_district_id: 295, receiving_district_name: 'Lebanon',
        schools: [1, 2, 3, 4].map(n => ({ id: n, name: `Lebanon School ${n}`, grade_low: 9, grade_high: 12 })) }),
      receiving({ grade_low: 9, grade_high: 12, arrangement: 'tuition_contract', starts: '2027-07-01', ends: '2037-06-30', upcoming: true,
        outside_school_name: 'Thetford Academy', outside_school_state: 'VT', outside_school_url: 'https://www.thetfordacademy.org/' }),
    ],
  },
};

// One of a district's arrangements (location/district/:id/receiving), with the fields it doesn't set left empty
function receiving(fields: Record<string, unknown>) {
  return { starts: null, ends: null, upcoming: false, source_url: 'https://example.org/contract', receiving_district_id: null,
    receiving_district_name: null, outside_school_name: null, outside_school_state: null, outside_school_url: null, schools: [], ...fields };
}

// The state's lists of charter and private schools (location/school?kind=...), by kind; none unless a test sets them
let schoolsByKind: Record<string, unknown[]> = {};

const respond = (url: string): unknown => {
  const [rawPath, query = ''] = url.split('?');
  const path = rawPath.replace(/^\/api\/v1\//, '');
  const kind = new URLSearchParams(query).get('kind');
  if (path === 'location/school' && kind) return schoolsByKind[kind] ?? [];
  const districtId = Number(new URLSearchParams(query).get('district_id') ?? path.match(/^location\/district\/(\d+)(\/receiving)?$/)?.[1]);
  // Where a district sends its students: nowhere, unless its fixture says
  if (path.endsWith('/receiving')) return DISTRICTS[districtId]?.[path] ?? [];
  return DISTRICTS[districtId]?.[path] ?? fixtureFor(url);
};

// Every request is answered from the fixtures; a request with no fixture fails the page loudly.
// Set before each test because the Vitest config resets mocks.
beforeEach(() => {
  schoolsByKind = {};
  // As in .env.development and .env.production, which tests don't load
  vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
  vi.mocked(fetchData).mockImplementation(async (url: string) => {
    const fixture = respond(url);
    if (fixture === undefined) throw new Error(`No fixture for ${url}`);
    return structuredClone(fixture);
  });
});

const CurrentPath = () => <p>At {useLocation().pathname}</p>;

const renderDistrict = async (id: number) => {
  await store.dispatch(fetchAllDistrictData(id));
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/district/${id}`]}>
        <Routes>
          <Route path="/district/:id" element={<District />} />
          <Route path="*" element={<CurrentPath />} />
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
const nav = (label: string) => document.querySelector<HTMLElement>(`nav[aria-label="${label}"]`)!;
const linkTo = (text: string) => screen.getByText(text).closest('a');

describe('District overview', () => {
  it('shows the district, its pages, key figures beside the state\'s, and its schools', async () => {
    await renderDistrict(111);
    expect(screen.getByRole('heading', { level: 1, name: 'Concord School District' })).toBeInTheDocument();
    expect(screen.getByText(fullText('SAU 8 · Serves Concord · Grades PK-12 · 2 schools'))).toBeInTheDocument();

    // A box to ask about the district beside its pages, over its schools
    const askHeading = screen.getByRole('heading', { level: 2, name: 'Ask About Concord' });
    expect(screen.getByLabelText('Your question about Concord')).toBeInTheDocument();
    expect(nav('Concord School District pages').compareDocumentPosition(askHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(askHeading.compareDocumentPosition(nav('Schools in Concord School District')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(nav('Concord School District pages').querySelectorAll('a')).toHaveLength(8);
    expect(linkTo('Academic Performance')).toHaveAttribute('href', '/district/111/academic');
    expect(linkTo('Financials')).toHaveAttribute('href', '/district/111/financials');
    expect(nav('Concord School District pages').querySelector('[aria-disabled="true"]')).toBeNull();

    // Tiles, each with the state's figure for the same year
    expect(await screen.findByText('$24,351', {}, TIMEOUT)).toBeInTheDocument();
    // One fact a line in each note
    expect(linkTo('Cost per Student')).toHaveTextContent(/Statewide \$21,000\s*Up \d+% after inflation/);
    expect(screen.getByText('3,701')).toBeInTheDocument();
    expect(screen.getByText('Public school students living in Concord')).toBeInTheDocument();
    expect(screen.getByText('Statewide 44%')).toBeInTheDocument();
    expect(screen.getByText('73.0%')).toBeInTheDocument();
    expect(screen.getByText('Statewide 87.5%')).toBeInTheDocument();
    // So many unknown plans that the college share needs saying so
    expect(linkTo('Planning to Attend College')).toHaveTextContent(/Statewide 67%\s*Plans unknown for 35%/);

    // Schools from the youngest grades up, linked to their pages
    const schools = [...nav('Schools in Concord School District').querySelectorAll('a')];
    expect(schools.map(link => link.textContent)).toEqual(['Abbot-Downing SchoolPK-5', 'Concord High School9-12']);
    expect(schools[0]).toHaveAttribute('href', '/school/1');
    // The schools come before the figures, on phones as on wide screens
    const keyFigures = screen.getByText('Key District Figures');
    expect(nav('Schools in Concord School District').compareDocumentPosition(keyFigures) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('lists the charter, private and special-education schools in its towns after its own, each under its label', async () => {
    const PRIVATE = { kind: 'private', grades: HIGH };
    schoolsByKind = {
      charter: [{ id: 40, name: 'Concord Charter Academy', district_id: 750, town_id: 111, kind: 'charter', grades: HIGH }],
      private: [
        { ...PRIVATE, id: 20320, name: 'Bishop Brady High School', district_id: 1006, town_id: 111, school_type: { id: 10, name: 'Parochial School', code: 'PA' } },
        { ...PRIVATE, id: 22930, name: 'Spaulding Academy', district_id: 1100, town_id: 111, school_type: { id: 12, name: 'In-State Special Education', code: 'IO' } },
        // In another district's town
        { ...PRIVATE, id: 26885, name: 'Crossroads Academy', district_id: 1025, town_id: 327, school_type: { id: 6, name: 'Other Private School', code: 'OT' } },
      ],
    };
    await renderDistrict(111);
    expect(await screen.findByText(fullText('Private Schools in Concord'), {}, TIMEOUT)).toBeInTheDocument();
    expect(screen.getByText(fullText('Public Charter Schools in Concord'))).toBeInTheDocument();
    expect(screen.getByText('Run by their own boards. Families apply and pay tuition.')).toBeInTheDocument();
    const links = (label: string) => [...nav(label).querySelectorAll('a')].map(link => [link.textContent, link.getAttribute('href')]);
    expect(links('Public Charter Schools in Concord')).toEqual([['Concord Charter Academy9-12', '/school/40']]);
    expect(links('Private Schools in Concord')).toEqual([['Bishop Brady High School9-12', '/school/20320']]);
    expect(links('Private Special-Education Schools in Concord')).toEqual([['Spaulding Academy9-12', '/school/22930']]);
    // Its own schools first, and still only its own in the line under its title
    expect(nav('Schools in Concord School District').compareDocumentPosition(nav('Private Schools in Concord')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText(fullText('SAU 8 · Serves Concord · Grades PK-12 · 2 schools'))).toBeInTheDocument();
    expect(screen.queryByText('Crossroads Academy')).not.toBeInTheDocument();
  });

  it('puts the box to ask beside the title on wide screens, and the pages beside the schools', async () => {
    asWideScreen();
    try {
      await renderDistrict(111);
      // No section of its own: the field sits in the title's row, before the pages
      expect(screen.queryByRole('heading', { level: 2, name: 'Ask About Concord' })).not.toBeInTheDocument();
      const field = screen.getByLabelText('Ask a question about Concord');
      expect(field.compareDocumentPosition(nav('Concord School District pages')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // One of Concord's own examples, short enough for one line
      expect([
        "Try: How do Concord's schools compare in math?",
        "Try: What is Concord's school tax rate?",
        'Try: How much state aid does Concord get?',
        'Try: What is the average class size in Concord?',
      ]).toContain(field.getAttribute('placeholder'));
      expect(screen.getByRole('button', { name: 'Ask' })).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('greys out the pages a district without schools has no data for', async () => {
    await renderDistrict(5);
    const pages = nav('Albany School District pages');
    expect([...pages.querySelectorAll('a')].map(link => link.querySelector('h3')?.textContent))
      .toEqual(['Financials', 'Enrollment', 'Education Freedom Accounts', 'Contact Information']);
    // The rest stay in place, greyed out and not links, with the tabs' reason
    const greyed = [...pages.querySelectorAll('[aria-disabled="true"]')];
    expect(greyed.map(card => card.querySelector('h3')?.textContent)).toEqual(['Academic Performance', 'Graduation / College', 'Safety', 'Staff']);
    expect(greyed.every(card => card.closest('a') === null && card.querySelector('a') === null)).toBe(true);
    // The reason shows on the card itself, not only on hover
    expect(greyed.every(card => card.textContent?.includes('Not available: runs no schools'))).toBe(true);
    expect(within(greyed[0] as HTMLElement).getByText(/does not operate schools/)).toBeInTheDocument();
    expect(screen.getByText(fullText('SAU 9 · Serves Albany · Runs no schools of its own'))).toBeInTheDocument();

    expect(await screen.findByText('67', {}, TIMEOUT)).toBeInTheDocument();
    expect(screen.queryByText('Results')).not.toBeInTheDocument();
    expect(screen.queryByText('Cost per Student')).not.toBeInTheDocument();
    expect(screen.queryByText('Schools', { selector: 'h2' })).not.toBeInTheDocument();
    // Its students go elsewhere, which the Ask can say: the box to ask stands beside its pages alone
    expect(screen.getByRole('heading', { level: 2, name: 'Ask About Albany' })).toBeInTheDocument();
  });

  it("says when the state's count leaves out students at schools in another state, without its change", async () => {
    await renderDistrict(91);
    // Once in the wide screen's note and once in the phone's
    expect(await screen.findAllByText(/Students attending Maine schools not included in NH DOE's enrollment report/, {}, TIMEOUT)).toHaveLength(2);
    expect(screen.queryByText(/200%/)).not.toBeInTheDocument();
  });

  it('shows a withheld result as over 90% with no change, and greys out graduation', async () => {
    await renderDistrict(327);
    const graduation = screen.getByText('Graduation / College').closest('[aria-disabled="true"]') as HTMLElement;
    expect(graduation).not.toBeNull();
    expect(graduation.querySelector('a')).toBeNull();
    expect(within(graduation).getByText(/does not educate Grade 12 students/)).toBeInTheDocument();
    expect(within(graduation).getByText('Not available: no grade 12')).toBeInTheDocument();
    const math = (await screen.findByText('>90%', {}, TIMEOUT)).closest('a')!;
    expect(within(math).getByText('Proficient in Math')).toBeInTheDocument();
    expect(within(math).queryByText(/Since/)).not.toBeInTheDocument();
    expect(within(linkTo('Proficient in Reading')!).getByText('85%')).toBeInTheDocument();
    // A small district's count isn't shortened on phones
    expect(within(linkTo('Students')!).queryByText('0.3K')).not.toBeInTheDocument();
    expect(screen.queryByText('Four-Year Graduation Rate')).not.toBeInTheDocument();
  });
});

describe("The district's own Ask page", () => {
  it('is titled for the district', async () => {
    await store.dispatch(fetchAllDistrictData(111));
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/district/111/ask']}>
          <Routes>
            <Route path="/district/:id/ask" element={<AskPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Ask About Concord School District' })).toBeInTheDocument();
    expect(screen.getByText(/^Ask about this district, or how it compares with other districts and the state\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toHaveAttribute('placeholder', 'Example: How has enrollment changed?');
    // Opened without a question: examples about the district to try
    expect(screen.getByText('Or try one of these:')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "How do Concord's schools compare in math?" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "What is Concord's school tax rate?" })).toBeInTheDocument();
  });

  it("is the district's tab before Contact, and not one of the overview's cards", async () => {
    await renderDistrict(111);
    const tabs = store.getState().page.district.availablePages;
    expect(tabs.slice(-3).map(tab => [tab.shortName, tab.path])).toEqual([
      ['EFAs', '/district/111/efa'], ['Ask', '/district/111/ask'], ['Contact', '/district/111/contact'],
    ]);
    expect(nav('Concord School District pages').querySelector('a[href="/district/111/ask"]')).toBeNull();
  });
});

describe('Where a district sends its students', () => {
  it('lists the schools its students attend for the grades it does not run, with the grades and terms', async () => {
    await renderDistrict(327);
    expect(await screen.findByText(fullText("Lyme's Receiving Schools"), {}, TIMEOUT)).toBeInTheDocument();
    const cards = within(nav("Lyme's receiving schools")).getAllByRole('link');
    expect(cards.map(card => card.getAttribute('href'))).toEqual(['/school/20240', '/district/295', 'https://www.thetfordacademy.org/']);
    // A school, by name
    expect(cards[0]).toHaveTextContent('Hanover High SchoolGrades 9–12 · Tuition contract through June 2034');
    // A district with more schools for the grades than a few: the district
    expect(cards[1]).toHaveTextContent("Lebanon School DistrictGrades 9–12 · Families' choice");
    // A school outside the state, signed to start later: its own site, in a new tab
    expect(cards[2]).toHaveTextContent('Thetford Academy (Vermont)Grades 9–12 · Tuition contract from July 2027(opens in a new tab)');
    expect(cards[2]).toHaveAttribute('target', '_blank');
  });

  it("isn't shown for a district that sends its students nowhere else", async () => {
    await renderDistrict(111);
    await screen.findByText(fullText('SAU 8 · Serves Concord · Grades PK-12 · 2 schools'), {}, TIMEOUT);
    expect(screen.queryByText(fullText(/Receiving Schools/))).not.toBeInTheDocument();
  });
});

describe('District labels', () => {
  it('writes a range of grades, kindergarten as K', () => {
    expect(gradeRange(0, 6)).toBe('Grades K–6');
    expect(gradeRange(9, 12)).toBe('Grades 9–12');
    expect(gradeRange(6, 6)).toBe('Grade 6');
  });

  it('gives the terms students attend on: until when, from when, or just the arrangement', () => {
    const terms = (fields: Partial<Parameters<typeof serviceTerms>[0]>) => serviceTerms({ arrangement: 'tuition_contract', starts: null, ends: null, upcoming: false, ...fields });
    expect(terms({ ends: '2034-06-30' })).toBe('Tuition contract through June 2034');
    expect(terms({ starts: '2027-07-01', ends: '2037-06-30', upcoming: true })).toBe('Tuition contract from July 2027');
    expect(terms({ arrangement: 'area_agreement', ends: '2046-06-30' })).toBe('AREA agreement through June 2046');
    expect(terms({ arrangement: 'cooperative' })).toBe('Member of the cooperative');
  });

  it('lists names with "and" before the last', () => {
    expect(listNames(['Concord'])).toBe('Concord');
    expect(listNames(['Hampton', 'Hampton Falls'])).toBe('Hampton and Hampton Falls');
    expect(listNames(['Brentwood', 'East Kingston', 'Exeter'])).toBe('Brentwood, East Kingston and Exeter');
  });

  it('describes the district under its title', () => {
    expect(districtFacts({ sauId: 16, towns: [{ name: 'Exeter' }, { name: 'Stratham' }], grades: HIGH, schoolCount: 1 }))
      .toEqual(['SAU 16', 'Serves Exeter and Stratham', 'Grades 9-12', '1 school']);
  });

  it('on phones, puts the SAU in the title and keeps only the towns under it', () => {
    expect(districtPhoneTitle('Concord', 8)).toBe('Concord (SAU 8)');
    expect(districtFacts({ sauId: 16, towns: [{ name: 'Exeter' }, { name: 'Stratham' }], grades: HIGH, schoolCount: 1, phone: true }))
      .toEqual(['Serves Exeter and Stratham']);
    expect(districtFacts({ sauId: 9, towns: [{ name: 'Albany' }], schoolCount: 0, phone: true }))
      .toEqual(['Serves Albany', 'Runs no schools of its own']);
  });
});
