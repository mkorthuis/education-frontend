import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import type { FigureTableModel, TileGroupModel, TileModel } from '@/features/entity/overview/tileModels';
import type { SafetyCardModel } from '@/features/entity/safetyCards';
import {
  districtFigureScope, notFoundPage, pageTitle, paramRewrites, renderPage, schoolFigureScope, SiteIndex, sitemap, staticPages, structuredData, tileText,
} from '../staticPages';

const grades = (...names: string[]) => names.map(name => ({ name }));

const INDEX: SiteIndex = {
  districts: [
    { id: 8, name: 'Concord', sau_id: 8, towns: [1], grades: grades('Kindergarten', 'Grade 12') },
    { id: 2, name: "Hale's Location", sau_id: 97, towns: [2, 3], grades: [] },
  ],
  schools: [
    { id: 80, name: 'Concord High School', district_id: 8, town_id: 1, grades: grades('Grade 9', 'Grade 12') },
    { id: 81, name: 'Abbot-Downing School', district_id: 8, town_id: 1, grades: grades('Kindergarten', 'Grade 5') },
    // Private: its district isn't a public one
    { id: 99, name: "St. Paul's School", district_id: 500, town_id: 1, grades: grades('Grade 9', 'Grade 12'), kind: 'private' },
    // A charter school: its own board isn't a public district either, but it's a public school
    { id: 90, name: 'Concord Charter Academy', district_id: 750, town_id: 1, grades: grades('Grade 6', 'Grade 12'), kind: 'charter' },
  ],
  towns: [
    { id: 1, name: 'Concord' },
    { id: 2, name: "Hale's Location" },
    { id: 3, name: 'Bartlett' },
  ],
};

const TEMPLATE = '<!doctype html><html><head><title>New Hampshire Education Facts</title><script src="/assets/index.js"></script></head><body><div id="root"></div></body></html>';

