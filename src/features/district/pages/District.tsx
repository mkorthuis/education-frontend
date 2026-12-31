import React from 'react';
import { Alert, Box, CircularProgress, Typography, useMediaQuery, useTheme } from '@mui/material';
import { GroupLabel, MetricTile, NavCard, NavCardGrid, TileGroup } from '@/components/ds';
import LoadErrorAlert from '@/components/ui/LoadErrorAlert';
import { keepNames, PlaceName } from '@/components/ui/Untranslated';
import { isPageAvailable, PAGE_REGISTRY } from '@/routes/pageRegistry';
import { useAppSelector } from '@/store/hooks';
import {
  selectCurrentDistrict,
  selectCurrentTowns,
  selectCurrentSchools,
  selectCurrentSau,
  selectLocationError,
} from '@/store/slices/locationSlice';
import { RootState } from '@/store/store';
import {
  AskSection,
  KeyFiguresLoading,
  OverviewGrid,
  OverviewSection,
  OverviewTitle,
  PageCards,
  pagePath,
  PHONE_SPACING,
  SchoolCards,
} from '@/features/entity/overview/OverviewParts';
import PlaceAsk from '@/features/ask/PlaceAsk';
import { useSchoolsIn } from '../hooks/useSchoolsIn';
import { ReceivingArrangement, useReceivingSchools } from '../hooks/useReceivingSchools';
import { isSpecialEducationSchool } from '@/features/school/utils/privateSchool';
import { DistrictKeyFigures, useDistrictKeyFigures } from '../hooks/useDistrictKeyFigures';
import { DISTRICT_TILE_GROUPS, districtTileGroups } from '../utils/keyFigures';
import { studentCountNote } from '../utils/studentCount';
import { districtFacts, districtPhoneTitle, districtTitle, DISTRICT_PAGE_DESCRIPTIONS, gradeRange, listNames, serviceTerms, TOWN_SCHOOLS } from '../utils/labels';

// A district's overview, on the pattern of the statewide overview: its name and what it is, with a box
// to ask about it beside the title on wide screens; cards to its pages and its schools (and any public
// charter and private schools in its towns), the box to ask under its pages on narrower screens; and key figures
// with the state's beside them.

const DISTRICT_PAGES = PAGE_REGISTRY.district;
const GROUPS = DISTRICT_TILE_GROUPS;

// Whether the district's own location data is loading. Not every location request: the overview's
// test scores load the grade list, which would otherwise swap the page for a spinner mid-load.
const selectDistrictLoading = (state: RootState) => {
  const { district, schools, towns, sau } = state.location.loadingStates;
  return district || schools || towns || sau;
};

type District = NonNullable<ReturnType<typeof selectCurrentDistrict>>;
type School = ReturnType<typeof selectCurrentSchools>[number];
type Town = ReturnType<typeof selectCurrentTowns>[number];

const KeyFigures: React.FC<{ figures: DistrictKeyFigures; districtId: number; towns: Town[] }> = ({ figures, districtId, towns }) => {
  const groups = districtTileGroups(figures, towns, studentCountNote(districtId));
  if (groups.length === 0) {
    return <Typography variant="body1" sx={{ mb: 4 }}>This district has no figures to show yet.</Typography>;
  }
  return (
    <>
      {groups.map(group => (
        <TileGroup key={group.title} title={group.title} sx={PHONE_SPACING.section}>
          {group.tiles.map(({ key, page, ...tile }) => <MetricTile key={key} {...tile} to={pagePath(DISTRICT_PAGES[page], districtId)} />)}
        </TileGroup>
      ))}
    </>
  );
};

/**
 * Schools in the district's towns that it doesn't run, after its own schools: public charter schools
 * or private schools, under their own label saying what they are and the towns they're in.
 */
const TownSchools: React.FC<{ kind: keyof typeof TOWN_SCHOOLS; schools: School[]; towns: Town[] }> = ({ kind, schools, towns }) => {
  const { label, note } = TOWN_SCHOOLS[kind];
  const places = listNames(towns.filter(town => schools.some(school => school.town_id === town.id)).map(town => town.name));
  return (
    <>
      <GroupLabel>{label} in {keepNames(places, towns.map(town => town.name))}</GroupLabel>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{note}</Typography>
      <SchoolCards schools={schools} label={`${label} in ${places}`} />
    </>
  );
};

// Outside schools' states, by their postal code
const STATES: Record<string, string> = { ME: 'Maine', VT: 'Vermont', MA: 'Massachusetts' };
// A receiving district is shown by its schools when a few teach the grades, or as the district when more do
const MAX_SCHOOL_CARDS = 3;

/**
 * Where a district sends its students for the grades it doesn't run: the schools they attend, with the grades and
 * the terms, under arrangements in effect or already signed (one with no end date is taken to be in effect)
 */
const ReceivingSchools: React.FC<{ name: string; arrangements: ReceivingArrangement[] }> = ({ name, arrangements }) => {
  const cards = arrangements.flatMap(arrangement => {
    const terms = serviceTerms(arrangement);
    const key = `${arrangement.receiving_district_id ?? arrangement.outside_school_name}-${arrangement.grade_low}-${arrangement.grade_high}`;
    const card = (cardKey: string, title: React.ReactNode, to: string, low: number, high: number) =>
      ({ key: cardKey, title, to, description: `${gradeRange(low, high)} · ${terms}` });
    if (arrangement.outside_school_name) {
      const state = arrangement.outside_school_state ?? '';
      return [card(key, <><PlaceName>{arrangement.outside_school_name}</PlaceName> ({STATES[state] ?? state})</>,
        arrangement.outside_school_url ?? '', arrangement.grade_low, arrangement.grade_high)];
    }
    if (arrangement.schools.length > 0 && arrangement.schools.length <= MAX_SCHOOL_CARDS) {
      return arrangement.schools.map(school =>
        card(`${key}-${school.id}`, <PlaceName>{school.name}</PlaceName>, `/school/${school.id}`, school.grade_low, school.grade_high));
    }
    const district = arrangement.receiving_district_name ?? '';
    return [card(key, keepNames(districtTitle(district), [district]), `/district/${arrangement.receiving_district_id}`,
      arrangement.grade_low, arrangement.grade_high)];
  });
  return (
    <>
      <GroupLabel><PlaceName>{name}</PlaceName>'s Receiving Schools</GroupLabel>
      <NavCardGrid label={`${name}'s receiving schools`} wideColumns={2} sx={PHONE_SPACING.section}>
        {cards.map(({ key, ...card }) => <NavCard key={key} {...card} />)}
      </NavCardGrid>
    </>
  );
};

