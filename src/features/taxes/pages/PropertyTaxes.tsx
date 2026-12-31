import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, CircularProgress, GlobalStyles, Typography, useMediaQuery, useTheme } from '@mui/material';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { useAppSelector } from '@/store/hooks';
import { selectTownWanted } from '@/store/store';
import { color, radius } from '@/theme/tokens';
import LoadErrorAlert from '@/components/ui/LoadErrorAlert';
import StatePage from '@/features/state/components/StatePage';
import { formatAmount, parseAmount } from '@/features/state/components/share/ShareControls';
import { useStateShareModel } from '@/features/state/hooks/useStateShareModel';
import { HEADER, TITLE } from '../components/PinnedTitle';
import SlidingTitle, { slidesFrom } from '../components/SlidingTitle';
import TaxControls from '../components/TaxControls';
import TaxResults from '../components/TaxResults';
import { useDistrictTabs } from '../hooks/useDistrictTabs';
import { useNewestRates } from '../hooks/useNewestRates';
import { useTownTax } from '../hooks/useTownTax';
import { stateTaxAverage, typicalAssessed, valuePerStudent } from '../utils/taxDollars';

// How a home's property tax funds its schools: pick a town and a home's assessed value, and see how much goes to
// schools, the town and the county, what the schools' part pays for, how it's changed in ten years and how it compares
// with the state. It uses each town's newest tax rate with the newest school spending reports, which are for the
// school year before. The town and value are in the link (?town=113&home=400000), so a post or an email can open it
// filled in. The towns and their rates come with the State Share page's model, and a town's typical home from Zillow.

const PAGE = PAGE_REGISTRY.general.propertyTaxes;
// How long typing settles before the link follows it
const LINK_DELAY = 500;
// From here the choices sit beside the results, with the page's title over the results
const BESIDE = '(min-width: 1016px)';
// Where neither Zillow nor the Census has a typical home value for a town
const FALLBACK_HOME = 400000;

