import React from 'react';
import { Box, GlobalStyles, Skeleton, Typography } from '@mui/material';
import { MetricTile, NavCard, NavCardGrid, SectionHeading, TileGroup, visuallyHidden } from '@/components/ds';
import SectionTitle from '@/components/ui/SectionTitle';
import { PlaceName } from '@/components/ui/Untranslated';
import { isPageAvailable, PageEntry } from '@/routes/pageRegistry';
import { selectCurrentSchools } from '@/store/slices/locationSlice';
import { radius } from '@/theme/tokens';
import { formatGradesDisplay } from '@/utils/formatting';
import { SubjectFigures } from '@/features/state/utils/stateMetrics';
import PlaceAsk from '@/features/ask/PlaceAsk';
import { AskPlace } from '@/services/api/endpoints/ask';
import { Comparison, subjectTileModel } from './tileModels';

// The pieces the district and school overviews share: a title over a line of facts, cards to the
// place's pages and to schools, a box to ask about the place, sections laid out two across on wide
// screens, and the key-figure tiles' notes, test-score tile and placeholders.

type School = ReturnType<typeof selectCurrentSchools>[number];

// Phones: tighter than the shared components' spacing, so more of the page fits on a screen
export const PHONE_SPACING = {
  heading: { mt: { xs: 0.5, sm: 2 }, mb: { xs: 1.5, sm: 2 } },
  section: { mb: { xs: 2.5, sm: 4 } },
};

// ---------------------------------------------------------------- Layout

/**
 * The page's header: the title, under it a line of facts ("SAU 8 · Serves Concord"), in 14px on
 * phones, and any notice about the place ("School Opened on ..."), in grey italics, with one rule
 * under them all from tablets up. Anything `aside` (the box to ask about the place, on wide screens)
 * sits at the right, level with the facts line. `onDownload` adds the Download Excel button beside the
 * title, as on the topic pages, once `downloadReady`.
 */
