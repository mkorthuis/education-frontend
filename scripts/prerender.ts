/**
 * After `vite build`: writes dist/<address>/index.html for every page on the site, the 404 page,
 * dist/sitemap.xml, and dist/serve.json with the rewrites that serve them (see src/seo/staticPages.ts),
 * and the pictures shared links show, in dist/share/ (see src/seo/shareImage.ts).
 *
 * Run with `vite-node --mode production scripts/prerender.ts`, so it reads the production API: the
 * district, school, town and SAU lists, and the key figures of each district, each public school and
 * the state (about 2,600 requests, a few at a time), of every private school (six requests, one a
 * source), and the safety pages' counts for every district and school (about twenty requests, each
 * kind for all of them). If the lists, the state's or the private schools' figures can't be read, or
 * more than a tenth of the districts' or public schools' figures can't, the build fails and Heroku
 * keeps the release that's running. A district or school whose figures can't be read gets its pages
 * without them; without the SAU list or the safety counts, the contact and safety pages go without.
 *
 * Each page's date in the sitemap is when its content last changed: dist/page-dates.json keeps a
 * fingerprint and date for each page, and the next build carries the date over from the live site's
 * copy for a page whose fingerprint is the same.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DistrictFigureRows, districtFigureTables, districtKeyFigures, districtTileGroups } from '@/features/district/utils/keyFigures';
import { studentCountNote } from '@/features/district/utils/studentCount';
import { SchoolFigureRows, schoolFigureTables, schoolKeyFigures, schoolTileGroups } from '@/features/school/utils/keyFigures';
import { privateSchoolDataBySchool, privateSchoolTileGroups } from '@/features/school/utils/privateKeyFigures';
import { StateFigureRows, stateKeyFigures, stateTileGroups } from '@/features/state/utils/keyFigures';
import { normalizeAssessmentRows, StoredAssessmentRow } from '@/features/state/utils/stateMetrics';
import { DisciplineCountType, SafetyCardModel, SafetyCardRows, safetyCards, SeriousSafetyRows } from '@/features/entity/safetyCards';
import type { FigureTableModel, TileGroupModel } from '@/features/entity/overview/tileModels';
import type {
  PrivateSchoolEfa, PrivateSchoolEnrollment, PrivateSchoolForm990, PrivateSchoolReport, PrivateSchoolSurvey, PrivateSchoolTuition,
} from '@/services/api/endpoints/privateSchools';
import type { Sau } from '@/store/slices/locationSlice';
import { FISCAL_YEAR } from '@/utils/environment';
import {
  districtFigureScope, notFoundPage, paramRewrites, renderPage, schoolFigureScope, SITE_URL, SiteIndex, sitemap, StaticPage, staticPages,
} from '@/seo/staticPages';
import { shareImageAlt, shareImageKey, shareImages } from '@/seo/shareImage';
import { renderShareImages, sharePhotos } from './shareImages';

const DIST = path.resolve(process.cwd(), 'dist');
const API = `${import.meta.env.VITE_API_BASE_URL}/api/v1`;
// Requests at once, so the build doesn't crowd out the site's visitors
const AT_ONCE = 6;

const getJson = async <T>(url: string, { emptyIfMissing = false } = {}): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      // The API answers 404 for a place with no rows of a kind ("No education freedom account entries found")
      if (emptyIfMissing && response.status === 404) return [] as T;
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 2000));
    }
  }
};

const fetchList = async <T>(url: string): Promise<T[]> => {
  const list = await getJson<T[]>(url);
  if (!Array.isArray(list) || !list.length) throw new Error(`${url}: no items`);
  return list;
};

/** Runs the tasks AT_ONCE at a time */
const inTurn = async <T>(tasks: (() => Promise<T>)[]): Promise<T[]> => {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  }));
  return results;
};

