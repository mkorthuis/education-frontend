import type { TileGroupModel, TileModel } from '@/features/entity/overview/tileModels';
import { districtTitle } from '@/features/district/utils/labels';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import type { PageFigures, SiteIndex, SiteSchool } from './staticPages';

/**
 * The picture a link to a page shows when it's shared (og:image): a photo across the top under the
 * page's name, then up to four of its key figures. Drawn at build time by scripts/shareImages.ts.
 * Every district, school and statewide topic has its own; the other pages share a default.
 *
 * Photos are in share-photos/, cropped to the image's size (sources.csv there says where each is
 * from): schools/<school id>.jpg, town-halls/<district id>.jpg, and generic.jpg.
 */

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export interface ShareFigure {
  value: string;
  label: string;
  /** "2025–26" */
  period: string;
  /** The state's figure for the same year, e.g. "$22,699" */
  state?: string;
}

export interface ShareImage {
  /** "district/113", "school/20345", "state/financials" or "default" */
  key: string;
  title: string;
  /** The line under the title: "New Hampshire", "Conway, New Hampshire" */
  place: string;
  /** The photo, relative to share-photos/ */
  photo: string;
  figures: ShareFigure[];
}

// One rule for each kind of page, never a choice made place by place: the preferred figures in their
// order, then the fill-ins in theirs where one is missing, up to four. A district without schools
// has its students and Education Freedom Accounts; a school has no cost per student.
const FIGURES: Record<'district' | 'school' | 'state', { preferred: string[]; fillIns: string[] }> = {
  district: {
    preferred: ['Students', 'Cost per Student', 'Proficient in Math', 'Proficient in Reading'],
    fillIns: ['Education Freedom Accounts', 'Average Teacher Salary'],
  },
  school: {
    preferred: ['Students', 'Proficient in Math', 'Proficient in Reading', 'Proficient in Science'],
    fillIns: ['Four-Year Graduation Rate', 'Planning to Attend College'],
  },
  state: { preferred: ['Students', 'Cost per Student', 'Proficient in Math', 'Proficient in Reading'], fillIns: [] },
};

/** A tile's year as the image writes it: "25/26" → "2025–26"; a single year as it is */
export const shareYear = (period: string): string => {
  const years = period.match(/^(\d\d)\/(\d\d)$/);
  return years ? `20${years[1]}–${years[2]}` : period;
};

const statewide = (tile: TileModel): string | undefined => {
  const lines = typeof tile.detail === 'string' ? [tile.detail] : tile.detail ?? [];
  return lines.map(line => line.match(/^Statewide (.+)$/)?.[1]).find(Boolean);
};

export const shareFigures = (groups: TileGroupModel[], kind: keyof typeof FIGURES): ShareFigure[] => {
  const tiles = new Map(groups.flatMap(group => group.tiles).map(tile => [tile.label, tile]));
  const { preferred, fillIns } = FIGURES[kind];
  const labels = preferred.filter(label => tiles.has(label));
  labels.push(...fillIns.filter(label => tiles.has(label)).slice(0, Math.max(0, 4 - labels.length)));
  return labels.slice(0, 4).map(label => {
    const tile = tiles.get(label)!;
    // The state's own image doesn't compare it with itself
    const state = kind === 'state' ? undefined : statewide(tile);
    return { value: tile.value, label, period: shareYear(tile.period ?? ''), ...(state ? { state } : {}) };
  });
};

// Roboto Bold runs about 0.46em a character, and the title has 1060px across
const EM_PER_CHAR = 0.46;
const TITLE_ROOM = 1060;

/**
 * The title's size and lines: one line, shrinking from 72px to fit; a title that would need less
 * than 46px wraps onto two lines instead, split at the space nearest the middle
 */
export const titleLines = (title: string): { size: number; lines: string[] } => {
  const oneLine = Math.min(72, Math.floor(TITLE_ROOM / (EM_PER_CHAR * title.length)));
  const spaces = [...title.matchAll(/ /g)].map(match => match.index!);
  if (oneLine >= 46 || !spaces.length) return { size: oneLine, lines: [title] };
  const middle = title.length / 2;
  const cut = spaces.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best));
  const lines = [title.slice(0, cut), title.slice(cut + 1)];
  return { size: Math.min(60, Math.floor(TITLE_ROOM / (EM_PER_CHAR * Math.max(...lines.map(line => line.length))))), lines };
};

/** What the image says, for screen readers (og:image:alt) */
export const shareImageAlt = (image: ShareImage): string => {
  const figures = image.figures.map(f => `${f.label} ${f.value} (${f.period}${f.state ? `; statewide ${f.state}` : ''})`);
  return [`${image.title}, ${image.place}`, ...figures].join('. ') + '.';
};

/** Which image a page shows: its district's or school's for every one of their pages, a statewide topic's own, or the default */
export const shareImageKey = (path: string): string => {
  const place = path.match(/^\/(district|school)\/(\d+)/);
  if (place) return `${place[1]}/${place[2]}`;
  const topic = path.match(/^\/state\/([a-z]+)/);
  return topic ? `state/${topic[1]}` : 'default';
};

const GENERIC_PHOTO = 'generic.jpg';

const students = (school: SiteSchool): number => school.latest_enrollment?.total ?? 0;

/**
 * Every share image, with its photo: a school's own, or the generic one. A district has its largest
 * school's photo, or the next-largest school's that has one; a district without schools has its town
 * hall. `photos` is what's in share-photos/.
 */
export const shareImages = (index: SiteIndex, figures: PageFigures, photos: Set<string>): ShareImage[] => {
  const townName = new Map(index.towns.map(town => [town.id, town.name]));
  const publicIds = new Set(index.districts.map(district => district.id));
  const schoolPhoto = (school: SiteSchool) => (photos.has(`schools/${school.id}.jpg`) ? `schools/${school.id}.jpg` : undefined);
  const images: ShareImage[] = [];

  for (const district of index.districts) {
    const largestFirst = index.schools.filter(school => school.district_id === district.id && school.kind !== 'charter').sort((a, b) => students(b) - students(a));
    const townHall = `town-halls/${district.id}.jpg`;
    images.push({
      key: `district/${district.id}`,
      title: districtTitle(district.name),
      place: 'New Hampshire',
      photo: largestFirst.map(schoolPhoto).find(Boolean) ?? (!largestFirst.length && photos.has(townHall) ? townHall : GENERIC_PHOTO),
      figures: shareFigures(figures.districts?.get(district.id) ?? [], 'district'),
    });
  }

  for (const school of index.schools.filter(school => publicIds.has(school.district_id) || school.kind === 'charter')) {
    const town = townName.get(school.town_id);
    images.push({
      key: `school/${school.id}`,
      title: school.name,
      place: town ? `${town}, New Hampshire` : 'New Hampshire',
      photo: schoolPhoto(school) ?? GENERIC_PHOTO,
      figures: shareFigures(figures.schools?.get(school.id) ?? [], 'school'),
    });
  }

  const stateFigures = shareFigures(figures.state ?? [], 'state');
  for (const page of Object.values(PAGE_REGISTRY.state).filter(page => page !== PAGE_REGISTRY.state.overview)) {
    images.push({ key: shareImageKey(page.urlPatterns[0]), title: page.displayName, place: 'New Hampshire, statewide', photo: GENERIC_PHOTO, figures: stateFigures });
  }
  images.push({ key: 'default', title: 'New Hampshire Public Schools', place: 'Facts for every district and school', photo: GENERIC_PHOTO, figures: stateFigures });
  return images;
};