const PropertyTaxes: React.FC = () => {
  const { status, data, retry } = useStateShareModel();
  const [params, setParams] = useSearchParams();
  const taxYear = data?.baseline.tax_year ?? null;
  const dated = useNewestRates(data?.towns ?? null, taxYear);
  const towns = useMemo(() => dated?.filter(entry => !entry.part_of && entry.total_rate !== null) ?? [], [dated]);
  const newestYear = Math.max(taxYear ?? 0, ...towns.map(entry => entry.tax_year));
  // A town by its id, as the page writes it, or by its name in a link someone wrote (town=Conway)
  const asked = params.get('town');
  const town = useMemo(
    () => (asked ? towns.find(entry => entry.town_id === Number(asked) || entry.name.toLowerCase() === asked.trim().toLowerCase()) ?? null : null),
    [asked, towns],
  );
  // What the average homeowner in the state pays
  const stateTax = useMemo(() => (dated ? stateTaxAverage(dated) : null), [dated]);
  const tax = useTownTax(town?.town_id ?? null, taxYear);
  const loaded = town && tax.data?.town.town_id === town.town_id ? tax.data : null;
  const typical = useMemo(() => (town && loaded ? typicalAssessed(town, loaded.years, loaded.town.tax_year, loaded.homeValues) : null), [town, loaded]);

  // The tabs under the header lead to the pages of the town's own district, or the cooperative it belongs to
  useDistrictTabs(town?.town_id ?? null, loaded?.districts[0]?.district_id ?? null);
  const townWanted = useAppSelector(selectTownWanted);

  // Changes the link in place, only when it would change (each change counts as a page view)
  const write = useCallback((changes: Record<string, string | null>) => {
    const current = new URLSearchParams(window.location.search);
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
    if (next.toString() !== current.toString()) setParams(next, { replace: true });
  }, [setParams]);

  // The home's value: the link's the first time, then each new town's typical home
  const [homeValue, setHomeValue] = useState(() => formatAmount(Number(params.get('home'))));
  const fromLink = useRef(true);
  useEffect(() => {
    if (!loaded) return;
    const keep = fromLink.current;
    fromLink.current = false;
    setHomeValue(current => (keep && current ? current : formatAmount(typical ?? FALLBACK_HOME)));
  }, [loaded?.town.town_id]);
  useEffect(() => {
    if (!loaded) return undefined;
    const timer = window.setTimeout(() => write({ home: parseAmount(homeValue)?.toString() ?? null }), LINK_DELAY);
    return () => window.clearTimeout(timer);
  }, [homeValue, loaded?.town.town_id, write]);

  // Tablets and up have room for the spending in sections and the longer explanations
  const wide = useMediaQuery(useTheme().breakpoints.up('sm'));
  const beside = useMediaQuery(BESIDE);
  const assessed = parseAmount(homeValue);
  const prompt = !town ? 'Pick Your Town to See How Your Taxes Fund Schools.' : loaded && !assessed ? "Enter Your Home's Assessed Value." : null;
  // While the results are out for a moment (another town loading, the value being retyped), their height is kept, so
  // someone partway down the page stays where they are
  const ready = status === 'ready' && dated !== null;
  const showing = ready && !prompt && tax.status !== 'failed' && loaded !== null;
  const results = useRef<HTMLDivElement>(null);
  const height = useRef(0);
  useEffect(() => { if (showing) height.current = results.current?.offsetHeight ?? 0; });

  const title = beside && <SlidingTitle>{PAGE.displayName}</SlidingTitle>;
  const loading = <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}><CircularProgress aria-label="Loading" /></Box>;

  return (
    <StatePage
      displayName={PAGE.displayName}
      entityName=""
      // Side by side, the title and the choices are there from the start, and what's loading is under the title
      ownTitle={beside}
      status={beside ? 'ready' : status === 'ready' && !dated ? 'loading' : status}
      onRetry={retry}
      errorMessage="The tax rates couldn't be loaded."
    >
      {/* Only what's under the header and its tabs is kept clear, less than StatePage does: with more, typing in the pinned
          choices would scroll the page */}
      <GlobalStyles styles={theme => ({ html: { scrollPaddingTop: HEADER.xs + 8, [theme.breakpoints.up('md')]: { scrollPaddingTop: HEADER.md + 8 } } })} />
      {/* Wide screens: the choices on the left, staying in view with nothing below them, and the results beside them, no wider than they read well */}
      <Box {...slidesFrom} sx={{ display: 'grid', gridTemplateColumns: beside ? 'minmax(260px, 304px) minmax(0, 880px)' : 'minmax(0, 880px)', columnGap: 6, rowGap: 4, alignItems: 'start' }}>
        <Box sx={{ maxWidth: { sm: 360 }, ...(beside && { position: 'sticky', top: HEADER, zIndex: 2 }) }}>
          {/* The title's rule carries on over the choices, which start below it, whichever title is showing */}
          {beside && <Box aria-hidden sx={{ boxSizing: 'border-box', height: TITLE, mr: -6, mb: 2, borderBottom: `1px solid ${color.rule}` }} />}
          <Typography sx={{ mb: 3 }}>Pick your town, enter your home value, and see how your property taxes fund schools.</Typography>
          <TaxControls towns={towns} town={town} onTown={next => write({ town: next ? String(next.town_id) : null })} homeValue={homeValue} onHomeValue={setHomeValue} townWanted={town ? 0 : townWanted} />
        </Box>
        <Box ref={results} sx={{ minWidth: 0, minHeight: town && !showing ? height.current : undefined }}>
          {showing ? (
            <TaxResults title={title} data={loaded!} assessed={assessed!} newestYear={newestYear} stateTax={stateTax} assessmentRatio={town!.equalization_ratio} propertyPerStudent={valuePerStudent(town!)} typical={typical} wide={wide} />
          ) : (
            <>
              {title}
              <Box sx={{ position: 'sticky', top: beside ? HEADER.md + TITLE + 16 : { xs: HEADER.xs + 16, md: HEADER.md + 16 } }}>
                {status === 'failed' ? (
                  <LoadErrorAlert message="The tax rates couldn't be loaded." onRetry={retry} />
                ) : !ready ? loading : prompt ? (
                  <Box sx={{ p: { xs: 2, sm: 3 }, borderRadius: radius.card, border: `1px dashed ${color.border}`, color: 'text.secondary' }}>
                    <Typography sx={{ fontSize: '1.125rem' }}>{prompt}</Typography>
                  </Box>
                ) : tax.status === 'failed' ? (
                  <LoadErrorAlert message={`${town!.name}'s taxes couldn't be loaded.`} onRetry={tax.retry} />
                ) : loading}
              </Box>
            </>
          )}
        </Box>
      </Box>
    </StatePage>
  );
};

export default PropertyTaxes;
