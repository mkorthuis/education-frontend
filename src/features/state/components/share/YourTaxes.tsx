import React from 'react';
import {
  Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { color, radius } from '@/theme/tokens';
import {
  groupShares, rentChange, ShareAssumptions, SMALL_REVENUE, SourceResult, StatewideResult, TownResult,
} from '../../utils/stateShareModel';
import { titleCase } from '../../utils/labels';
import { formatDollars, formatDollarsInWords, formatSignedDollars } from '../../utils/stateMetrics';
import { formatRate } from './RevenueSources';
import { HousingChoice, parseAmount } from './ShareControls';
import { visuallyHidden } from '../chartText';
import { useElementWidth } from '../../hooks/useElementWidth';

// The results column's answer to "what happens to me?": the household's taxes first, then its property tax,
// then its state taxes.

const amount = (text: string) => parseAmount(text) ?? 0;
const dollars = (value: number) => formatDollars(Math.abs(Math.round(value)));
// Changes under $5 a year are rounding, not a change
const SAME = 5;
const inkFor = (value: number) => (value <= -SAME ? color.good : value >= SAME ? color.bad : color.neutral);
// Why a town whose school tax doesn't change overall can still cost a home a little more
const SWEPT_TIP = 'The statewide education property tax (SWEPT): one rate in every town, set by the state. Unlike the local school tax, it isn\u2019t charged on utility property such as power lines and substations, so as it replaces local school tax, utilities pay less and homes and businesses slightly more.';

/** One household's figures under one way of paying */
export const householdFigures = (
  result: TownResult, statewide: StatewideResult, assumptions: ShareAssumptions, stateTaxes: boolean, home: HousingChoice,
) => {
  const renting = home.housing === 'rent';
  const assessed = amount(home.homeValue);
  const rent = amount(home.rent);
  const income = amount(home.income);
  const rentPerMonth = rentChange(result, assumptions, rent) ?? 0;
  // A home's property tax change by the school lines of its bill, each rounded so the lines add up to the whole;
  // the town and county lines change only where a town returns SWEPT it doesn't need, and then show as one line
  const line = (before: number | null, after: number | null) => Math.round((assessed * ((after ?? 0) - (before ?? 0))) / 1000);
  const townReturned = line(result.town.municipal_rate, result.municipalRateAfter);
  const countyReturned = line(result.town.county_rate, result.countyRateAfter);
  const lines = [
    { label: 'Local School Property Tax', value: line(result.localRateBefore, result.localRateAfter) },
    { label: 'Statewide School Property Tax', value: line(result.stateRateBefore, result.stateRateAfter), tip: SWEPT_TIP },
    ...(townReturned + countyReturned !== 0
      ? [{ label: `${countyReturned !== 0 ? 'Town and County Tax' : 'Town Tax'} (SWEPT Returned)`, value: townReturned + countyReturned }]
      : []),
  ];
  // Each kind of state tax, rounded as the state taxes section lists it
  const stateLines = stateTaxes
    ? groupShares(statewide.residentTaxes, income).map(group => ({ label: group.label, tip: group.tip, value: Math.round(group.amount) }))
    : [];
  const property = renting ? Math.round(rentPerMonth * 12) : lines.reduce((sum, entry) => sum + entry.value, 0);
  return { renting, assessed, rent, income, lines, property, stateLines, overall: property + stateLines.reduce((sum, entry) => sum + entry.value, 0) };
};

/** A details section's heading: small, in bold */
const Heading: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => (
  <Typography id={id} component="h2" sx={{ fontSize: '1rem', fontWeight: 600, mb: 1 }}>{children}</Typography>
);

/** A label that explains itself on hover, keyboard focus or tap */
export const Explained: React.FC<{ label: string; tip?: string; strong?: boolean }> = ({ label, tip, strong }) => (
  <Typography variant="body2" sx={{ fontWeight: strong ? 600 : 400 }}>
    {tip ? (
      <Tooltip title={<Typography variant="body2" sx={{ p: 0.5 }}>{tip}</Typography>} arrow enterTouchDelay={0} leaveTouchDelay={6000} slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}>
        <Box component="span" tabIndex={0} sx={{ borderBottom: `1px dotted ${color.textMuted}`, cursor: 'help' }}>{label}</Box>
      </Tooltip>
    ) : label}
  </Typography>
);