const DistrictOverview: React.FC<{ district: District; towns: Town[]; schools: School[]; sauId: number }> = ({ district, towns, schools, sauId }) => {
  const title = districtTitle(district.name);
  const hasSchools = schools.length > 0;
  const charters = useSchoolsIn('charter', towns);
  const privateSchools = useSchoolsIn('private', towns);
  const specialEducation = privateSchools.filter(isSpecialEducationSchool);
  const otherPrivate = privateSchools.filter(school => !isSpecialEducationSchool(school));
  const receiving = useReceivingSchools(district.id);
  // The schools column: the district's schools, where it sends its students for the grades it doesn't run, and the
  // charter and private schools in its towns
  const showSchools = hasSchools || receiving.length > 0 || charters.length > 0 || privateSchools.length > 0;
  // Phones: "Concord (SAU 8)" over the towns served; wider screens: "Concord School District" over
  // the SAU, towns, grades and schools
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  // Where the page goes two across, the box to ask sits beside the title
  const isWide = useMediaQuery(theme.breakpoints.up('lg'));
  const facts = districtFacts({ sauId, towns, grades: district.grades, schoolCount: schools.length, phone: isPhone });
  const askPlace = { kind: 'district', id: district.id } as const;

  // The registry's rules for the district's pages look at its schools
  const withSchools = { ...district, schools };
  // The cards to its other pages: the box to ask about it is its own
  const pages = Object.values(DISTRICT_PAGES).filter(page => page.id !== DISTRICT_PAGES.overview.id && page.id !== DISTRICT_PAGES.ask.id);
  const hasGraduation = isPageAvailable(DISTRICT_PAGES.outcomes, withSchools);

  const { status, retry, figures } = useDistrictKeyFigures(district.id, { hasSchools, hasGraduation });

  return (
    <>
      <OverviewTitle
        title={keepNames(isPhone ? districtPhoneTitle(district.name, sauId) : title, [district.name])}
        facts={facts.length > 0 ? keepNames(facts.join(' · '), towns.map(town => town.name)) : undefined}
        aside={isWide && <PlaceAsk place={askPlace} title={district.name} inline />}
      />
      <OverviewGrid twoColumns={showSchools}>
        {/* Phones go straight from the title to the cards */}
        <OverviewSection id="pages-heading" title="Explore District Data" titleOnPhones={false}>
          {/* Two across beside the schools; four across when there are no schools beside them */}
          <PageCards
            pages={pages}
            place={withSchools}
            id={district.id}
            descriptions={DISTRICT_PAGE_DESCRIPTIONS}
            unavailableLine={hasSchools ? 'Not available: no grade 12' : 'Not available: runs no schools'}
            label={`${title} pages`}
            wideColumns={showSchools ? 2 : 4}
          />
        </OverviewSection>

        {/* Narrower screens, one column: the box to ask comes after the district's pages */}
        {!isWide && <AskSection place={askPlace} title={district.name} />}

        {showSchools && (
          <OverviewSection id="schools-heading" title="Schools">
            {hasSchools && <SchoolCards schools={schools} label={`Schools in ${title}`} />}
            {receiving.length > 0 && <ReceivingSchools name={district.name} arrangements={receiving} />}
            {charters.length > 0 && <TownSchools kind="charter" schools={charters} towns={towns} />}
            {otherPrivate.length > 0 && <TownSchools kind="private" schools={otherPrivate} towns={towns} />}
            {specialEducation.length > 0 && <TownSchools kind="specialEducation" schools={specialEducation} towns={towns} />}
          </OverviewSection>
        )}

        {/* Each tile: the figure and its year, the change since 2015-16 (green where the change is good,
            red where it's bad), a trend line, and the state's figure for the same year */}
        <OverviewSection id="key-figures-heading" title="Key District Figures" wide>
          {status === 'loading' && <KeyFiguresLoading groups={GROUPS} />}
          {status === 'failed' && <LoadErrorAlert message="This district's key figures could not be loaded." onRetry={retry} />}
          {status === 'ready' && <KeyFigures figures={figures} districtId={district.id} towns={towns} />}
        </OverviewSection>
      </OverviewGrid>
    </>
  );
};

/** The District page: its overview once the district's location data is loaded. */
const District: React.FC = () => {
  const district = useAppSelector(selectCurrentDistrict);
  const towns = useAppSelector(selectCurrentTowns);
  const schools = useAppSelector(selectCurrentSchools);
  const sau = useAppSelector(selectCurrentSau);
  const loading = useAppSelector(selectDistrictLoading);
  const error = useAppSelector(selectLocationError);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress aria-label="Loading the district" />
      </Box>
    );
  }
  if (error) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }
  if (!district || !sau) {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="warning">No district information found.</Alert>
      </Box>
    );
  }
  return <DistrictOverview district={district} towns={towns} schools={schools} sauId={sau.id} />;
};

export default District;