describe('static pages', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
  });

  const pages = () => staticPages(INDEX);
  const page = (path: string) => pages().find(p => p.path === path);

  it('writes every general and statewide page, and the pages each district and public school has', () => {
    const paths = pages().map(p => p.path);
    expect(paths).toEqual(expect.arrayContaining(['/', '/about', '/districts', '/schools', '/ask', '/state', '/state/academic', '/state/efa']));
    expect(paths).toEqual(expect.arrayContaining(['/district/8', '/district/8/academic', '/district/8/outcomes', '/district/8/financials', '/district/8/contact']));
    expect(paths).toEqual(expect.arrayContaining(['/school/80', '/school/80/outcomes', '/school/81', '/school/81/academic']));
    // A district without schools has no academics; an elementary school has no graduation page
    expect(paths).toContain('/district/2');
    expect(paths).not.toContain('/district/2/academic');
    expect(paths).not.toContain('/school/81/outcomes');
    // A private school has its overview alone; a charter school has a public school's pages
    expect(paths.filter(path => path.startsWith('/school/99'))).toEqual(['/school/99']);
    expect(paths).toEqual(expect.arrayContaining(['/school/90', '/school/90/academic', '/school/90/outcomes']));
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('names the district or school in titles, headings and descriptions', () => {
    expect(page('/district/8')?.title).toBe('Concord School District | NH Education Facts');
    expect(page('/district/8/financials')?.title).toBe('Financials – Concord School District | NH Education Facts');
    expect(page('/district/8/financials')?.description).toBe(
      'Cost per pupil, spending and revenue, and assets and liabilities for Concord School District, from New Hampshire Department of Education data.'
    );
    expect(page('/district/8')?.description).toMatch(/^Test results, graduation, spending, safety, staff, enrollment and Education Freedom Accounts for Concord School District, from/);
    expect(page('/school/81/academic')?.heading).toBe('Abbot-Downing School, Concord: Academic Performance');
    expect(page('/school/81')?.description).toBe(
      'Test results, safety and enrollment for Abbot-Downing School, Concord (Concord School District), from New Hampshire Department of Education data.'
    );
    expect(page('/district/2')?.description).toBe(
      "Hale's Location School District (Hale's Location and Bartlett) doesn't run its own schools. See its spending, enrollment and Education Freedom Accounts, from New Hampshire Department of Education data."
    );
  });

  it('keeps the titles the app gives general and statewide pages', () => {
    expect(page('/')?.title).toBe('NH Education Facts');
    expect(page('/about')?.title).toBe('About Us | NH Education Facts');
    expect(page('/state')?.title).toBe('Explore Statewide Data | NH Education Facts');
    expect(page('/state/financials')?.title).toBe('Financials – New Hampshire | NH Education Facts');
    expect(pageTitle(PAGE_REGISTRY.school.safety, 'Concord High School, Concord')).toBe('Safety – Concord High School, Concord | NH Education Facts');
  });

  it('links each page to its sections and neighbors, and lists every district and school', () => {
    const district = page('/district/8/staff')!;
    expect(district.sections[0].links.map(link => link.href)).toContain('/district/8/financials');
    expect(district.sections[1]).toEqual({ heading: 'Schools', links: [
      { href: '/school/81', text: 'Abbot-Downing School, Concord' },
      { href: '/school/80', text: 'Concord High School, Concord' },
    ] });
    expect(page('/school/80')?.sections[1].links).toEqual([{ href: '/district/8', text: 'Concord School District' }]);
    expect(page('/districts')?.sections[0].links.map(link => link.href)).toEqual(['/district/8', '/district/2']);
    expect(page('/schools')?.sections[0].links).toHaveLength(3);
  });

  it('leaves out the pages a new school has no data for', () => {
    const newSchool = {
      id: 91, name: 'New Charter School', district_id: 751, town_id: 1, grades: grades('Grade 9', 'Grade 12'), kind: 'charter',
      open_date: '2026-09-01', not_yet_reported: ['enrollment', 'test_scores', 'graduation', 'safety'],
    };
    const paths = staticPages({ ...INDEX, schools: [...INDEX.schools, newSchool] }).map(p => p.path).filter(path => path.startsWith('/school/91'));
    expect(paths).toEqual(['/school/91', '/school/91/contact']);
  });

  it('writes a charter school as a school of no district, listed after the district schools in its town', () => {
    expect(page('/school/90')?.description).toBe(
      'Test results, graduation, safety and enrollment for Concord Charter Academy, Concord (public charter school), from New Hampshire Department of Education data.'
    );
    expect(page('/school/90')?.breadcrumbs.map(link => link.href)).toEqual(['/', '/schools', '/school/90']);
    expect(page('/school/90')?.sections.map(section => section.heading)).toEqual(['Concord Charter Academy, Concord', 'On this site']);
    expect(page('/district/8')?.sections[2]).toEqual({
      heading: 'Public Charter Schools in Concord', links: [{ href: '/school/90', text: 'Concord Charter Academy, Concord' }],
    });
    expect(page('/district/2')?.sections.map(section => section.heading)).not.toContain('Public Charter Schools in Concord');
  });

  it('writes a private school as one page, saying what its figures cover, apart from the public schools', () => {
    const tile = (key: string): TileModel => ({ key, page: 'overview', label: key, value: '1', period: '25/26' });
    const groups: TileGroupModel[] = [
      { title: 'Students', tiles: [tile('students'), tile('efa-students')] },
      { title: 'Tuition', half: true, tiles: [tile('tuition')] },
      { title: 'Safety', half: true, tiles: [tile('restraints'), tile('seclusions')] },
    ];
    const withFigures = staticPages(INDEX, { schools: new Map([[99, groups]]) }).find(p => p.path === '/school/99')!;
    expect(withFigures).toEqual(expect.objectContaining({
      title: "St. Paul's School, Concord | NH Education Facts",
      heading: "St. Paul's School, Concord",
      description: "Enrollment, tuition, Education Freedom Accounts and safety for St. Paul's School, Concord, a private school, from state reports and other public records.",
      breadcrumbs: [{ href: '/', text: 'NH Education Facts' }, { href: '/school/99', text: "St. Paul's School, Concord" }],
      figures: groups,
      index: true,
    }));
    expect(page('/school/99')?.description).toBe("St. Paul's School, Concord is a private school. Its address, phone and website, from the state's list of schools.");
    // The schools page lists it apart from the public schools; the districts serving its town after their charter schools
    expect(page('/schools')?.sections.map(section => section.heading)).toEqual(['Public Schools', 'Private Schools', 'On this site']);
    expect(page('/schools')?.sections[1].links).toEqual([{ href: '/school/99', text: "St. Paul's School, Concord" }]);
    expect(page('/district/8')?.sections.map(section => section.heading)).toEqual([
      'Concord School District', 'Schools', 'Public Charter Schools in Concord', 'Private Schools in Concord', 'On this site',
    ]);
    expect(page('/district/8')?.sections[3].links).toEqual([{ href: '/school/99', text: "St. Paul's School, Concord" }]);
    expect(page('/district/2')?.sections.map(section => section.heading)).not.toContain('Private Schools in Concord');
  });

  it('lists a private special-education school apart from the other private schools on its district\'s page', () => {
    const special = { id: 98, name: 'Spaulding Academy', district_id: 501, town_id: 1, grades: grades('Grade 4', 'Grade 12'), kind: 'private', school_type: { code: 'IO' } };
    const district = staticPages({ ...INDEX, schools: [...INDEX.schools, special] }).find(p => p.path === '/district/8')!;
    expect(district.sections.slice(3, 5)).toEqual([
      { heading: 'Private Schools in Concord', links: [{ href: '/school/99', text: "St. Paul's School, Concord" }] },
      { heading: 'Private Special-Education Schools in Concord', links: [{ href: '/school/98', text: 'Spaulding Academy, Concord' }] },
    ]);
  });

  it('keeps signed-in pages out of search results', () => {
    expect(page('/admin')?.index).toBe(false);
    expect(renderPage(TEMPLATE, page('/admin')!)).toContain('<meta name="robots" content="noindex" />');
  });
});