/**
 * A waterfall: each change a bar that starts where the one before it ended, savings in green and increases in
 * red, then the overall change as a bar from zero. Where it's narrow, the figures alone.
 */
const Waterfall: React.FC<{ steps: { label: string; value: number; tip?: string }[]; total: number }> = ({ steps, total }) => {
  // The bars only where there's room for them beside the labels and figures
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const bars = width >= 520;
  let running = 0;
  const spans = steps.map(step => {
    const from = running;
    running += step.value;
    return { ...step, from, to: running };
  });
  const ends = [0, ...spans.flatMap(span => [span.from, span.to]), total];
  const low = Math.min(...ends);
  const high = Math.max(...ends);
  const range = high - low || 1;
  const at = (value: number) => (100 * (value - low)) / range;
  const row = (key: string, label: string, value: number, from: number, to: number, strong = false, tip?: string) => (
    <Box key={key} sx={{ display: 'grid', gridTemplateColumns: bars ? `${width >= 700 ? 260 : 200}px minmax(0, 1fr) 130px` : 'minmax(0, 1fr) auto', alignItems: 'center', columnGap: 2, py: 0.75, borderTop: strong ? `1px solid ${color.rule}` : undefined }}>
      <Explained label={label} tip={tip} strong={strong} />
      <Box sx={{ position: 'relative', height: 14, display: bars ? 'block' : 'none' }} aria-hidden>
        <Box sx={{ position: 'absolute', left: `${at(0)}%`, top: -4, bottom: -4, width: '1px', backgroundColor: color.textMuted }} />
        {Math.abs(value) >= SAME && (
          <Box sx={{
            position: 'absolute', top: 0, bottom: 0, borderRadius: '3px', backgroundColor: inkFor(value),
            left: `${at(Math.min(from, to))}%`, width: `max(${Math.abs(at(to) - at(from))}%, 2px)`,
          }} />
        )}
      </Box>
      <Typography sx={{ fontWeight: 600, color: inkFor(value), textAlign: 'right', fontSize: strong ? '1.0625rem' : '0.9375rem', whiteSpace: 'nowrap' }}>
        {Math.abs(value) < SAME ? (Math.round(value) === 0 ? 'No change' : 'About the same') : `${dollars(value)} ${value < 0 ? 'less' : 'more'}`}
      </Typography>
    </Box>
  );
  return (
    <Box ref={ref}>
      {spans.map(span => row(span.label, span.label, span.value, span.from, span.to, false, span.tip))}
      {row('overall', 'Overall', total, 0, total, true)}
    </Box>
  );
};

interface SummaryProps {
  result: TownResult;
  statewide: StatewideResult;
  assumptions: ShareAssumptions;
  stateTaxes: boolean;
  home: HousingChoice;
}

/** The answer: how much more or less the household would pay a year, and what makes it up */
export const YourTaxes: React.FC<SummaryProps> = ({ result, statewide, assumptions, stateTaxes, home }) => {
  const mine = householdFigures(result, statewide, assumptions, stateTaxes, home);
  // The school lines of the property tax bill (or the rent), then each kind of state tax
  const steps = [
    ...(mine.renting ? [{ label: 'Rent', value: mine.property }] : mine.lines),
    ...mine.stateLines,
  ];

  return (
    <Box component="section" aria-labelledby="your-taxes-title" sx={{ mb: 5 }}>
      <Box sx={{ p: { xs: 2, sm: 3 }, borderRadius: radius.card, border: `1px solid ${color.border}` }}>
        <Typography id="your-taxes-title" component="h2" sx={{ fontSize: { xs: '1.625rem', sm: '2.5rem' }, fontWeight: 600, lineHeight: 1.2, color: inkFor(mine.overall) }}>
          {`You Pay ${Math.abs(mine.overall) < SAME ? 'About the Same' : `${dollars(mine.overall)} ${mine.overall < 0 ? 'Less' : 'More'} a Year`}`}
        </Typography>
        {/* A renter's figure rests on how much of the property tax change the landlord passes on */}
        {mine.renting && (
          <Typography variant="body2" color="text.secondary">
            {`If your landlord passes on ${assumptions.rentPassThroughPct}% of the property tax change`}
          </Typography>
        )}
        <Box sx={{ mt: 2 }}>
          <Waterfall steps={steps} total={mine.overall} />
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, fontStyle: 'italic', textAlign: 'right' }}>
          {mine.renting
            ? `Renting in ${result.town.name} at ${formatDollars(mine.rent)} a month, household income ${formatDollars(mine.income)}`
            : `A home in ${result.town.name} assessed at ${formatDollars(mine.assessed)}, household income ${formatDollars(mine.income)}`}
        </Typography>
      </Box>

    </Box>
  );
};