/** The statewide overview's tiles, by the same requests and calculation as the app's overview */
const stateFigures = async (): Promise<TileGroupModel[]> => {
  const [enrollmentByType, perPupil, rollups, staff, salary, assessments, cohorts, plans, efaEntries, efaEntryTypes, schoolCounts] = await Promise.all([
    getJson<StateFigureRows['enrollmentByType']>(`${API}/enrollment/type/state`),
    getJson<StateFigureRows['perPupil']>(`${API}/finance/per-pupil/state`),
    getJson<StateFigureRows['rollups']>(`${API}/finance/state-expenditure-rollup`),
    getJson<StateFigureRows['staff']>(`${API}/staff/state/staff`),
    getJson<StateFigureRows['salary']>(`${API}/staff/state/teacher-average-salary`),
    // Every student group, as the overview requests them
    getJson<StoredAssessmentRow[]>(`${API}/assessment/state`),
    getJson<StateFigureRows['cohorts']>(`${API}/outcome/outcome/graduation-cohort/state`),
    getJson<StateFigureRows['plans']>(`${API}/outcome/outcome/post-graduation/state`),
    getJson<StateFigureRows['efaEntries']>(`${API}/education-freedom-account/state-entry`),
    getJson<StateFigureRows['efaEntryTypes']>(`${API}/education-freedom-account/entry-type`),
    getJson<StateFigureRows['schoolCounts']>(`${API}/enrollment/school-counts/state`),
  ]);
  return stateTileGroups(stateKeyFigures({
    enrollmentByType, perPupil, rollups, staff, salary, assessments: normalizeAssessmentRows(assessments),
    cohorts, plans, efaEntries, efaEntryTypes, schoolCounts,
  }));
};

/** Fails the build when more than a tenth of the places' figures couldn't be read */
const checkFailures = (failed: number, of: number, places: string) => {
  if (failed > of / 10) throw new Error(`Key figures failed for ${failed} of ${of} ${places}`);
};

/**
 * Each district's overview tiles, by the same requests and calculation as the app's overview, with
 * the rows the schools' tiles compare with
 */
const districtFigures = async (index: SiteIndex) => {
  const allStudents = 'assessment_subgroup_id=1';
  const [perPupil, salary, assessments, cohorts, plans, efaEntryTypes] = await Promise.all([
    getJson<DistrictFigureRows['state']['perPupil']>(`${API}/finance/per-pupil/state`),
    getJson<DistrictFigureRows['state']['salary']>(`${API}/staff/state/teacher-average-salary`),
    getJson<DistrictFigureRows['state']['assessments']>(`${API}/assessment/state?${allStudents}`),
    getJson<DistrictFigureRows['state']['cohorts']>(`${API}/outcome/outcome/graduation-cohort/state`),
    getJson<DistrictFigureRows['state']['plans']>(`${API}/outcome/outcome/post-graduation/state`),
    getJson<DistrictFigureRows['efaEntryTypes']>(`${API}/education-freedom-account/entry-type`),
  ]);
  const state = { perPupil, salary, assessments, cohorts, plans };
  const townName = new Map(index.towns.map(town => [town.id, town.name]));
  const districtById = new Map(index.districts.map(district => [district.id, district]));
  const none = Promise.resolve([]);
  const missing = { emptyIfMissing: true };

  const figures = new Map<number, TileGroupModel[]>();
  const tables = new Map<number, FigureTableModel[]>();
  const rows = new Map<number, DistrictFigureRows>();
  const failed: number[] = [];
  await inTurn(districtFigureScope(index).map(({ id, hasSchools, hasGraduation }) => async () => {
    const district = `district_id=${id}`;
    try {
      const [townEnrollment, perPupil, salary, efaEntries, assessments, cohorts, plans] = await Promise.all([
        getJson<DistrictFigureRows['townEnrollment']>(`${API}/enrollment/town?${district}`, missing),
        getJson<DistrictFigureRows['perPupil']>(`${API}/finance/per-pupil/district?${district}`, missing),
        hasSchools ? getJson<DistrictFigureRows['salary']>(`${API}/staff/district/teacher-average-salary?${district}`, missing) : none,
        getJson<DistrictFigureRows['efaEntries']>(`${API}/education-freedom-account/entry?${district}`, missing),
        hasSchools ? getJson<DistrictFigureRows['assessments']>(`${API}/assessment/district?${district}&${allStudents}`, missing) : none,
        hasGraduation ? getJson<DistrictFigureRows['cohorts']>(`${API}/outcome/outcome/graduation-cohort/district?${district}`, missing) : none,
        hasGraduation ? getJson<DistrictFigureRows['plans']>(`${API}/outcome/outcome/post-graduation/district?${district}`, missing) : none,
      ]);
      const districtRows = { townEnrollment, perPupil, salary, efaEntries, efaEntryTypes, assessments, cohorts, plans, state } as DistrictFigureRows;
      const towns = districtById.get(id)!.towns.map(town => ({ name: townName.get(town) ?? '' }));
      const keyFigures = districtKeyFigures(districtRows);
      figures.set(id, districtTileGroups(keyFigures, towns, studentCountNote(id)));
      tables.set(id, districtFigureTables(keyFigures, districtById.get(id)!.name, towns, studentCountNote(id)));
      rows.set(id, districtRows);
    } catch (error) {
      console.warn(`District ${id}: no key figures (${error instanceof Error ? error.message : error})`);
      failed.push(id);
    }
  }));
  checkFailures(failed.length, index.districts.length, 'districts');
  return { figures, tables, rows, state };
};