describe('rendering a page', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
  });

  it('adds the title, description, canonical address, share tags and content, escaped', () => {
    const html = renderPage(TEMPLATE, staticPages(INDEX).find(p => p.path === '/district/2')!);
    expect(html).toContain("<title>Hale&#39;s Location School District | NH Education Facts</title>");
    expect(html).toContain('<link rel="canonical" href="https://www.nhfacts.com/district/2" />');
    expect(html).toContain('<meta property="og:title" content="Hale&#39;s Location School District" />');
    expect(html).toContain('<meta name="description" content="Hale&#39;s Location School District (Hale&#39;s Location and Bartlett) doesn&#39;t run');
    expect(html).toContain('<h1>Hale&#39;s Location School District</h1>');
    expect(html).toContain('<li><a href="/district/2/financials">Financials</a></li>');
    expect(html).toContain('<script src="/assets/index.js"></script>');
    expect(html).not.toContain('New Hampshire Education Facts</title>');
  });

  it('adds the share image with its size and description, and a large card, when the page has one', () => {
    const page = staticPages(INDEX).find(p => p.path === '/district/8')!;
    const withImage = renderPage(TEMPLATE, { ...page, image: { url: '/share/district/8-0123456789.jpg', alt: "Concord School District, New Hampshire. Students 3,901 (2025–26)." } });
    expect(withImage).toContain('<meta property="og:image" content="https://www.nhfacts.com/share/district/8-0123456789.jpg" />');
    expect(withImage).toContain('<meta property="og:image:width" content="1200" />');
    expect(withImage).toContain('<meta property="og:image:height" content="630" />');
    expect(withImage).toContain('<meta property="og:image:alt" content="Concord School District, New Hampshire. Students 3,901 (2025–26)." />');
    expect(withImage).toContain('<meta name="twitter:card" content="summary_large_image" />');
    const without = renderPage(TEMPLATE, page);
    expect(without).not.toContain('og:image');
    expect(without).toContain('<meta name="twitter:card" content="summary" />');
  });

  it('hides the content from browsers that run scripts, before the body is drawn', () => {
    const html = renderPage(TEMPLATE, staticPages(INDEX).find(p => p.path === '/district/8')!);
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain("<script>document.documentElement.classList.add('scripts-run')</script>");
    expect(head).toContain('<style>.scripts-run .static-page{display:none}</style>');
    expect(html).toMatch(/<div id="root"><div class="static-page" style="/);
  });

  it('gives the 404 page links home and keeps it out of search results', () => {
    const html = renderPage(TEMPLATE, notFoundPage());
    expect(html).toContain('<title>Page not found | NH Education Facts</title>');
    expect(html).toContain('<meta name="robots" content="noindex" />');
    expect(html).toContain('<a href="/districts">All Districts</a>');
  });

  it('refuses a template it can’t fill', () => {
    expect(() => renderPage('<html><body><div id="app"></div></body></html>', notFoundPage())).toThrow(/root/);
  });
});