interface PropertyTaxProps {
  result: TownResult;
  home: HousingChoice;
  taxYear: number;
}

/** The town's tax rates today and new, and for an owner, the tax on each line of the bill and its change */
export const YourPropertyTax: React.FC<PropertyTaxProps> = ({ result, home, taxYear }) => {
  const town = result.town;
  const renting = home.housing === 'rent';
  const assessed = amount(home.homeValue);
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));
  const rate = (value: number | null) => (value === null ? '—' : `$${value.toFixed(2)}`);
  // An owner's tax a year on each line at the new rates, and its change, each rounded; the total is the lines' sum
  const yearly = (value: number | null) => Math.round((assessed * (value ?? 0)) / 1000);
  const lines = [
    { label: isPhone ? 'Town' : 'Town (Municipal)', before: town.municipal_rate, after: result.municipalRateAfter },
    { label: 'County', before: town.county_rate, after: result.countyRateAfter },
    { label: 'Local School', before: result.localRateBefore, after: result.localRateAfter },
    { label: 'Statewide School', before: result.stateRateBefore, after: result.stateRateAfter },
  ].map(row => ({ ...row, tax: yearly(row.after), change: yearly(row.after) - yearly(row.before) }));
  const totalLine = {
    label: 'Total', before: result.totalRateBefore, after: result.totalRateAfter,
    tax: lines.reduce((sum, row) => sum + row.tax, 0),
    change: lines.reduce((sum, row) => sum + row.change, 0),
  };

  return (
    <Box component="section" aria-labelledby="property-tax-title" sx={{ mb: 5 }}>
      <Heading id="property-tax-title">Property Tax Details</Heading>
      {result.surplus > 0.5 && (
        <Typography variant="body1" sx={{ mb: 2 }}>
          {`${town.name}'s statewide property tax alone would raise ${formatDollarsInWords(result.surplus)} more than its schools now get from all property taxes. No law says what a town would do with it; this page assumes ${town.name} returns it to its taxpayers by lowering its town tax`}
          {result.refundCounty > 0.5 ? ' and, once that reaches zero, the county tax it raises' : ''}
          {result.surplusKept > 0.5 ? `. The last ${formatDollarsInWords(result.surplusKept)} is more than both, so it would keep that.` : '.'}
        </Typography>
      )}
      <Box>
        {/* Phones leave out the table's taxes column, so the total goes in a sentence */}
        {isPhone && !renting && (
          <Typography variant="body2" sx={{ mb: 1 }}>
            {totalLine.change === 0
              ? `Your property taxes would stay at ${formatDollars(totalLine.tax)} a year.`
              : `Your property taxes would ${totalLine.change < 0 ? 'decrease' : 'increase'} by ${dollars(totalLine.change)}, from ${formatDollars(totalLine.tax - totalLine.change)} to ${formatDollars(totalLine.tax)} a year.`}
          </Typography>
        )}
        <TableContainer>
          <Table
            size="small"
            aria-label={`${town.name} tax rates per $1,000 of assessed value, ${taxYear} and new${renting ? '' : ', your taxes a year at the new rates, and the change'}`}
            sx={{ '& .MuiTableCell-root': { px: { xs: 1, sm: 2 } } }}
          >
            <TableHead>
              <TableRow>
                <TableCell><Box component="span" sx={visuallyHidden}>Tax</Box></TableCell>
                <TableCell align="right">{taxYear}</TableCell>
                <TableCell align="right">New</TableCell>
                {!renting && !isPhone && <TableCell align="right">Your Taxes</TableCell>}
                {!renting && <TableCell align="right">Change</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {[...lines, totalLine].map(row => {
                const total = row === totalLine;
                return (
                  <TableRow key={row.label}>
                    <TableCell component="th" scope="row" sx={{ fontWeight: total ? 600 : 400 }}>{row.label}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: total ? 600 : 400 }}>{rate(row.before)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: total ? 600 : 400 }}>{rate(row.after)}</TableCell>
                    {!renting && !isPhone && <TableCell align="right" sx={{ fontWeight: total ? 600 : 400 }}>{formatDollars(row.tax)}</TableCell>}
                    {!renting && (
                      <TableCell align="right" sx={{ fontWeight: total ? 600 : 500, color: inkFor(row.change), whiteSpace: 'nowrap' }}>
                        {formatSignedDollars(row.change, 'No change')}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Box>
  );
};

interface StateTaxProps {
  statewide: StatewideResult;
  sources: SourceResult[];
  home: HousingChoice;
}

/** The household's share of the higher state taxes, by kind of tax, and the rates the state would need */
export const YourStateTaxes: React.FC<StateTaxProps> = ({ statewide, sources, home }) => {
  const income = amount(home.income);
  const groups = groupShares(statewide.residentTaxes, income).map(group => ({ ...group, amount: Math.round(group.amount) }));
  const total = groups.reduce((sum, group) => sum + group.amount, 0);
  const changes = sources
    .filter(result => result.source.kind === 'rate' && result.newRate !== null && result.source.rate !== null && result.extraRevenue >= SMALL_REVENUE)
    .sort((a, b) => b.extraRevenue - a.extraRevenue);

  return (
    <Box component="section" aria-labelledby="state-taxes-title" sx={{ mb: 5 }}>
      <Heading id="state-taxes-title">Addl. State Tax Details</Heading>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 3 }}>
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontStyle: 'italic' }}>
            Your household's share at a {formatDollars(income)} income.
          </Typography>
          {groups.map(group => (
            <Box key={group.key} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, borderBottom: `1px solid ${color.border}` }}>
              <Typography variant="body2">{group.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 500, color: inkFor(group.amount) }}>{formatSignedDollars(group.amount)}</Typography>
            </Box>
          ))}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, borderBottom: `1px solid ${color.border}` }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>Total</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, color: inkFor(total) }}>{formatSignedDollars(total)}</Typography>
          </Box>
        </Box>
        {/* The rates only on wide screens */}
        <Box sx={{ display: { xs: 'none', md: 'block' } }}>
          <Typography variant="body2" sx={{ fontStyle: 'italic', mb: 0.5 }}>The Rates the State Would Need</Typography>
          {changes.map(result => (
            <Box key={result.source.code} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, borderBottom: `1px solid ${color.border}` }}>
              <Typography variant="body2">{titleCase(result.source.name)}</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                {formatRate(result.source.rate as number, result.source.rate_unit)} → <Box component="span" sx={{ fontWeight: 600 }}>{formatRate(result.newRate as number, result.source.rate_unit)}</Box>
              </Typography>
            </Box>
          ))}
          {/* What the existing taxes can't raise within their limits, as a line of its own */}
          {statewide.unfunded > SMALL_REVENUE && (
            <>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, borderBottom: `1px solid ${color.border}` }}>
                <Typography variant="body2">New Tax</Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatDollarsInWords(statewide.unfunded)} a year</Typography>
              </Box>
              <Typography variant="body2" sx={{ mt: 1, fontStyle: 'italic' }}>
                Existing taxes can't reasonably absorb additional increases. New tax needed.
              </Typography>
            </>
          )}
        </Box>
      </Box>
    </Box>
  );
};
