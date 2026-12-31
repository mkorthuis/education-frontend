import React, { useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Link, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { color, READING_WIDTH, series, type } from '@/theme/tokens';
import { visuallyHidden } from '@/components/ds';
import { districtTitle, listNames } from '@/features/district/utils/labels';
import { formatDollars, formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { TownTax } from '../hooks/useTownTax';
import { billHistory, schoolDollars, StateTaxAverage, TaxBill, taxBill } from '../utils/taxDollars';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import BillHistoryChart from './BillHistoryChart';

const financialsPath = (districtId: number) => PAGE_REGISTRY.district.financials.urlPatterns[0].replace(':id', String(districtId)).replace('/:tab?', '');

// A lighter shade of the schools' blue, for the part of their money that the statewide tax raises
const SWEPT_COLOR = '#7fb0ea';

/** The bill as one bar, split by who gets it (the schools' part in two shades, local and statewide), and a line for each */
const BillSplit: React.FC<{ bill: TaxBill; stateTax: StateTaxAverage | null }> = ({ bill, stateTax }) => {
  const parts = [
    { key: 'schools', label: 'Schools', dollars: bill.schools, color: series[0], state: stateTax?.schools },
    { key: 'town', label: 'Town', dollars: bill.town, color: series[1], state: stateTax?.town },
    { key: 'county', label: 'County', dollars: bill.county, color: series[2], state: stateTax?.county },
  ];
  return (
    <Box>
      <Box aria-hidden sx={{ display: 'flex', gap: '2px', height: 28, borderRadius: 1, overflow: 'hidden', mb: 1.5 }}>
        {[
          { key: 'local', dollars: bill.schools - bill.stateSchools, color: series[0] },
          { key: 'swept', dollars: bill.stateSchools, color: SWEPT_COLOR },
          ...parts.slice(1),
        ].filter(part => part.dollars > 0).map(part => <Box key={part.key} sx={{ width: `${(100 * part.dollars) / bill.total}%`, backgroundColor: part.color }} />)}
      </Box>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'flex', flexWrap: 'wrap', columnGap: 4, rowGap: 1 }}>
        {parts.filter(part => part.dollars > 0).map(part => (
          <Box component="li" key={part.key} sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
            <Box aria-hidden sx={{ width: 12, height: 12, borderRadius: '2px', backgroundColor: part.color, alignSelf: 'center' }} />
            <Typography component="span">{part.label}</Typography>
            <Typography component="span" sx={{ fontWeight: 600 }}>{formatDollars(part.dollars)}</Typography>
            <Typography component="span" variant="body2" color="text.secondary">{Math.round((100 * part.dollars) / bill.total)}%{part.state !== undefined && ` (state average ${Math.round(part.state)}%)`}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

/** "$3.9 million" */
const inMillions = (dollars: number) => `$${(dollars / 1e6).toFixed(1)} million`;

const dollarText = (dollars: number, any: boolean) => (any && dollars < 1 ? 'Under $1' : formatDollars(dollars));

/**
 * What the schools' part pays for: a line for each kind of spending, largest first, with a bar. A mark on the bar and
 * a second figure show what it's compared with.
 */
const SchoolSpending: React.FC<{ rows: ReturnType<typeof schoolDollars>; heading: string; compareHeading: string }> = ({ rows, heading, compareHeading }) => {
  const compare = rows.some(row => row.compareDollars !== null);
  const most = Math.max(...rows.flatMap(row => [row.dollars, row.compareDollars ?? 0]), 1);
  const columns = compare ? '250px minmax(0, 1fr) 88px 88px' : '250px minmax(0, 1fr) 72px';
  const phoneColumns = compare ? 'minmax(0, 1fr) 72px 72px' : 'minmax(0, 1fr) auto';
  return (
    <>
    {compare && (
      <Box aria-hidden sx={{ display: 'grid', gridTemplateColumns: { xs: phoneColumns, sm: columns }, columnGap: 2, alignItems: 'end', pb: 0.5, borderBottom: `1px solid ${color.rule}` }}>
        <span />
        <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }} />
        <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>{heading}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right' }}>
          <Box component="span" sx={{ display: 'inline-block', width: 3, height: 14, borderRadius: '1px', backgroundColor: color.text, verticalAlign: '-2px', mr: 0.75 }} />{compareHeading}
        </Typography>
      </Box>
    )}
    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {rows.map(row => (
        <Box
          component="li"
          key={row.key}
          sx={{ display: 'grid', gridTemplateColumns: { xs: phoneColumns, sm: columns }, columnGap: 2, rowGap: 0.5, alignItems: 'center', py: 0.75 }}
        >
          <Tooltip title={<Typography variant="body2" sx={{ p: 0.5 }}>{row.tip}</Typography>} arrow enterTouchDelay={0} leaveTouchDelay={6000} slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}>
            <Box component="span" tabIndex={0} sx={{ justifySelf: 'start', borderBottom: `1px dotted ${color.textMuted}`, cursor: 'help' }}>{row.label}</Box>
          </Tooltip>
          <Box aria-hidden sx={{ gridRow: { xs: 2, sm: 'auto' }, gridColumn: { xs: '1 / -1', sm: 'auto' }, height: { xs: 8, sm: 14 }, position: 'relative' }}>
            <Box sx={{ height: '100%', width: row.dollars > 0 ? `max(${(100 * row.dollars) / most}%, 2px)` : 0, borderRadius: '3px', backgroundColor: series[0] }} />
            {row.compareDollars !== null && (
              <Box sx={{ position: 'absolute', top: -3, bottom: -3, left: `calc(${(100 * row.compareDollars) / most}% - 1.5px)`, width: 3, borderRadius: '1px', backgroundColor: color.text, outline: `1px solid ${color.surface}` }} />
            )}
          </Box>
          <Typography component="span" sx={{ fontWeight: 600, textAlign: 'right' }}>{dollarText(row.dollars, row.percent > 0)}</Typography>
          {row.compareDollars !== null && (
            <Typography component="span" color="text.secondary" sx={{ textAlign: 'right' }}>
              <Box component="span" sx={visuallyHidden}>{compareHeading} </Box>{dollarText(row.compareDollars, true)}
            </Typography>
          )}
        </Box>
      ))}
    </Box>
    </>
  );
};

/** Where one home's property tax goes: the bill's split, then what the schools' part pays for */
interface TaxResultsProps {
  data: TownTax;
  assessed: number;
  /** The newest tax year any town has rates for */
  newestYear: number;
  stateTax: StateTaxAverage | null;
  /** The town's assessments as a percent of market value */
  assessmentRatio: number | null;
  /** The town's property value (market) per public school student living there */
  propertyPerStudent: number | null;
}

const TaxResults: React.FC<TaxResultsProps> = ({ data, assessed, newestYear, stateTax, assessmentRatio, propertyPerStudent }) => {
  const { town, years, reportYear, districts, stateSpending, earlier } = data;
  const [compareWith, setCompareWith] = useState<'state' | 'earlier'>('state');
  const [adjusted, setAdjusted] = useState(false);
  const bill = taxBill(town.dra!, assessed);
  const schoolYear = formatSchoolYear(reportYear);
  const paysFor = formatSchoolYear(town.tax_year + 1);
  const known = districts.length > 0 && districts.every(district => district.spending !== null);
  const history = useMemo(() => billHistory(years, town.tax_year, assessed), [years, town.tax_year, assessed]);
  const earlierBill = earlier ? history.find(entry => entry.year === earlier.town.tax_year) ?? null : null;
  // The same money spent as the state's districts spend theirs, or this home's school taxes ten years earlier
  const withEarlier = earlier !== null && earlierBill !== null && (compareWith === 'earlier' || !stateSpending);
  // The earlier year's dollars, or with Adjust For Inflation the bill's year's
  const inflate = (dollars: number) => (adjusted ? calculateInflationAdjustedAmount(dollars, earlierBill!.year, town.tax_year) : dollars);
  const compare = withEarlier ? { dollars: inflate(earlierBill.schools), spending: earlier.spending } : stateSpending && { dollars: bill.schools, spending: stateSpending };
  const earlierYear = earlier?.town.tax_year ?? '';
  const rows = known ? schoolDollars(bill.schools, districts.map(district => ({ share: district.share, spending: district.spending! })), compare) : [];
  const market = assessmentRatio ? assessed / (assessmentRatio / 100) : null;
  // Districts whose report for the year isn't in: their spending is the year before's
  const behind = districts.filter(district => district.year !== null && district.year < reportYear);
  const missing = districts.filter(district => district.spending === null);
  // A district that reports staff benefits on their own line, beside spending that counts them in the others
  const apart = compare && compare.spending.benefits === undefined ? districts.find(district => district.spending?.benefits) : undefined;

  return (
    <Box sx={{ display: 'grid', rowGap: 5 }}>
      <Box component="section" aria-labelledby="tax-bill-title">
        <Typography id="tax-bill-title" component="h2" sx={{ ...type.sectionTitle, mb: 1.5 }}>
          Your {town.tax_year} Property Tax: {formatDollars(bill.total)}
        </Typography>
        {town.tax_year < newestYear && (
          <Typography sx={{ mb: 1.5, maxWidth: READING_WIDTH }}>{town.town_name}&apos;s {newestYear} tax rate isn&apos;t in yet, so this is its {town.tax_year} bill.</Typography>
        )}
        <BillSplit bill={bill} stateTax={stateTax} />
        {bill.stateSchools > 0 && (
          <Typography sx={{ mt: 1.5, maxWidth: READING_WIDTH }}>
            <Box component="span" aria-hidden sx={{ display: 'inline-block', width: 12, height: 12, borderRadius: '2px', backgroundColor: SWEPT_COLOR, mr: 1 }} />
            The schools&apos; part includes {formatDollars(bill.stateSchools)} of Statewide Education Property Tax (SWEPT). The state sets this tax,
            but the money stays in your community: {town.town_name} collects it for its own {districts.length > 1 ? 'school districts' : 'schools'}.
          </Typography>
        )}
        {stateTax && market !== null && (
          <Typography sx={{ mt: 1.5, maxWidth: READING_WIDTH }}>
            At the rate the average New Hampshire homeowner pays, a home with the same market value (about {formatDollars(Math.round(market / 1000) * 1000)}) would
            pay <b>{formatDollars((market * stateTax.marketRate) / 1000)}</b>.
            {propertyPerStudent !== null && stateTax.valuePerStudent > 0 && ` One reason rates differ is how much property a town has to tax: ${town.town_name} has about ${inMillions(propertyPerStudent)} of it for each public school student, and the state ${inMillions(stateTax.valuePerStudent)}.`}
          </Typography>
        )}
      </Box>

      {history.length > 1 && <BillHistoryChart history={history} />}

      <Box component="section" aria-labelledby="school-spending-title">
        <Typography id="school-spending-title" component="h2" sx={{ ...type.sectionTitle, mb: 1 }}>
          What Your {formatDollars(bill.schools)} for Schools Pays For
        </Typography>
        {districts.length > 1 && (
          <Typography sx={{ mb: 1, maxWidth: READING_WIDTH }}>
            {town.town_name}&apos;s school taxes go to two districts: {listNames(districts.map(district => `${district.name} (${Math.round(100 * district.share)}%)`))}.
          </Typography>
        )}
        {known && earlierBill && stateSpending && (
          <ToggleButtonGroup exclusive size="small" value={compareWith} onChange={(_, next) => next && setCompareWith(next)} aria-label="Compare with" sx={{ my: 1, mr: 1.5 }}>
            <ToggleButton value="state" sx={{ textTransform: 'none' }}>State Average</ToggleButton>
            <ToggleButton value="earlier" sx={{ textTransform: 'none' }}>Ten Years Earlier</ToggleButton>
          </ToggleButtonGroup>
        )}
        {known && withEarlier && (
          <ToggleButton value="adjusted" size="small" selected={adjusted} onChange={() => setAdjusted(on => !on)} sx={{ my: 1, textTransform: 'none' }}>
            Adjust For Inflation
          </ToggleButton>
        )}
        {known && apart && (
          <Typography sx={{ mb: 1.5, maxWidth: READING_WIDTH }}>
            {apart.name} reports some staff benefits on a line of their own. {withEarlier ? `In ${earlierYear}, it counted` : 'Most districts count'} them with
            teaching and the other lines, so {apart.name}&apos;s other lines look smaller here than they are.
          </Typography>
        )}
        {known ? <SchoolSpending rows={rows} heading={withEarlier ? String(town.tax_year) : town.town_name} compareHeading={withEarlier ? String(earlierYear) : 'State Average'} /> : (
          <Typography sx={{ maxWidth: READING_WIDTH }}>
            The site has no spending report for {listNames(missing.map(district => districtTitle(district.name)))}, so it can&apos;t show what the schools&apos; part pays for.
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2, maxWidth: READING_WIDTH }}>
          {paysFor === schoolYear ? `The ${town.tax_year} tax rate paid for the ${paysFor} school year.`
            : `The ${town.tax_year} tax rate pays for the ${paysFor} school year${known ? `, whose spending reports aren't in yet, so this uses ${schoolYear}'s` : ''}.`}
          {known && ' This assumes each tax dollar is spent like the rest of the school budget, which also gets state aid and other money. School lunches and federal grants are paid for separately, so they aren\'t here.'}
          {known && withEarlier && ` ${earlierYear} is what this home's ${formatDollars(earlierBill!.schools)} of school taxes paid for then, ${adjusted ? `${formatDollars(inflate(earlierBill!.schools))} in ${town.tax_year}'s dollars` : "in that year's dollars"}. Prices have risen ${Math.round(100 * (calculateInflationAdjustedAmount(1, earlierBill!.year, town.tax_year) - 1))}% since. Districts sometimes change how they sort their costs, so part of a big change in one line may be that.`}
          {known && stateSpending && !withEarlier && ' State Average is the same amount spent as all of the state\'s school districts spend theirs. Districts don\'t all sort their costs the same way, so small differences may not mean much.'}
          {behind.map(district => ` ${district.name}'s ${schoolYear} report isn't in yet, so its spending is from ${formatSchoolYear(district.year!)}.`)}
          {stateTax && market !== null && ` Market values use the state's ${reportYear - 1} ratios of assessed to market value, its latest.`}
          {' '}Tax rates are from the NH Department of Revenue Administration{known ? ', and spending is from the NH Department of Education' : ''}.
        </Typography>
        {districts.some(district => district.spending) && (
          <Box component="ul" sx={{ listStyle: 'none', p: 0, mt: 2, mb: 0 }}>
            {districts.filter(district => district.spending).map(district => (
              <li key={district.district_id}>
                <Link component={RouterLink} to={financialsPath(district.district_id)}>See {districtTitle(district.name)}&apos;s Financials</Link>
              </li>
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default TaxResults;
