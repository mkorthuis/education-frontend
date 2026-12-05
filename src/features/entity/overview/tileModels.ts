import type { MetricTileProps } from '@/components/ds';
import {
  ASSESSMENT_MARKERS, assessmentNote, formatPercent, formatSchoolYear, latestPoint, SubjectFigures, tileChange, valueIn, YearValue,
} from '@/features/state/utils/stateMetrics';
import { shortYear, tileDelta } from '@/features/state/utils/phrases';

// Key-figure tiles as plain data. The overviews draw them as MetricTiles; the pages written at build
// time (src/seo) print the same figures as text. No React here, so the build can use it.

/** A tile, naming the page it links to (a page registry key such as "financials") rather than its address */
export type TileModel = Omit<MetricTileProps, 'to'> & { key: string; page: string };

/** A group of tiles, titled ("Students and Spending") where an overview has more than one */
export interface TileGroupModel {
  title?: string;
  tiles: TileModel[];
  /** Drawn at half width, beside the next half-width group, where four tiles fit across */
  half?: boolean;
}

// From this share of graduates with unknown plans (6% statewide in 2025), the college tile says so:
// the share planning college counts them among all graduates
const PLANS_UNKNOWN_NOTE = 10;

/** Another place's figure for the same year, for a tile's note: "Statewide 44%", "District 41%" */
export const comparison = (label: string, series: YearValue[], year: number, format: (value: number) => string) => {
  const value = valueIn(series, year);
  return value === null ? undefined : `${label} ${format(value)}`;
};

/** A tile's note, one fact a line: "District 41%", "Statewide 44%" */
export const noteLines = (...lines: (string | undefined)[]) => {
  const kept = lines.filter((line): line is string => Boolean(line));
  return kept.length ? kept : undefined;
};

/** The college tile's note when many graduates' plans are unknown: "Plans unknown for 37%" (phones: "37% unknown") */
export const plansUnknownNote = (plansUnknown: YearValue[], year: number) => {
  const share = valueIn(plansUnknown, year);
  return share !== null && share >= PLANS_UNKNOWN_NOTE
    ? { full: `Plans unknown for ${formatPercent(share)}`, short: `${formatPercent(share)} unknown` }
    : undefined;
};

/** A place's series to compare a tile with: the district's or the state's */
export interface Comparison {
  label: string;
  series: YearValue[];
}

/**
 * A tile's figure by year beside other places', for the page the tile links to. The pages written at
 * build time print it as a table; the app's pages chart the same figures.
 */
export interface FigureTableModel {
  title: string;
  /** The page it's on, a page registry key such as "financials" */
  page: string;
  /** The places, the page's own first: ["Concord", "Statewide"] */
  columns: string[];
  /** The page's own years, newest first, with each place's figure (null where a place has none) */
  rows: { year: number; values: (string | null)[] }[];
  /** A line under the table, e.g. the years the state test changed */
  note?: string;
}

/** The page's own figure by year, newest first, beside each other place's for the same year */
export const figureTable = (
  title: string,
  page: string,
  places: Comparison[],
  format: (value: number) => string,
  { label, note }: { label?: (year: number) => string | undefined; note?: string } = {},
): FigureTableModel | null => {
  const years = places[0].series.map(point => point.year).sort((a, b) => b - a);
  if (!years.length) return null;
  return {
    title,
    page,
    columns: places.map(place => place.label),
    rows: years.map(year => ({
      year,
      values: places.map((place, i) => {
        const value = valueIn(place.series, year);
        return (i === 0 ? label?.(year) : undefined) ?? (value === null ? null : format(value));
      }),
    })),
    note,
  };
};

/**
 * Shares proficient in a subject by year, the page's own first: a share the state reported only as
 * "<10%" or ">90%" says so. The note gives the years in the table's span when the test changed.
 */
export const subjectTable = (title: string, own: string, subject: SubjectFigures, comparisons: Comparison[], page: string): FigureTableModel | null => {
  const years = subject.drawn.map(point => point.year);
  const marked = ASSESSMENT_MARKERS.map(marker => marker.year).filter(year => year >= Math.min(...years) && year <= Math.max(...years));
  return figureTable(title, page, [{ label: own, series: subject.drawn }, ...comparisons], value => formatPercent(value), {
    label: year => subject.bounds.get(year),
    note: assessmentNote(formatSchoolYear, marked) || undefined,
  });
};

/**
 * A share-proficient tile, compared with other places for the same year. Where the state reports
 * only "<10%" or ">90%", the tile says so and shows no change.
 */
export const subjectTileModel = (label: string, subject: SubjectFigures, comparisons: Comparison[], page: string): TileModel | null => {
  const latest = latestPoint(subject.drawn);
  if (!latest) return null;
  const bound = subject.bounds.get(latest.year);
  return {
    key: label,
    label,
    value: bound ?? formatPercent(latest.value),
    period: shortYear(latest.year),
    delta: bound ? undefined : tileDelta(tileChange(subject.exact), { unit: 'points', higherIsBetter: true }),
    detail: noteLines(...comparisons.map(other => comparison(other.label, other.series, latest.year, value => formatPercent(value)))),
    trend: subject.drawn,
    page,
    linkLabel: 'test scores',
  };
};