describe('key figures', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
  });

  const tile = (key: string, page: string, extra: Partial<TileModel> = {}): TileModel =>
    ({ key, page, label: key, value: '1', period: '24/25', linkLabel: key, ...extra });
  const groups: TileGroupModel[] = [
    { title: 'Students and Spending', tiles: [tile('Students', 'enrollment'), tile('Cost per Student', 'financials')] },
    { title: 'Results', tiles: [tile('Proficient in Math', 'academic'), tile('Four-Year Graduation Rate', 'outcomes')] },
  ];
  const pages = () => staticPages(INDEX, { districts: new Map([[8, groups]]) });
  const page = (path: string) => pages().find(p => p.path === path)!;

  it('shows all of a district’s tiles on its overview, and each topic page its own', () => {
    expect(page('/district/8').figures).toEqual(groups);
    expect(page('/district/8/financials').figures).toEqual([{ title: 'Students and Spending', tiles: [groups[0].tiles[1]] }]);
    expect(page('/district/8/academic').figures).toEqual([{ title: 'Results', tiles: [groups[1].tiles[0]] }]);
    expect(page('/district/8/contact').figures).toEqual([]);
    expect(page('/district/2').figures).toEqual([]);
  });

  it('writes each tile as a sentence, under its group', () => {
    expect(tileText(tile('Cost per Student', 'financials', {
      value: '$24,351',
      delta: { direction: 'up', tone: 'bad', amount: '78%', since: '14/15', spoken: 'Up 78% since 2014-15' },
      detail: ['Statewide $22,699', 'Up 31% after inflation'],
    }))).toBe('Cost per Student: $24,351 (24/25). Up 78% since 2014-15. Statewide $22,699. Up 31% after inflation.');
    expect(tileText(tile('Students', 'enrollment', { value: '3,701', detail: 'Public school students living in Concord' })))
      .toBe('Students: 3,701 (24/25). Public school students living in Concord.');
    const html = renderPage(TEMPLATE, page('/district/8/financials'));
    expect(html).toContain('<h2>Students and Spending</h2><ul><li>Cost per Student: 1 (24/25).</li></ul>');
  });

  it('loads test results only for districts that run schools, and graduation only where there’s a graduation page', () => {
    expect(districtFigureScope(INDEX)).toEqual([
      { id: 8, hasSchools: true, hasGraduation: true },
      { id: 2, hasSchools: false, hasGraduation: false },
    ]);
  });

  it('shows a school’s tiles under a plain heading, its overview all of them and each topic page its own', () => {
    const schoolGroups: TileGroupModel[] = [{ tiles: [tile('Students', 'enrollment'), tile('Proficient in Math', 'academic')] }];
    const schoolPages = staticPages(INDEX, { schools: new Map([[81, schoolGroups]]) });
    const at = (path: string) => schoolPages.find(p => p.path === path)!;
    expect(at('/school/81').figures).toEqual(schoolGroups);
    expect(at('/school/81/academic').figures).toEqual([{ tiles: [schoolGroups[0].tiles[1]] }]);
    expect(renderPage(TEMPLATE, at('/school/81'))).toContain('<h2>Key Figures</h2><ul><li>Students: 1 (24/25).</li>');
  });

  it('puts the state’s tiles on the statewide pages and the home page, under one heading', () => {
    const stateGroups: TileGroupModel[] = [
      { title: 'Schools', tiles: [tile('Students', 'enrollment'), tile('School Districts', 'districts')] },
      { title: 'Financials', tiles: [tile('Cost per Student', 'financials')] },
      { title: 'Results', tiles: [] },
    ];
    const statePages = staticPages(INDEX, { state: stateGroups });
    const at = (path: string) => statePages.find(p => p.path === path)!;
    // Empty groups are left out; each statewide topic page gets its own tiles
    expect(at('/state').figures).toEqual(stateGroups.slice(0, 2));
    expect(at('/').figures).toEqual(stateGroups.slice(0, 2));
    expect(at('/state/financials').figures).toEqual([stateGroups[1]]);
    expect(at('/state/safety').figures).toEqual([]);
    expect(at('/about').figures).toEqual([]);
    expect(renderPage(TEMPLATE, at('/state/financials'))).toContain(
      '<h2>Key Statewide Figures</h2><h3>Financials</h3><ul><li>Cost per Student: 1 (24/25).</li></ul>'
    );
    expect(renderPage(TEMPLATE, at('/state/safety'))).not.toContain('Key Statewide Figures');
  });

  it('puts each topic page’s figures by year on it as a table, and none on the overview', () => {
    const table = (title: string, page: string): FigureTableModel => ({
      title, page, columns: ['Concord', 'Statewide'], rows: [{ year: 2025, values: ['$24,351', '$22,699'] }, { year: 2024, values: ['$23,100', null] }],
    });
    const tables = [table('Cost per Student by Year', 'financials'), { ...table('Proficient in Math by Year', 'academic'), note: 'Test changed in 2017-18.' }];
    const withTables = staticPages(INDEX, { districtTables: new Map([[8, tables]]) });
    const at = (path: string) => withTables.find(p => p.path === path)!;
    expect(at('/district/8/financials').tables).toEqual([tables[0]]);
    expect(at('/district/8/academic').tables).toEqual([tables[1]]);
    expect(at('/district/8').tables).toEqual([]);
    expect(renderPage(TEMPLATE, at('/district/8/financials'))).toContain(
      '<h2>Cost per Student by Year</h2><table><thead><tr><th>School Year</th><th>Concord</th><th>Statewide</th></tr></thead>'
      + '<tbody><tr><td>2024-25</td><td>$24,351</td><td>$22,699</td></tr><tr><td>2023-24</td><td>$23,100</td><td>–</td></tr></tbody></table>'
    );
    expect(renderPage(TEMPLATE, at('/district/8/academic'))).toContain('</table><p>Test changed in 2017-18.</p>');
  });

  it('writes a safety page’s cards as sentences', () => {
    const cards: SafetyCardModel[] = [
      { key: 'bullying', title: 'Bullying', headline: 'No Bullying Incidents In 24/25', note: '(None Reported)', comparison: '100% Lower Than State Average' },
      { key: 'serious', title: 'Serious Safety Events', headline: 'No Serious Safety Events Since 15/16' },
    ];
    const safetyPages = staticPages(INDEX, { schoolSafety: new Map([[81, cards]]) });
    const html = renderPage(TEMPLATE, safetyPages.find(p => p.path === '/school/81/safety')!);
    expect(html).toContain(
      '<h2>Key Safety Figures</h2><ul><li>Bullying: No Bullying Incidents In 24/25 (None Reported). 100% Lower Than State Average.</li>'
      + '<li>Serious Safety Events: No Serious Safety Events Since 15/16.</li></ul>'
    );
    expect(safetyPages.find(p => p.path === '/school/81')!.facts).toEqual([]);
  });

  it('gives a contact page its address, phone, principal, website and SAU office, without email addresses', () => {
    const sau = {
      id: 8, name: 'Concord SAU Office', address1: '38 LIBERTY ST', town: 'CONCORD', state: 'NH', zip: '03301-2934', phone: '225-0811', webpage: null,
      staff: [
        { id: 1, sau_id: 8, first_name: 'Jack', last_name: 'Dunn', title: 'Business Administrator', admin_type: 'BUS', email: 'jdunn@sau8.org' },
        { id: 2, sau_id: 8, first_name: 'Timothy', last_name: 'Herbert', title: 'Senior Education Official', admin_type: 'SUP', email: 'therbert@sau8.org' },
      ],
    };
    const school = {
      ...INDEX.schools[0], address1: '170 Warren St.', city: 'Concord', state: 'NH', zip: '03301', phone: '603-225-0800',
      principal_first_name: 'Tom', principal_last_name: 'Sica', webpage: 'https://chs.sau8.org', email: 'tsica@sau8.org',
    };
    const contactPages = staticPages({ ...INDEX, schools: [school, ...INDEX.schools.slice(1)], saus: [sau] });
    const at = (path: string) => contactPages.find(p => p.path === path)!;
    expect(at('/school/80/contact').facts).toEqual([
      { heading: 'Contact Information', lines: ['170 Warren St.', 'Concord, NH 03301', '603-225-0800'] },
      { heading: 'Principal', lines: ['Tom Sica'] },
      { heading: 'School Website', lines: ['https://chs.sau8.org'] },
      { heading: 'Administration', lines: ['Concord SAU Office (SAU #8)', '38 LIBERTY ST, CONCORD, NH, 03301-2934', '603-225-0811'] },
      // The superintendent first
      { heading: 'Key Staff', lines: ['Timothy Herbert - Senior Education Official', 'Jack Dunn - Business Administrator'] },
    ]);
    expect(at('/district/8/contact').facts).toEqual([
      { heading: 'Concord SAU Office (SAU #8)', lines: ['38 LIBERTY ST, CONCORD, NH, 03301-2934', '603-225-0811'] },
      { heading: 'Key Staff', lines: ['Timothy Herbert - Senior Education Official', 'Jack Dunn - Business Administrator'] },
      { heading: 'Schools', lines: ['Abbot-Downing School (K, 5)', 'Concord High School (9, 12)'] },
    ]);
    // A charter school has no SAU; a district whose SAU isn't listed gets none
    expect(at('/school/90/contact').facts?.map(fact => fact.heading)).not.toContain('Administration');
    expect(at('/district/2/contact').facts).toEqual([]);
    expect(renderPage(TEMPLATE, at('/school/80/contact'))).not.toContain('@sau8.org');
  });

  it('compares a school with its district only where the district’s figures aren’t just the school’s', () => {
    expect(schoolFigureScope(INDEX)).toEqual([
      // Concord High is the district's one high school: its test scores are compared, its graduation isn't
      { id: 80, districtId: 8, hasGraduation: true, compareDistrict: true, compareDistrictGraduation: false },
      { id: 81, districtId: 8, hasGraduation: false, compareDistrict: true, compareDistrictGraduation: true },
      // A charter school has no district to compare with
      { id: 90, districtId: null, hasGraduation: true, compareDistrict: false, compareDistrictGraduation: false },
    ]);
  });
});

