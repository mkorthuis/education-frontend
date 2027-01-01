import type { FigureTableModel, TileGroupModel, TileModel } from '@/features/entity/overview/tileModels';
import type { SafetyCardModel } from '@/features/entity/safetyCards';
import type { Sau } from '@/store/slices/locationSlice';
import { districtTitle, listNames, TOWN_SCHOOLS } from '@/features/district/utils/labels';
import { sauAddress, sauPhone, schoolAddressLines, SchoolContact } from '@/features/entity/contactDetails';
import { principalName } from '@/features/school/utils/labels';
import { isSpecialEducationSchool } from '@/features/school/utils/privateSchool';
import { formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { PAGE_REGISTRY, PageEntry } from '@/routes/pageRegistry';
import { formatGradesDisplay, sortStaffByTypeAndName } from '@/utils/formatting';
import { SHARE_IMAGE_SIZE } from './shareImage';

/**
 * The HTML written for every address on the site at build time (scripts/prerender.ts), so search
 * engines, link previews and visitors without JavaScript get each page's own title, description and
 * links. The app replaces the page's content when it starts.
 */

export const SITE_NAME = 'NH Education Facts';
export const SITE_URL = 'https://www.nhfacts.com';

const SOURCE = 'from New Hampshire Department of Education data';

// -------------------- Names and titles --------------------

/** A school with its town, which tells apart schools that share a name */
export const schoolName = (school: { name: string }, town?: string): string => (town ? `${school.name}, ${town}` : school.name);

const pageKey = (page: PageEntry): string => page.id.split('.')[1];

/**
 * The browser title for a page, e.g. "Financials – Concord School District | NH Education Facts".
 * `subject` is the district or school a page is about; statewide pages say they cover New Hampshire.
 */
export const pageTitle = (page: PageEntry, subject?: string): string => {
  if (page.id === PAGE_REGISTRY.general.home.id) return SITE_NAME;
  if (page.id.startsWith('state.')) {
    return `${page.displayName}${/New Hampshire|Statewide/.test(page.displayName) ? '' : ' – New Hampshire'} | ${SITE_NAME}`;
  }
  if (subject) return `${pageKey(page) === 'overview' ? subject : `${page.displayName} – ${subject}`} | ${SITE_NAME}`;
  return `${page.displayName} | ${SITE_NAME}`;
};

// -------------------- What each page shows --------------------

// From the About page's list of the data the site delivers
const SHOWS: Record<string, string> = {
  academic: 'Test results in math, reading and science, by grade and student group',
  outcomes: "Graduation rates, dropouts and graduates' plans after high school",
  financials: 'Cost per pupil, spending and revenue, and assets and liabilities',
  safety: 'Bullying, harassment, suspensions and expulsions, restraints and seclusions, and truancy',
  staff: "Teacher salaries, staff by role, teachers' education and average class size",
  enrollment: 'Enrollment by grade and year, English learners and low-income students, and projections',
  efa: 'Education Freedom Account students by year and town, and their estimated state cost',
  contact: 'Address, phone, website and key staff',
};

// English learners are reported by district only
const SCHOOL_SHOWS: Record<string, string> = { ...SHOWS, enrollment: 'Enrollment by grade and year, and projections' };

const STATE_SHOWS: Record<string, string> = {
  overview: "Statewide figures for New Hampshire's public schools: enrollment, test results, graduation, spending, staff, safety and Education Freedom Accounts",
  academic: "New Hampshire's statewide test results in math, reading and science, by grade and student group",
  outcomes: "New Hampshire's statewide graduation rates, dropouts and graduates' plans after high school",
  financials: "New Hampshire's statewide cost per pupil and total school spending over time",
  share: "What would change if New Hampshire's state government paid a larger share of school costs: the statewide property tax, the state's other taxes and each town's school taxes",
  safety: 'Bullying, harassment, suspensions and expulsions, restraints and seclusions, and truancy in New Hampshire schools statewide',
  staff: "New Hampshire's statewide teacher salaries, staff by role, teachers' education and average class size",
  enrollment: "New Hampshire's statewide enrollment by grade and year, with English learners and low-income students",
  efa: 'Education Freedom Account students in New Hampshire and their estimated state cost, statewide and by town',
};

const GENERAL_DESCRIPTIONS: Record<string, string> = {
  home: `Facts about New Hampshire's public schools: enrollment, test results, graduation, spending, staff and safety for every district and school, ${SOURCE}. Or ask a question in your own words.`,
  about: 'Who runs NH Education Facts, why it was started, what data it covers and how it keeps the data accurate and fact-based.',
  districts: "All of New Hampshire's public school districts, with each one's enrollment, test results, graduation, spending, staff and safety.",
  schools: "All of New Hampshire's public schools, public charter schools among them, and its private schools, with each one's enrollment, safety and other figures.",
  ask: "Ask a question about New Hampshire's public schools in your own words. Answers use this site's data, with charts and links to the sources.",
  propertyTaxes: "Pick your New Hampshire town and enter your home's value to see how much of your property tax funds local schools, what it pays for, how it's changed in 10 years and how it compares with the state.",
  datasources: 'Where every figure on NH Education Facts comes from: New Hampshire Department of Education reports and federal sources.',
  privacy: 'How NH Education Facts collects and uses information about visitors.',
  terms: 'The terms for using NH Education Facts.',
  contact: 'How to reach NH Education Facts with questions, corrections or suggestions.',
  faq: 'Answers to common questions about NH Education Facts and New Hampshire school data.',
};

// What an overview sums up, from the other pages the district or school has
const TOPICS: Record<string, string> = {
  enrollment: 'enrollment',
  academic: 'test results',
  outcomes: 'graduation',
  financials: 'spending',
  staff: 'staff',
  safety: 'safety',
  efa: 'Education Freedom Accounts',
};

// What a private school's page sums up, by its tiles (see privateSchoolTileGroups)
const PRIVATE_TOPICS: { topic: string; tiles: string[] }[] = [
  { topic: 'enrollment', tiles: ['students'] },
  { topic: 'tuition', tiles: ['tuition'] },
  { topic: 'Education Freedom Accounts', tiles: ['efa-students', 'efa-payments'] },
  { topic: 'finances', tiles: ['revenue', 'spending', 'staff-pay', 'net-assets'] },
  { topic: 'safety', tiles: ['restraints', 'seclusions'] },
];

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

// -------------------- The site's pages --------------------

export interface SiteDistrict {
  id: number;
  name: string;
  sau_id: number;
  towns: number[];
  grades: { name: string }[];
}

export interface SiteSchool extends SchoolContact {
  id: number;
  name: string;
  district_id: number;
  town_id: number;
  /** Its contact page's details, from the state's list */
  phone?: string | null;
  principal_first_name?: string | null;
  principal_last_name?: string | null;
  webpage?: string | null;
  grades: { name: string }[];
  /** 'charter' for a public charter school, which belongs to no district; 'private' for a private school */
  kind?: string | null;
  /** The state's type, whose code tells a private special-education school (see isSpecialEducationSchool) */
  school_type?: { code?: string | null } | null;
  /** A new school's topics with no data yet, whose pages it doesn't have */
  open_date?: string | null;
  not_yet_reported?: string[];
  /** Its latest October enrollment, which picks a district's share image photo (its largest school's) */
  latest_enrollment?: { total?: number } | null;
}

export interface SiteTown {
  id: number;
  name: string;
}

/** The current public districts, schools (of every kind) and towns, as the API lists them */
export interface SiteIndex {
  districts: SiteDistrict[];
  schools: SiteSchool[];
  towns: SiteTown[];
  /** The SAUs, whose offices the contact pages give */
  saus?: Sau[];
}

export interface PageLink {
  href: string;
  text: string;
}

export interface StaticPage {
  path: string;
  title: string;
  heading: string;
  description: string;
  /** Lists of links, each under a heading */
  sections: { heading: string; links: PageLink[] }[];
  /** Home to this page, e.g. Home › All Districts › Concord School District › Financials */
  breadcrumbs: PageLink[];
  /** The key figures the page's tiles show, as on the overview: all of them there, a topic page's own on it */
  figures: TileGroupModel[];
  /** A heading over the figures' groups ("Key Statewide Figures"); without one, each group's title is a heading */
  figuresHeading?: string;
  /** Lines under headings: a contact page's addresses and staff, a safety page's cards */
  facts?: { heading: string; lines: string[] }[];
  /** A topic page's figures by year */
  tables?: FigureTableModel[];
  /** Whether search engines should index it */
  index: boolean;
  /** The picture a shared link shows (see shareImage.ts): its address on the site and what it says */
  image?: { url: string; alt: string };
}

/** A page's address without its optional parts, e.g. /district/:id/financials/:tab? → /district/12/financials */
export const basePath = (pattern: string, id?: number): string =>
  pattern.replace(/\/:[A-Za-z]+\?/g, '').replace(':id', String(id ?? ''));

const isEnabled = (page: PageEntry, entity: unknown): boolean =>
  typeof page.enabled === 'function' ? Boolean(page.enabled(entity)) : page.enabled;

const byName = <T extends { name: string }>(a: T, b: T): number => a.name.localeCompare(b.name);

/**
 * Key figures written into the pages: by district id (from districtTileGroups), by school id
 * (schoolTileGroups, or privateSchoolTileGroups for a private school), and the state's
 * (stateTileGroups) for the statewide pages and the home page
 */
export interface PageFigures {
  districts?: Map<number, TileGroupModel[]>;
  schools?: Map<number, TileGroupModel[]>;
  state?: TileGroupModel[];
  /** The tiles' figures by year (districtFigureTables, schoolFigureTables), for the topic pages */
  districtTables?: Map<number, FigureTableModel[]>;
  schoolTables?: Map<number, FigureTableModel[]>;
  /** The safety pages' cards (safetyCards) */
  districtSafety?: Map<number, SafetyCardModel[]>;
  schoolSafety?: Map<number, SafetyCardModel[]>;
}

const STATE_FIGURES_HEADING = 'Key Statewide Figures';

/** A topic page's own tiles from the overview's: the financials page's spending, the academics page's test results */
const figuresFor = (groups: TileGroupModel[], key: string): TileGroupModel[] =>
  groups
    .map(group => (key === 'overview' ? group : { ...group, tiles: group.tiles.filter(tile => tile.page === key) }))
    .filter(group => group.tiles.length > 0);

/** A topic page's own tables; the overview sums up the tiles alone */
const tablesFor = (tables: FigureTableModel[] | undefined, key: string): FigureTableModel[] =>
  key === 'overview' ? [] : (tables ?? []).filter(table => table.page === key);

/** A card as a sentence: "Bullying: No Bullying Incidents In 24/25 (None Reported). 100% Lower Than State Average." */
export const safetyCardText = (card: SafetyCardModel): string =>
  `${card.title}: ${card.headline}${card.note ? ` ${card.note}` : ''}.${card.comparison ? ` ${card.comparison}.` : ''}`;

/** A safety page's cards, as on the page */
const safetyFacts = (cards: SafetyCardModel[] | undefined) =>
  cards?.length ? [{ heading: 'Key Safety Figures', lines: cards.map(safetyCardText) }] : [];

/**
 * An SAU's office and staff, as the contact pages give them, without email addresses. A district's
 * page heads them with the office's name; a school's puts them under "Administration".
 */
const sauFacts = (sau: Sau | undefined, under?: string) => {
  if (!sau) return [];
  const office = `${sau.name ?? ''} (SAU #${sau.id})`.trim();
  const lines = [sauAddress(sau), sauPhone(sau.phone), ...(sau.webpage ? [sau.webpage] : [])];
  return [
    under ? { heading: under, lines: [office, ...lines] } : { heading: office, lines },
    { heading: 'Key Staff', lines: sortStaffByTypeAndName(sau.staff ?? []).map(staff => `${staff.first_name} ${staff.last_name} - ${staff.title}`) },
  ].filter(fact => fact.lines.length > 0);
};

/** A district's schools with their grades, as its contact page lists them: "Concord High School (9-12)" */
const schoolsFacts = (schools: SiteSchool[]) => schools.length
  ? [{
      heading: 'Schools',
      lines: schools.map(school => {
        const grades = formatGradesDisplay(school as Parameters<typeof formatGradesDisplay>[0]);
        return grades ? `${school.name} (${grades})` : school.name;
      }),
    }]
  : [];

/** A school's address, phone, principal and website, and its SAU's office (a charter school has none) */
const schoolContactFacts = (school: SiteSchool, sau: Sau | undefined) => [
  { heading: 'Contact Information', lines: [...schoolAddressLines(school), ...(school.phone ? [school.phone] : [])] },
  { heading: 'Principal', lines: [principalName(school)].filter(Boolean) },
  { heading: 'School Website', lines: school.webpage ? [school.webpage] : [] },
  ...sauFacts(sau, 'Administration'),
].filter(fact => fact.lines.length > 0);

/**
 * What a district's overview loads, as the app decides it: test results and salaries for a district
 * that runs schools, graduation for one with a graduation page
 */
export const districtFigureScope = (index: SiteIndex): { id: number; hasSchools: boolean; hasGraduation: boolean }[] => {
  const publicIds = new Set(index.districts.map(district => district.id));
  const schools = index.schools.filter(school => publicIds.has(school.district_id));
  return index.districts.map(district => {
    const own = schools.filter(school => school.district_id === district.id);
    return { id: district.id, hasSchools: own.length > 0, hasGraduation: isEnabled(PAGE_REGISTRY.district.outcomes, { ...district, schools: own }) };
  });
};

/** A public charter school: run by its own board, not a school district */
const isCharter = (school: SiteSchool): boolean => school.kind === 'charter';

/** A private school: run by its own board, a church or a company; one page, its overview */
const isPrivate = (school: SiteSchool): boolean => school.kind === 'private';

/** The schools the site has pages for: schools in a public school district, and public charter schools */
const publicSchools = (index: SiteIndex): SiteSchool[] => {
  const publicIds = new Set(index.districts.map(district => district.id));
  return index.schools.filter(school => publicIds.has(school.district_id) || isCharter(school));
};

/**
 * What a school's overview loads and compares, as the app decides it: graduation for a school with
 * a graduation page; its district's test scores when the district has other schools, and its
 * district's graduation when the district has another high school. A charter school has no district
 * (districtId null) and compares with the state's figures alone.
 */
export const schoolFigureScope = (index: SiteIndex) => {
  const schools = publicSchools(index);
  const hasGraduation = (school: SiteSchool) => isEnabled(PAGE_REGISTRY.school.outcomes, school);
  return schools.map(school => {
    const charter = isCharter(school);
    const others = charter ? [] : schools.filter(other => other.district_id === school.district_id && other.id !== school.id);
    return {
      id: school.id,
      districtId: charter ? null : school.district_id,
      hasGraduation: hasGraduation(school),
      compareDistrict: others.length > 0,
      compareDistrictGraduation: others.some(hasGraduation),
    };
  });
};

export const staticPages = (index: SiteIndex, figures: PageFigures = {}): StaticPage[] => {
  const townName = new Map(index.towns.map(town => [town.id, town.name]));
  const districts = [...index.districts].sort(byName);
  const districtById = new Map(districts.map(district => [district.id, district]));
  const sauById = new Map((index.saus ?? []).map(sau => [sau.id, sau]));
  // Public schools: schools in a public school district, and charter schools; private schools are written apart
  const byNameAndTown = (a: SiteSchool, b: SiteSchool) => byName(a, b) || (townName.get(a.town_id) ?? '').localeCompare(townName.get(b.town_id) ?? '');
  const schools = publicSchools(index).sort(byNameAndTown);
  const privateSchools = index.schools.filter(isPrivate).sort(byNameAndTown);
  const schoolsOf = (districtId: number) => schools.filter(school => school.district_id === districtId);
  // The schools in a district's towns that it doesn't run, which its overview lists after its own:
  // charter schools, private schools and private special-education schools, each under its label
  const townSchools = [
    { ...TOWN_SCHOOLS.charter, schools: schools.filter(isCharter) },
    { ...TOWN_SCHOOLS.private, schools: privateSchools.filter(school => !isSpecialEducationSchool(school)) },
    { ...TOWN_SCHOOLS.specialEducation, schools: privateSchools.filter(isSpecialEducationSchool) },
  ];
  const townSchoolSections = (towns: number[]) => townSchools.flatMap(({ label, schools: kind }) => {
    const here = kind.filter(school => towns.includes(school.town_id));
    const places = listNames(towns.filter(town => here.some(school => school.town_id === town)).map(town => townName.get(town) ?? ''));
    return here.length ? [{ heading: `${label} in ${places}`, links: here.map(schoolLink) }] : [];
  });

  const districtLink = (district: SiteDistrict): PageLink => ({ href: basePath(PAGE_REGISTRY.district.overview.urlPatterns[0], district.id), text: districtTitle(district.name) });
  const schoolLink = (school: SiteSchool): PageLink => ({ href: basePath(PAGE_REGISTRY.school.overview.urlPatterns[0], school.id), text: schoolName(school, townName.get(school.town_id)) });
  const pageLink = (page: PageEntry, id?: number): PageLink => ({ href: basePath(page.urlPatterns[0], id), text: page.shortName ?? page.displayName });
  const general = PAGE_REGISTRY.general;
  const mainLinks = [general.home, PAGE_REGISTRY.state.overview, general.districts, general.schools, general.ask, general.about, general.datasources].map(page => pageLink(page));
  const home: PageLink = { href: general.home.urlPatterns[0], text: SITE_NAME };
  const crumb = (page: PageEntry, id?: number): PageLink => ({ href: basePath(page.urlPatterns[0], id), text: page.displayName });

  const pages: StaticPage[] = [];

  for (const page of Object.values(general)) {
    const key = pageKey(page);
    const sections = [{ heading: 'On this site', links: mainLinks.filter(link => link.href !== page.urlPatterns[0]) }];
    if (key === 'districts') sections.unshift({ heading: 'Districts', links: districts.map(districtLink) });
    if (key === 'schools') {
      sections.unshift(
        { heading: 'Public Schools', links: schools.map(schoolLink) },
        { heading: 'Private Schools', links: privateSchools.map(schoolLink) },
      );
    }
    pages.push({
      path: page.urlPatterns[0],
      title: pageTitle(page),
      heading: page.displayName,
      description: GENERAL_DESCRIPTIONS[key] ?? `${page.displayName}, ${SITE_NAME}.`,
      sections,
      breadcrumbs: page === general.home ? [home] : [home, crumb(page)],
      // The home page sums up the state, as the statewide overview does
      ...(page === general.home ? { figures: figuresFor(figures.state ?? [], 'overview'), figuresHeading: STATE_FIGURES_HEADING } : { figures: [] }),
      index: true,
    });
  }

  const statePages = Object.values(PAGE_REGISTRY.state);
  const statewide: PageLink = { href: PAGE_REGISTRY.state.overview.urlPatterns[0], text: 'Statewide Data' };
  for (const page of statePages) {
    const overview = pageKey(page) === 'overview';
    pages.push({
      path: page.urlPatterns[0],
      title: pageTitle(page),
      heading: overview ? 'New Hampshire Statewide Data' : page.displayName.includes('New Hampshire') ? page.displayName : `New Hampshire: ${page.displayName}`,
      description: `${STATE_SHOWS[pageKey(page)] ?? page.displayName}, ${SOURCE}.`,
      sections: [
        { heading: 'Statewide', links: statePages.map(statePage => pageLink(statePage)) },
        { heading: 'On this site', links: mainLinks },
      ],
      breadcrumbs: overview ? [home, statewide] : [home, statewide, crumb(page)],
      figures: figuresFor(figures.state ?? [], pageKey(page)),
      figuresHeading: STATE_FIGURES_HEADING,
      index: true,
    });
  }

  for (const district of districts) {
    const ownSchools = schoolsOf(district.id);
    const entity = { ...district, schools: ownSchools };
    const name = districtTitle(district.name);
    const towns = district.towns.map(id => townName.get(id)).filter((town): town is string => Boolean(town));
    const where = !towns.length || (towns.length === 1 && towns[0] === district.name) ? '' : ` (${listNames(towns)})`;
    const enabled = Object.values(PAGE_REGISTRY.district).filter(page => page.prerender !== false && isEnabled(page, entity));
    const topics = enabled.map(page => TOPICS[pageKey(page)]).filter(Boolean);
    const sections = [
      { heading: name, links: enabled.map(page => pageLink(page, district.id)) },
      ...(ownSchools.length ? [{ heading: 'Schools', links: ownSchools.map(schoolLink) }] : []),
      ...townSchoolSections(district.towns),
      { heading: 'On this site', links: mainLinks },
    ];
    for (const page of enabled) {
      const key = pageKey(page);
      const overview = ownSchools.length
        ? `${capitalized(listNames(topics))} for ${name}${where}, ${SOURCE}.`
        : `${name}${where} doesn't run its own schools. See its ${listNames(topics)}, ${SOURCE}.`;
      const trail = [home, crumb(general.districts), districtLink(district)];
      pages.push({
        path: basePath(page.urlPatterns[0], district.id),
        title: pageTitle(page, name),
        heading: key === 'overview' ? name : `${name}: ${page.displayName}`,
        description: key === 'overview' ? overview : `${SHOWS[key] ?? page.displayName} for ${name}${where}, ${SOURCE}.`,
        sections,
        breadcrumbs: key === 'overview' ? trail : [...trail, crumb(page, district.id)],
        figures: figuresFor(figures.districts?.get(district.id) ?? [], key),
        facts: key === 'contact' ? [...sauFacts(sauById.get(district.sau_id)), ...schoolsFacts(ownSchools)]
          : key === 'safety' ? safetyFacts(figures.districtSafety?.get(district.id)) : [],
        tables: tablesFor(figures.districtTables?.get(district.id), key),
        index: true,
      });
    }
  }

  for (const school of schools) {
    const district = districtById.get(school.district_id);
    const town = townName.get(school.town_id);
    const name = schoolName(school, town);
    const enabled = Object.values(PAGE_REGISTRY.school).filter(page => page.prerender !== false && isEnabled(page, school));
    const topics = enabled.map(page => TOPICS[pageKey(page)]).filter(Boolean);
    // A charter school's own board isn't a district: it's described as what it is
    const inDistrict = district ? ` (${districtTitle(district.name)})` : isCharter(school) ? ' (public charter school)' : '';
    const sections = [
      { heading: name, links: enabled.map(page => pageLink(page, school.id)) },
      ...(district ? [{ heading: 'District', links: [districtLink(district)] }] : []),
      { heading: 'On this site', links: mainLinks },
    ];
    const trail = [home, ...(district ? [districtLink(district)] : [crumb(general.schools)]), schoolLink(school)];
    for (const page of enabled) {
      const key = pageKey(page);
      pages.push({
        path: basePath(page.urlPatterns[0], school.id),
        title: pageTitle(page, name),
        heading: key === 'overview' ? name : `${name}: ${page.displayName}`,
        description: key === 'overview'
          ? `${capitalized(listNames(topics))} for ${name}${inDistrict}, ${SOURCE}.`
          : `${SCHOOL_SHOWS[key] ?? page.displayName} for ${name}${inDistrict}, ${SOURCE}.`,
        sections,
        breadcrumbs: key === 'overview' ? trail : [...trail, crumb(page, school.id)],
        figures: figuresFor(figures.schools?.get(school.id) ?? [], key),
        // The app shows the SAU of the school's district; a charter school has none
        facts: key === 'contact' ? schoolContactFacts(school, district ? sauById.get(district.sau_id) : undefined)
          : key === 'safety' ? safetyFacts(figures.schoolSafety?.get(school.id)) : [],
        tables: tablesFor(figures.schoolTables?.get(school.id), key),
        index: true,
      });
    }
  }

  // A private school has its overview alone, which draws on the state's reports and other public records:
  // the NCES Private School Survey, its IRS Form 990, its own website's tuition and the EFA program's reports
  const overview = PAGE_REGISTRY.school.overview;
  for (const school of privateSchools) {
    const name = schoolName(school, townName.get(school.town_id));
    const groups = figures.schools?.get(school.id) ?? [];
    const shown = new Set(groups.flatMap(group => group.tiles.map(tile => tile.key)));
    const topics = PRIVATE_TOPICS.filter(({ tiles }) => tiles.some(key => shown.has(key))).map(({ topic }) => topic);
    pages.push({
      path: basePath(overview.urlPatterns[0], school.id),
      title: pageTitle(overview, name),
      heading: name,
      description: topics.length
        ? `${capitalized(listNames(topics))} for ${name}, a private school, from state reports and other public records.`
        : `${name} is a private school. Its address, phone and website, from the state's list of schools.`,
      sections: [{ heading: 'On this site', links: mainLinks }],
      breadcrumbs: [home, schoolLink(school)],
      figures: groups,
      index: true,
    });
  }

  // Signed-in pages: the app alone, kept out of search results
  for (const page of Object.values(PAGE_REGISTRY.admin)) {
    pages.push({ path: page.urlPatterns[0], title: pageTitle(page), heading: page.displayName, description: '', sections: [], breadcrumbs: [], figures: [], index: false });
  }

  return pages;
};

/** Served, with a 404 status, for any address the site doesn't have; the app shows its not-found page */
export const notFoundPage = (): StaticPage => ({
  path: '/404',
  title: `Page not found | ${SITE_NAME}`,
  heading: 'Page not found',
  description: "We couldn't find that page.",
  sections: [{ heading: 'On this site', links: [PAGE_REGISTRY.general.home, PAGE_REGISTRY.general.districts, PAGE_REGISTRY.general.schools].map(page => ({ href: page.urlPatterns[0], text: page.displayName })) }],
  breadcrumbs: [],
  figures: [],
  index: false,
});

/**
 * The server's rewrites for addresses with optional parts, e.g. /district/12/financials/revenue is
 * served the page written for /district/12/financials, and for pages not written at build time:
 * /district/12/ask, and a conversation there (/district/12/ask/k3J9xQ2mWb), are served /district/12's,
 * and the app shows the Ask page. /ask/k3J9xQ2mWb is served /ask's.
 * An id the site doesn't have finds no file, so it gets the 404 page.
 */
export const paramRewrites = (): { source: string; destination: string }[] =>
  Object.values(PAGE_REGISTRY).flatMap(category => Object.values(category)).flatMap(page => {
    // The page's address without its optional parts, and the file it's served: its own, or for a page
    // not written at build time, the page above it's (a place's Ask page, its overview's)
    const base = page.urlPatterns[0].replace(/\/:[A-Za-z]+\?/g, '');
    const destination = `${page.prerender === false ? base.replace(/\/[^/]+$/, '') : base}/index.html`;
    // Each form of its address ending in a part, like a tab (/district/:id/financials/:tab) or a
    // shared conversation (/ask/:chat)
    const withParts = page.urlPatterns
      .map(pattern => pattern.replace(/\?/g, ''))
      .filter(pattern => /\/:(?!id$)[A-Za-z]+$/.test(pattern))
      .map(source => ({ source, destination }));
    return page.prerender === false ? [...withParts, { source: base, destination }] : withParts;
  });

// -------------------- HTML --------------------

const escaped = (text: string): string =>
  text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

/**
 * schema.org data for search results: the home page names the site (shown as the site's name in
 * Google's results), and every other page gives its breadcrumb trail
 */
export const structuredData = (page: StaticPage): object | null => {
  if (!page.index) return null;
  if (page.path === PAGE_REGISTRY.general.home.urlPatterns[0]) {
    return { '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, alternateName: 'NHFacts.com', url: `${SITE_URL}/` };
  }
  if (page.breadcrumbs.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: page.breadcrumbs.map((link, i) => ({ '@type': 'ListItem', position: i + 1, name: link.text, item: `${SITE_URL}${link.href}` })),
  };
};

// JSON in a <script>: "<" escaped so no name can end the script early
const scriptJson = (data: object): string => JSON.stringify(data).replace(/</g, '\\u003c');

const headTags = (page: StaticPage): string[] => {
  if (!page.index) return ['<meta name="robots" content="noindex" />'];
  const url = `${SITE_URL}${page.path}`;
  const data = structuredData(page);
  return [
    `<meta name="description" content="${escaped(page.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escaped(page.heading)}" />`,
    `<meta property="og:description" content="${escaped(page.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    '<meta property="og:locale" content="en_US" />',
    // With a picture, X shows it full width; the size lets Facebook show it the first time a link is shared
    ...(page.image
      ? [
          `<meta property="og:image" content="${SITE_URL}${page.image.url}" />`,
          `<meta property="og:image:width" content="${SHARE_IMAGE_SIZE.width}" />`,
          `<meta property="og:image:height" content="${SHARE_IMAGE_SIZE.height}" />`,
          `<meta property="og:image:alt" content="${escaped(page.image.alt)}" />`,
          '<meta name="twitter:card" content="summary_large_image" />',
        ]
      : ['<meta name="twitter:card" content="summary" />']),
    ...(data ? [`<script type="application/ld+json">${scriptJson(data)}</script>`] : []),
  ];
};

// For visitors and crawlers without JavaScript. Browsers that run it never draw it (the head marks
// the page as running scripts before the body is drawn), so it doesn't flash before the app starts
const BODY_STYLE = "max-width:960px;margin:0 auto;padding:16px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#333;line-height:1.5";
const HIDE_WITH_SCRIPTS = [
  "<script>document.documentElement.classList.add('scripts-run')</script>",
  '<style>.scripts-run .static-page{display:none}</style>',
];

/** A tile as a sentence: "Cost per Student: $24,412 (24/25). Up 52% since 2014-15. Statewide $22,699." */
export const tileText = (tile: TileModel): string => {
  const details = typeof tile.detail === 'string' ? [tile.detail] : tile.detail ?? [];
  return [`${tile.label}: ${tile.value} (${tile.period})`, tile.delta?.spoken, ...details]
    .filter(Boolean)
    .map(part => part!.replace(/\.$/, ''))
    .join('. ') + '.';
};

// Each group under its title, or under one heading for them all; an overview with one untitled group
// (a school's) gets a plain heading
const figuresHtml = ({ figures, figuresHeading }: StaticPage): string => {
  if (!figures.length) return '';
  const level = figuresHeading ? 'h3' : 'h2';
  const groups = figures.map(group =>
    `<${level}>${escaped(group.title ?? 'Key Figures')}</${level}><ul>${group.tiles.map(tile => `<li>${escaped(tileText(tile))}</li>`).join('')}</ul>`
  ).join('');
  return figuresHeading ? `<h2>${escaped(figuresHeading)}</h2>${groups}` : groups;
};

const factsHtml = ({ facts }: StaticPage): string =>
  (facts ?? []).map(fact => `<h2>${escaped(fact.heading)}</h2><ul>${fact.lines.map(line => `<li>${escaped(line)}</li>`).join('')}</ul>`).join('');

// Each table under its title, by school year ("2024-25"), with a dash where a place has no figure
const tablesHtml = ({ tables }: StaticPage): string =>
  (tables ?? []).map(table => {
    const head = ['School Year', ...table.columns].map(column => `<th>${escaped(column)}</th>`).join('');
    const rows = table.rows.map(row =>
      `<tr><td>${formatSchoolYear(row.year)}</td>${row.values.map(value => `<td>${escaped(value ?? '–')}</td>`).join('')}</tr>`
    ).join('');
    return `<h2>${escaped(table.title)}</h2><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>${table.note ? `<p>${escaped(table.note)}</p>` : ''}`;
  }).join('');

const bodyHtml = (page: StaticPage): string => {
  if (!page.index && !page.sections.length) return '';
  const sections = page.sections.map(section =>
    `<h2>${escaped(section.heading)}</h2><ul>${section.links.map(link => `<li><a href="${escaped(link.href)}">${escaped(link.text)}</a></li>`).join('')}</ul>`
  ).join('');
  return `<div class="static-page" style="${BODY_STYLE}"><p><a href="/">${SITE_NAME}</a></p><h1>${escaped(page.heading)}</h1><p>${escaped(page.description)}</p>${figuresHtml(page)}${factsHtml(page)}${tablesHtml(page)}${sections ? `<nav>${sections}</nav>` : ''}</div>`;
};

/**
 * sitemap.xml: every page search engines should index, with the date its content last changed
 * (YYYY-MM-DD, from scripts/prerender.ts) where known
 */
export const sitemap = (pages: StaticPage[], lastChanged: Map<string, string> = new Map()): string => [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...pages.filter(page => page.index).map(page => {
    const date = lastChanged.get(page.path);
    return `  <url><loc>${escaped(`${SITE_URL}${page.path}`)}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`;
  }),
  '</urlset>',
  '',
].join('\n');

/** The built index.html with a page's title, head tags and content */
export const renderPage = (template: string, page: StaticPage): string => {
  if (!/<title>[^<]*<\/title>/.test(template) || !template.includes('<div id="root"></div>')) {
    throw new Error('index.html needs a <title> and an empty <div id="root"></div>');
  }
  return template
    .replace(/<title>[^<]*<\/title>/, () => [`<title>${escaped(page.title)}</title>`, ...headTags(page), ...HIDE_WITH_SCRIPTS].join('\n    '))
    .replace('<div id="root"></div>', () => `<div id="root">${bodyHtml(page)}</div>`);
};
