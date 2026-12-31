import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Link, Tooltip, Typography } from '@mui/material';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { color, READING_WIDTH, series, type } from '@/theme/tokens';
import { districtTitle, listNames } from '@/features/district/utils/labels';
import { formatDollars, formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { TownTax } from '../hooks/useTownTax';
import { schoolDollars, TaxBill, taxBill } from '../utils/taxDollars';

const financialsPath = (districtId: number) => PAGE_REGISTRY.district.financials.urlPatterns[0].replace(':id', String(districtId)).replace('/:tab?', '');

// A lighter shade of the schools' blue, for the part of their money that the statewide tax raises
const SWEPT_COLOR = '#7fb0ea';

/** The bill as one bar, split by who gets it (the schools' part in two shades, local and statewide), and a line for each */
const BillSplit: React.FC<{ bill: TaxBill }> = ({ bill }) => {
  const parts = [
    { key: 'schools', label: 'Schools', dollars: bill.schools, color: series[0] },
    { key: 'town', label: 'Town', dollars: bill.town, color: series[1] },
    { key: 'county', label: 'County', dollars: bill.county, color: series[2] },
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
            <Typography component="span" variant="body2" color="text.secondary">{Math.round((100 * part.dollars) / bill.total)}%</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

/** What the schools' part pays for: a line for each kind of spending, largest first, with a bar */
const SchoolSpending: React.FC<{ rows: ReturnType<typeof schoolDollars> }> = ({ rows }) => {
  const most = Math.max(...rows.map(row => row.percent));
  return (
    <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {rows.map(row => (
        <Box
          component="li"
          key={row.key}
          sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', sm: '250px minmax(0, 1fr) 72px' }, columnGap: 2, rowGap: 0.5, alignItems: 'center', py: 0.75 }}
        >
          <Tooltip title={<Typography variant="body2" sx={{ p: 0.5 }}>{row.tip}</Typography>} arrow enterTouchDelay={0} leaveTouchDelay={6000} slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}>
            <Box component="span" tabIndex={0} sx={{ justifySelf: 'start', borderBottom: `1px dotted ${color.textMuted}`, cursor: 'help' }}>{row.label}</Box>
          </Tooltip>
          <Box aria-hidden sx={{ gridRow: { xs: 2, sm: 'auto' }, gridColumn: { xs: '1 / -1', sm: 'auto' }, height: { xs: 8, sm: 14 } }}>
            <Box sx={{ height: '100%', width: `max(${(100 * row.percent) / most}%, 2px)`, borderRadius: '3px', backgroundColor: series[0] }} />
          </Box>
          <Typography component="span" sx={{ fontWeight: 600, textAlign: 'right' }}>{row.dollars < 1 ? 'Under $1' : formatDollars(row.dollars)}</Typography>
        </Box>
      ))}
    </Box>
  );
};

/** Where one home's property tax goes: the bill's split, then what the schools' part pays for */
const TaxResults: React.FC<{ data: TownTax; assessed: number }> = ({ data, assessed }) => {
  const { town, districts } = data;
  const bill = taxBill(town.dra!, assessed);
  const schoolYear = formatSchoolYear(town.tax_year + 1);
  const known = districts.length > 0 && districts.every(district => district.spending !== null);
  const rows = known ? schoolDollars(bill.schools, districts.map(district => ({ share: district.share, spending: district.spending! }))) : [];
  // Districts whose report for the year isn't in: their spending is the year before's
  const behind = districts.filter(district => district.year !== null && district.year < town.tax_year + 1);
  const missing = districts.filter(district => district.spending === null);

  return (
    <Box sx={{ display: 'grid', rowGap: 5 }}>
      <Box component="section" aria-labelledby="tax-bill-title">
        <Typography id="tax-bill-title" component="h2" sx={{ ...type.sectionTitle, mb: 1.5 }}>
          Your {town.tax_year} Property Tax: {formatDollars(bill.total)}
        </Typography>
        <BillSplit bill={bill} />
        {bill.stateSchools > 0 && (
          <Typography sx={{ mt: 1.5, maxWidth: READING_WIDTH }}>
            <Box component="span" aria-hidden sx={{ display: 'inline-block', width: 12, height: 12, borderRadius: '2px', backgroundColor: SWEPT_COLOR, mr: 1 }} />
            The schools&apos; part includes {formatDollars(bill.stateSchools)} of Statewide Education Property Tax (SWEPT). The state sets this tax,
            but the money stays in your community: {town.town_name} collects it for its own {districts.length > 1 ? 'school districts' : 'schools'}.
          </Typography>
        )}
      </Box>

      <Box component="section" aria-labelledby="school-spending-title">
        <Typography id="school-spending-title" component="h2" sx={{ ...type.sectionTitle, mb: 1 }}>
          What Your {formatDollars(bill.schools)} for Schools Pays For
        </Typography>
        {districts.length > 1 && (
          <Typography sx={{ mb: 1, maxWidth: READING_WIDTH }}>
            {town.town_name}&apos;s school taxes go to two districts: {listNames(districts.map(district => `${district.name} (${Math.round(100 * district.share)}%)`))}.
          </Typography>
        )}
        {known ? <SchoolSpending rows={rows} /> : (
          <Typography sx={{ maxWidth: READING_WIDTH }}>
            The site has no spending report for {listNames(missing.map(district => districtTitle(district.name)))}, so it can&apos;t show what the schools&apos; part pays for.
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2, maxWidth: READING_WIDTH }}>
          The {town.tax_year} tax rate paid for the {schoolYear} school year.
          {known && ' This assumes each tax dollar is spent like the rest of the school budget, which also gets state aid and other money. School lunches and federal grants are paid for separately, so they aren\'t here.'}
          {behind.map(district => ` ${district.name}'s ${schoolYear} report isn't in yet, so its spending is from ${formatSchoolYear(district.year!)}.`)}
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