describe('structured data', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
  });

  const page = (path: string) => staticPages(INDEX).find(p => p.path === path)!;

  it('names the site on the home page', () => {
    expect(structuredData(page('/'))).toEqual({
      '@context': 'https://schema.org', '@type': 'WebSite', name: 'NH Education Facts', alternateName: 'NHFacts.com', url: 'https://www.nhfacts.com/',
    });
  });

  it('gives each page its breadcrumb trail', () => {
    const trail = (path: string) => (structuredData(page(path)) as { itemListElement: { name: string; item: string; position: number }[] })
      .itemListElement.map(item => `${item.position} ${item.name} ${item.item.replace('https://www.nhfacts.com', '')}`);
    expect(trail('/district/8/financials')).toEqual([
      '1 NH Education Facts /', '2 All Districts /districts', '3 Concord School District /district/8', '4 Financials /district/8/financials',
    ]);
    expect(trail('/school/80')).toEqual(['1 NH Education Facts /', '2 Concord School District /district/8', '3 Concord High School, Concord /school/80']);
    expect(trail('/state/efa')).toEqual(['1 NH Education Facts /', '2 Statewide Data /state', '3 Education Freedom Accounts /state/efa']);
    expect(trail('/about')).toEqual(['1 NH Education Facts /', '2 About Us /about']);
    expect(structuredData(page('/admin'))).toBeNull();
  });

  it('is written into the page so a name can’t end the script early', () => {
    const html = renderPage(TEMPLATE, { ...page('/district/2'), breadcrumbs: [{ href: '/', text: 'Home' }, { href: '/x', text: '</script><b>' }] });
    expect(html).toContain('<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList"');
    expect(html).toContain('"name":"\\u003c/script>\\u003cb>"');
    expect(html).not.toContain('</script><b>');
  });
});