export const OverviewTitle: React.FC<{
  title: React.ReactNode;
  facts?: React.ReactNode;
  notice?: string;
  aside?: React.ReactNode;
  onDownload?: () => Promise<void> | void;
  downloadReady?: boolean;
}> = ({ title, facts, notice, aside, onDownload, downloadReady }) => (
  <>
    {/* Keeps keyboard focus and in-page jumps clear of the fixed header and section tabs */}
    <GlobalStyles styles={{ html: { scrollPaddingTop: 128 } }} />
    {/* The rule is the theme's divider grey, as under the site's other titles */}
    <Box sx={theme => ({ display: 'flex', alignItems: 'flex-end', columnGap: 5, mb: 2, [theme.breakpoints.up('sm')]: { pb: 2.5, borderBottom: `1px solid ${theme.palette.divider}` } })}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <SectionTitle
          displayName={title}
          entityName=""
          pageTitle
          showEntityOnPhone={false}
          withDivider={false}
          onDownload={onDownload}
          downloadReady={downloadReady}
          sx={{ mb: facts || notice ? 0.5 : 0 }}
        />
        {facts && <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' }, mb: notice ? 0.5 : 0 }}>{facts}</Typography>}
        {notice && <Typography variant="body1" color="text.secondary" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' }, fontStyle: 'italic' }}>{notice}</Typography>}
      </Box>
      {/* At most about half the row */}
      {aside && <Box sx={{ flex: '0 1 540px', minWidth: 320 }}>{aside}</Box>}
    </Box>
  </>
);

/**
 * The page's sections: on wide screens two side by side (the page links and a list of schools),
 * with a wide section (the key figures) across both below. Phones and tablets stack them in order.
 */
export const OverviewGrid: React.FC<{ twoColumns: boolean; children: React.ReactNode }> = ({ twoColumns, children }) => (
  <Box
    sx={{
      display: 'grid',
      gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: twoColumns ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' },
      columnGap: 4,
      alignItems: 'start',
    }}
  >
    {children}
  </Box>
);

interface OverviewSectionProps {
  id: string;
  title: React.ReactNode;
  /** Spans both columns */
  wide?: boolean;
  /** False to keep the heading off phones, where the section speaks for itself; screen readers still get it */
  titleOnPhones?: boolean;
  children: React.ReactNode;
}

/** A section of the grid under its heading */
export const OverviewSection: React.FC<OverviewSectionProps> = ({ id, title, wide = false, titleOnPhones = true, children }) => (
  <Box component="section" aria-labelledby={id} sx={{ minWidth: 0, ...(wide && { gridColumn: '1 / -1' }) }}>
    <SectionHeading
      sx={[PHONE_SPACING.heading, !titleOnPhones && (theme => ({ [theme.breakpoints.down('sm')]: visuallyHidden }))]}
      id={id}
    >
      {title}
    </SectionHeading>
    {children}
  </Box>
);

/** The question box under its heading ("Ask About Concord"), which asks the place's Ask page; on narrower screens, after the place's pages */
export const AskSection: React.FC<{ place: AskPlace; title: string }> = ({ place, title }) => (
  <OverviewSection id="ask-heading" title={<>Ask About <PlaceName>{title}</PlaceName></>}>
    <Box sx={PHONE_SPACING.section}>
      <PlaceAsk place={place} title={title} />
    </Box>
  </OverviewSection>
);

// ---------------------------------------------------------------- Page and school cards

/** A page's address for this place, without its optional parts: /district/111/academic */
export const pagePath = (page: PageEntry, id: number) =>
  page.urlPatterns[0].replace(':id', String(id)).replace(/(\/:[^/]+\?)+$/, '');

interface PageCardsProps {
  /** The place's pages, without its overview */
  pages: PageEntry[];
  /** What the registry's enabled and tooltip rules are given: the district with its schools, or the school */
  place: unknown;
  id: number;
  /** A line on each page, by its key in the registry ("academic") */
  descriptions: Record<string, string>;
  /** In place of a greyed-out card's description, so the reason shows without hovering (phones can't); or each page's own */
  unavailableLine: string | ((page: PageEntry) => string);
  label: string;
  wideColumns: 2 | 4;
}

/**
 * Cards to the place's pages, as its tabs show them: a page it has no data for is greyed out in
 * place, saying why, with the tab's reason as its tooltip.
 */
export const PageCards: React.FC<PageCardsProps> = ({ pages, place, id, descriptions, unavailableLine, label, wideColumns }) => (
  <NavCardGrid label={label} wideColumns={wideColumns} sx={PHONE_SPACING.section}>
    {pages.map(page => {
      const available = isPageAvailable(page, place);
      const reason = typeof page.tooltip === 'function' ? page.tooltip(place) : page.tooltip;
      return (
        <NavCard
          key={page.id}
          title={page.displayName}
          description={available ? descriptions[page.id.split('.')[1]] : typeof unavailableLine === 'function' ? unavailableLine(page) : unavailableLine}
          to={pagePath(page, id)}
          disabled={!available}
          disabledReason={available ? undefined : reason || undefined}
        />
      );
    })}
  </NavCardGrid>
);

/** Lowest grade first, so the schools run from elementary to high school */
const firstGrade = (school: School) => Math.min(...(school.grades ?? []).map(grade => grade.id), Number.MAX_SAFE_INTEGER);

/** Cards to schools the height of the page cards beside them: the name at the left (wrapping if long), its grades at the right */
export const SchoolCards: React.FC<{ schools: School[]; label: string }> = ({ schools, label }) => (
  <NavCardGrid label={label} wideColumns={2} sx={PHONE_SPACING.section}>
    {[...schools]
      .sort((a, b) => firstGrade(a) - firstGrade(b) || a.name.localeCompare(b.name))
      .map(school => {
        const grades = formatGradesDisplay(school);
        return <NavCard key={school.id} inline title={<PlaceName>{school.name}</PlaceName>} description={grades || undefined} to={`/school/${school.id}`} />;
      })}
  </NavCardGrid>
);

// ---------------------------------------------------------------- Key figures

// The tiles' content is plain data (tileModels.ts), shared with the pages written at build time
export { comparison, noteLines, plansUnknownNote } from './tileModels';
export type { Comparison } from './tileModels';

/** A share-proficient tile linking to `to`, compared with other places for the same year (see subjectTileModel) */
export const subjectTile = (label: string, subject: SubjectFigures, comparisons: Comparison[], to: string) => {
  const model = subjectTileModel(label, subject, comparisons, '');
  if (!model) return null;
  const { key, page: _page, ...tile } = model;
  return <MetricTile key={key} {...tile} to={to} />;
};

/** Grey tiles where the figures will be, so the page doesn't jump when they arrive */
export const KeyFiguresLoading: React.FC<{ groups: (string | undefined)[] }> = ({ groups }) => (
  <Box aria-busy="true">
    <Box component="span" sx={visuallyHidden}>Loading key figures</Box>
    {groups.map((group, index) => (
      <TileGroup key={group ?? index} title={group} sx={PHONE_SPACING.section}>
        {[0, 1, 2, 3].map(tile => <Skeleton key={tile} variant="rounded" animation="wave" sx={{ height: { xs: 112, sm: 160 }, borderRadius: radius.card }} />)}
      </TileGroup>
    ))}
  </Box>
);