/**
 * Each school's overview tiles, by the same requests and calculation as the app's overview. A
 * charter school has no district, so its tiles compare with the state's rows alone.
 */
const schoolFigures = async (index: SiteIndex, districtRows: Map<number, DistrictFigureRows>, state: DistrictFigureRows['state']) => {
  const allStudents = 'assessment_subgroup_id=1';
  const none = Promise.resolve([]);
  const missing = { emptyIfMissing: true };
  const figures = new Map<number, TileGroupModel[]>();
  const tables = new Map<number, FigureTableModel[]>();
  const failed: number[] = [];
  const scope = schoolFigureScope(index);
  const schoolById = new Map(index.schools.map(school => [school.id, school]));
  await inTurn(scope.map(({ id, districtId, hasGraduation, compareDistrict, compareDistrictGraduation }) => async () => {
    const school = `school_id=${id}`;
    const district = districtId === null ? undefined : districtRows.get(districtId);
    try {
      if (districtId !== null && !district) throw new Error(`no figures for district ${districtId}`);
      const [enrollment, tests, cohorts, plans] = await Promise.all([
        getJson<SchoolFigureRows['enrollment']>(`${API}/enrollment/school/${id}`, missing),
        getJson<SchoolFigureRows['tests']>(`${API}/assessment/school?${school}&${allStudents}`, missing),
        hasGraduation ? getJson<SchoolFigureRows['cohorts']>(`${API}/outcome/outcome/graduation-cohort/school?${school}`, missing) : none,
        hasGraduation ? getJson<SchoolFigureRows['plans']>(`${API}/outcome/outcome/post-graduation/school?${school}`, missing) : none,
      ]);
      // The district's and the state's rows were read for the districts' pages
      const rows: SchoolFigureRows = {
        enrollment,
        tests,
        cohorts,
        plans,
        district: {
          tests: compareDistrict && district ? district.assessments : [],
          cohorts: hasGraduation && compareDistrictGraduation && district ? district.cohorts : [],
          plans: hasGraduation && compareDistrictGraduation && district ? district.plans : [],
        },
        state: { tests: state.assessments, cohorts: hasGraduation ? state.cohorts : [], plans: hasGraduation ? state.plans : [] },
      };
      const keyFigures = schoolKeyFigures(rows);
      figures.set(id, schoolTileGroups(keyFigures, { compareDistrict, compareDistrictGraduation }));
      tables.set(id, schoolFigureTables(keyFigures, { compareDistrict, compareDistrictGraduation }, schoolById.get(id)!.name));
    } catch (error) {
      console.warn(`School ${id}: no key figures (${error instanceof Error ? error.message : error})`);
      failed.push(id);
    }
  }));
  checkFailures(failed.length, scope.length, 'schools');
  return { figures, tables };
};

/**
 * The safety pages' cards for every district and school, from each kind of row for all of them at
 * once: the fiscal year's counts, and serious safety events of every year. None if they can't be read.
 */