describe('the sitemap', () => {
  it('lists every page search engines should index, and not the others', () => {
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
    const pages = staticPages(INDEX);
    const xml = sitemap(pages);
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
    expect(xml).toContain('  <url><loc>https://www.nhfacts.com/</loc></url>');
    expect(xml).toContain('  <url><loc>https://www.nhfacts.com/district/2/financials</loc></url>');
    expect(xml).toContain('  <url><loc>https://www.nhfacts.com/school/99</loc></url>');
    expect(xml).not.toContain('/admin');
    expect(xml.match(/<url>/g)).toHaveLength(pages.filter(page => page.index).length);
  });

  it('gives each page the date its content last changed, where known', () => {
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
    const xml = sitemap(staticPages(INDEX), new Map([['/district/8', '2026-12-05']]));
    expect(xml).toContain('  <url><loc>https://www.nhfacts.com/district/8</loc><lastmod>2026-12-05</lastmod></url>');
    expect(xml).toContain('  <url><loc>https://www.nhfacts.com/district/8/financials</loc></url>');
  });
});

describe('rewrites', () => {
  it('serves an address with an optional part the page written for the address without it', () => {
    const rewrites = paramRewrites();
    expect(rewrites).toEqual(expect.arrayContaining([
      { source: '/state/academic/:subjectName', destination: '/state/academic/index.html' },
      { source: '/district/:id/academic/:subjectName', destination: '/district/:id/academic/index.html' },
      { source: '/district/:id/financials/:tab', destination: '/district/:id/financials/index.html' },
      { source: '/school/:id/safety/:category', destination: '/school/:id/safety/index.html' },
    ]));
    // Plain pages are files, not rewrites
    expect(rewrites.some(rewrite => rewrite.source === '/district/:id' || rewrite.source === '/')).toBe(false);
  });

  it("serves a shared conversation's link the Ask page", () => {
    expect(paramRewrites()).toEqual(expect.arrayContaining([{ source: '/ask/:chat', destination: '/ask/index.html' }]));
  });

  it("serves a place's Ask page its overview's page, writing none of its own", () => {
    expect(paramRewrites()).toEqual(expect.arrayContaining([
      { source: '/district/:id/ask', destination: '/district/:id/index.html' },
      { source: '/school/:id/ask', destination: '/school/:id/index.html' },
      // A shared conversation there, too
      { source: '/district/:id/ask/:chat', destination: '/district/:id/index.html' },
      { source: '/school/:id/ask/:chat', destination: '/school/:id/index.html' },
    ]));
    // Nothing points at an Ask page that isn't written
    expect(paramRewrites().some(rewrite => /\/(district|school)\/:id\/ask\/index\.html$/.test(rewrite.destination))).toBe(false);
    vi.stubEnv('VITE_GRADUATION_GRADE', 'Grade 12');
    const pages = staticPages(INDEX);
    expect(pages.some(page => page.path.endsWith('/ask') && page.path !== '/ask')).toBe(false);
    expect(pages.flatMap(page => page.sections.flatMap(section => section.links)).some(link => /\/(district|school)\/\d+\/ask/.test(link.href))).toBe(false);
  });
});
