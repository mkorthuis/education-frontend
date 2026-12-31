import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, CircularProgress, Typography } from '@mui/material';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { color, radius } from '@/theme/tokens';
import LoadErrorAlert from '@/components/ui/LoadErrorAlert';
import StatePage from '@/features/state/components/StatePage';
import { formatAmount, parseAmount } from '@/features/state/components/share/ShareControls';
import { useStateShareModel } from '@/features/state/hooks/useStateShareModel';
import { formatSchoolYear } from '@/features/state/utils/stateMetrics';
import TaxControls from '../components/TaxControls';
import TaxResults from '../components/TaxResults';
import { useNewestRates } from '../hooks/useNewestRates';
import { useTownTax } from '../hooks/useTownTax';
import { stateTaxAverage, typicalAssessed, valuePerStudent } from '../utils/taxDollars';

// Where a home's property tax goes: pick a town and a home's assessed value, and see how much goes to schools,
// the town and the county, then what the schools' part pays for. It uses each town's newest tax rate with the newest
// school spending reports, which are for the school year before. The town and value are in the link (?town=113&home=400000),
// so a post or an email can open it filled in. The towns, their rates and typical homes come with the State
// Share page's model.

const PAGE = PAGE_REGISTRY.general.propertyTaxes;
// How long typing settles before the link follows it
const LINK_DELAY = 500;
// Where the Census has no typical home value for a town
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
  const typical = useMemo(() => (town && loaded ? typicalAssessed(town, loaded.years, loaded.town.tax_year) : null), [town, loaded]);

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

  const assessed = parseAmount(homeValue);
  const prompt = !town ? 'Pick Your Town to See Where Your Taxes Go.' : loaded && !assessed ? "Enter Your Home's Assessed Value." : null;

  return (
    <StatePage
      displayName={PAGE.displayName}
      entityName=""
      status={status === 'ready' && !dated ? 'loading' : status}
      onRetry={retry}
      errorMessage="The tax rates couldn't be loaded."
      intro={taxYear ? (
        <>
          Pick your town and enter your home&apos;s value to see how much of your property tax goes to schools, what it pays for and how that compares with the state.
          Figures use each town&apos;s newest tax rate, {newestYear} for most, and the newest school spending reports, for {formatSchoolYear(taxYear + 1)}.
        </>
      ) : undefined}
    >
      {/* Wide screens: the choices on the left, the results beside them */}
      <Box sx={{ display: { md: 'grid' }, gridTemplateColumns: { md: '340px minmax(0, 1fr)' }, columnGap: 5, alignItems: 'start' }}>
        <Box sx={{ mb: { xs: 4, md: 0 } }}>
          <TaxControls
            towns={towns}
            town={town}
            onTown={next => write({ town: next ? String(next.town_id) : null })}
            homeValue={homeValue}
            onHomeValue={setHomeValue}
            typical={typical}
          />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          {prompt ? (
            <Box sx={{ p: { xs: 2, sm: 3 }, borderRadius: radius.card, border: `1px dashed ${color.border}`, color: 'text.secondary' }}>
              <Typography sx={{ fontSize: '1.125rem' }}>{prompt}</Typography>
            </Box>
          ) : tax.status === 'failed' ? (
            <LoadErrorAlert message={`${town!.name}'s taxes couldn't be loaded.`} onRetry={tax.retry} />
          ) : loaded ? (
            <TaxResults data={loaded} assessed={assessed!} newestYear={newestYear} stateTax={stateTax} assessmentRatio={town!.equalization_ratio} propertyPerStudent={valuePerStudent(town!)} />
          ) : (
            <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}><CircularProgress aria-label="Loading" /></Box>
          )}
        </Box>
      </Box>
    </StatePage>
  );
};

export default PropertyTaxes;