const safetyFigures = async (index: SiteIndex) => {
  const year = parseInt(FISCAL_YEAR);
  const missing = { emptyIfMissing: true };
  const ofYear = ['bullying', 'harassment', 'restraint', 'truancy', 'discipline/count', 'enrollment'] as const;
  // The rows of each kind for the year, from /safety/<scope>/<kind>?year=
  const yearRows = async (scope: 'school' | 'district' | 'state') => {
    const [bullying, harassment, restraint, truancy, disciplineCount, enrollment] = await Promise.all(
      ofYear.map(kind => getJson<Record<string, unknown>[]>(`${API}/safety/${scope}/${kind}?year=${year}`, missing)),
    );
    return { bullying, harassment, restraint, truancy, disciplineCount, enrollment } as unknown as SafetyCardRows;
  };
  // Each place's rows, by its id (school_id or district_id)
  const byPlace = <T extends Record<string, unknown>>(rows: T[], key: string) => {
    const grouped = new Map<number, T[]>();
    for (const row of rows) {
      const id = row[key] as number;
      if (grouped.has(id)) grouped.get(id)!.push(row);
      else grouped.set(id, [row]);
    }
    return grouped;
  };
  const cardsFor = async (scope: 'school' | 'district', ids: number[], state: SafetyCardRows, countTypes: DisciplineCountType[]) => {
    const key = `${scope}_id`;
    const [rows, serious] = await Promise.all([
      yearRows(scope),
      getJson<(SeriousSafetyRows[number] & Record<string, unknown>)[]>(`${API}/safety/${scope}/safety`, missing),
    ]);
    const grouped = Object.fromEntries(Object.entries(rows).map(([kind, kindRows]) => [kind, byPlace(kindRows, key)]));
    const seriousByPlace = byPlace(serious, key);
    return new Map(ids.map(id => {
      const place = Object.fromEntries(Object.keys(rows).map(kind => [kind, grouped[kind].get(id) ?? []])) as unknown as SafetyCardRows;
      return [id, safetyCards({ ...place, serious: seriousByPlace.get(id) ?? [] }, state, countTypes, year)];
    }));
  };
  try {
    const [state, countTypes] = await Promise.all([yearRows('state'), getJson<DisciplineCountType[]>(`${API}/safety/discipline-count-type`)]);
    const schoolIds = schoolFigureScope(index).map(school => school.id);
    return {
      districts: await cardsFor('district', index.districts.map(district => district.id), state, countTypes),
      schools: await cardsFor('school', schoolIds, state, countTypes),
    };
  } catch (error) {
    console.warn(`No safety cards (${error instanceof Error ? error.message : error})`);
    return { districts: new Map<number, SafetyCardModel[]>(), schools: new Map<number, SafetyCardModel[]>() };
  }
};

// A page's content without the build's own script names, for its fingerprint
const BARE_TEMPLATE = '<title></title><div id="root"></div>';
const PAGE_DATES = 'page-dates.json';

/**
 * When each indexed page's content last changed (YYYY-MM-DD): the date in the live site's
 * page-dates.json where the page's fingerprint is the same, otherwise today
 */
const pageDates = async (pages: StaticPage[]) => {
  let previous: Record<string, { fingerprint: string; date: string }> = {};
  try {
    previous = await getJson(`${SITE_URL}/${PAGE_DATES}`, { emptyIfMissing: true });
  } catch (error) {
    console.warn(`No page dates from the live site, so every page is dated today (${error instanceof Error ? error.message : error})`);
  }
  const today = new Date().toISOString().slice(0, 10);
  return Object.fromEntries(pages.filter(page => page.index).map(page => {
    const fingerprint = createHash('sha256').update(renderPage(BARE_TEMPLATE, page)).digest('hex').slice(0, 16);
    const before = previous[page.path];
    return [page.path, { fingerprint, date: before?.fingerprint === fingerprint ? before.date : today }];
  }));
};

/** Every private school's tiles, as its page draws them: each source's rows for all private schools, read once */
const privateSchoolFigures = async (): Promise<Map<number, TileGroupModel[]>> => {
  const [reports, enrollment, survey, form990, tuition, efa] = await Promise.all([
    getJson<PrivateSchoolReport[]>(`${API}/safety/private-school/restraint-seclusion`),
    getJson<PrivateSchoolEnrollment[]>(`${API}/enrollment/private-school`),
    getJson<PrivateSchoolSurvey[]>(`${API}/enrollment/private-school/survey`),
    getJson<PrivateSchoolForm990[]>(`${API}/finance/private-school/990`),
    getJson<PrivateSchoolTuition[]>(`${API}/finance/private-school/tuition`),
    getJson<PrivateSchoolEfa[]>(`${API}/education-freedom-account/private-school`),
  ]);
  const bySchool = privateSchoolDataBySchool({ reports, enrollment, survey, form990, tuition, efa });
  return new Map([...bySchool].map(([id, data]) => [id, privateSchoolTileGroups(data)]));
};

const main = async () => {
  const [districts, schools, towns, saus] = await Promise.all([
    fetchList<SiteIndex['districts'][number]>(`${API}/location/district?is_public=true`),
    fetchList<SiteIndex['schools'][number]>(`${API}/location/school`),
    fetchList<SiteIndex['towns'][number]>(`${API}/location/town`),
    fetchList<Sau>(`${API}/location/sau`).catch(error => {
      console.warn(`No SAU list, so the contact pages go without their SAU's office (${error instanceof Error ? error.message : error})`);
      return [];
    }),
  ]);
  const index = { districts, schools, towns, saus };
  const started = Date.now();
  const districtResults = await districtFigures(index);
  const publicSchools = await schoolFigures(index, districtResults.rows, districtResults.state);
  const privateSchools = await privateSchoolFigures();
  const safety = await safetyFigures(index);
  // Private and public schools' ids don't overlap: they're the state's school ids
  const figures = {
    districts: districtResults.figures,
    schools: new Map([...publicSchools.figures, ...privateSchools]),
    state: await stateFigures(),
    districtTables: districtResults.tables,
    schoolTables: publicSchools.tables,
    districtSafety: safety.districts,
    schoolSafety: safety.schools,
  };
  console.log(`Read key figures for the state, ${figures.districts.size} districts, ${publicSchools.figures.size} public schools and ${privateSchools.size} private schools, and safety counts for ${safety.districts.size} districts and ${safety.schools.size} schools, in ${Math.round((Date.now() - started) / 1000)} s`);

  const drawing = Date.now();
  const images = shareImages(index, figures, await sharePhotos());
  const imageUrls = await renderShareImages(images, DIST);
  const alts = new Map(images.map(image => [image.key, shareImageAlt(image)]));
  console.log(`Drew ${imageUrls.size} share images in ${Math.round((Date.now() - drawing) / 1000)} s`);
  // Every page of a district or school shows its overview's image; pages without their own, the default
  const imageOf = (pagePath: string) => {
    const key = imageUrls.has(shareImageKey(pagePath)) ? shareImageKey(pagePath) : 'default';
    return { url: imageUrls.get(key)!, alt: alts.get(key)! };
  };

  const template = await readFile(path.join(DIST, 'index.html'), 'utf8');
  const pages = staticPages(index, figures).map(page => ({ ...page, image: imageOf(page.path) }));
  for (const page of pages) {
    const file = path.join(DIST, page.path, 'index.html');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, renderPage(template, page));
  }
  await writeFile(path.join(DIST, '404.html'), renderPage(template, notFoundPage()));
  const dates = await pageDates(pages);
  await writeFile(path.join(DIST, PAGE_DATES), JSON.stringify(dates));
  await writeFile(path.join(DIST, 'sitemap.xml'), sitemap(pages, new Map(Object.entries(dates).map(([page, { date }]) => [page, date]))));

  // public/serve.json holds the headers; the rewrites come from the page registry
  const serveConfig = JSON.parse(await readFile(path.join(DIST, 'serve.json'), 'utf8'));
  await writeFile(path.join(DIST, 'serve.json'), JSON.stringify({ ...serveConfig, rewrites: paramRewrites() }, null, 2));

  console.log(`Prerendered ${pages.length} pages (${districts.length} districts, ${schools.length} schools listed) and the 404 page`);
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
