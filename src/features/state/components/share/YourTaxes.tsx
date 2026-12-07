import React, { useState } from 'react';
import {
  Box, Button, Collapse, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography, useMediaQuery,
  useTheme,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { color, radius } from '@/theme/tokens';
import {
  groupedTaxes, rentChange, ShareAssumptions, SourceResult,
  StatewideResult, TownResult,
} from '../../utils/stateShareModel';
import { householdShare } from '../../utils/stateShareIncidence';
import { titleCase } from '../../utils/labels';
import { formatDollars, formatDollarsInWords } from '../../utils/stateMetrics';
import { formatRate } from './RevenueSources';
import { HousingChoice } from './ShareControls';
import { visuallyHidden } from '../chartText';
import { useElementWidth } from '../../hooks/useElementWidth';

// The results column's answer to "what happens to me?": the household's taxes first, then its property tax,
// then its state taxes. Details that only some visitors want sit behind a "See ..." button.

const digits = (text: string) => Number(text.replace(/[^0-9]/g, '')) || 0;
const dollars = (value: number) => formatDollars(Math.abs(Math.round(value)));
// Changes under $5 a year are rounding, not a change
const SAME = 5;
const inkFor = (value: number) => (value <= -SAME ? color.good : value >= SAME ? color.bad : color.neutral);
/** A change with its sign: +$80, \u2212$12, or $0 */
const signedDollars = (value: number) => (Math.round(value) === 0 ? '$0' : `${value > 0 ? '+' : '\u2212'}${dollars(value)}`);

/** One household's figures under one way of paying */
export const householdFigures = (
  result: TownResult, statewide: StatewideResult, assumptions: ShareAssumptions, stateTaxes: boolean, home: HousingChoice,
) => {
  const renting = home.housing === 'rent';
  const assessed = digits(home.homeValue);
  const rent = digits(home.rent);
  const income = digits(home.income);
  const rentPerMonth = rentChange(result, assumptions, rent) ?? 0;
  // A home's property tax change by the school lines of its bill, each rounded so the lines add up to the whole;
  // the town and county lines change only where a town returns SWEPT it doesn't need, and then show as one line
  const line = (before: number | null, after: number | null) => Math.round((assessed * ((after ?? 0) - (before ?? 0))) / 1000);
  const townReturned = line(result.town.municipal_rate, result.municipalRateAfter);
  const countyReturned = line(result.town.county_rate, result.countyRateAfter);
  const lines = [
    { label: 'Local School Property Tax', value: line(result.localRateBefore, result.localRateAfter) },
    { label: 'Statewide School Property Tax', value: line(result.stateRateBefore, result.stateRateAfter) },
    ...(townReturned + countyReturned !== 0
      ? [{ label: `${countyReturned !== 0 ? 'Town and County Tax' : 'Town Tax'} (SWEPT Returned)`, value: townReturned + countyReturned }]
      : []),
  ];
  const property = renting ? Math.round(rentPerMonth * 12) : lines.reduce((sum, entry) => sum + entry.value, 0);
  // Each kind of state tax, rounded as the state taxes section lists it, so the two agree
  const stateLines = stateTaxes
    ? groupedTaxes(statewide.residentTaxes).map(group => ({
        label: group.label, tip: GROUP_TIPS[group.key], value: Math.round(householdShare(statewide.residentTaxes.distribution, group.parts, income)),
      }))
    : [];
  const state = stateLines.reduce((sum, entry) => sum + entry.value, 0);
  return {
    renting, assessed, rent, income, rentPerMonth, lines, property, stateLines, state, overall: property + state,
  };
};

/** A section's heading; a small one, in bold, for details under a larger section */
const Heading: React.FC<{ id: string; small?: boolean; children: React.ReactNode }> = ({ id, small, children }) => (
  <Typography
    id={id}
    component="h2"
    sx={small ? { fontSize: '1rem', fontWeight: 600, mb: 1 } : { fontSize: { xs: '1.25rem', sm: '1.375rem' }, fontWeight: 500, mb: 1.5 }}
  >
    {children}
  </Typography>
);

/** A button that opens details under it */
export const Disclosure: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => {
  const [open, setOpen] = useState(false);
  return (
    <Box sx={{ mt: 1.5 }}>
      <Button
        onClick={() => setOpen(current => !current)}
        aria-expanded={open}
        endIcon={<ExpandMoreIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />}
        sx={{ textTransform: 'none', px: 0, fontWeight: 500 }}
      >
        {label}
      </Button>
      <Collapse in={open} unmountOnExit>
        <Box sx={{ pt: 1.5 }}>{children}</Box>
      </Collapse>
    </Box>
  );
};

/**
 * A waterfall: each change a bar that starts where the one before it ended, savings in green and increases in
 * red, then the overall change as a bar from zero. Where it's narrow, the figures alone.
 */
/** What each kind of state tax is, and who pays it */
export const GROUP_TIPS: Record<string, string> = {
  business: 'The business profits tax and the business enterprise tax. Part falls on business owners; part on workers, through lower pay; and part on customers and landowners.',
  sin: 'The tobacco and beer taxes, Liquor Commission profits, the Lottery and charitable gaming. They take a larger share of smaller incomes.',
  other: 'The meals and rooms tax, the real estate transfer tax, and the taxes on insurance premiums, phone and internet service, and utility property.',
  new: 'What the existing taxes can\u2019t raise within their limits. It\u2019s charged to households in proportion to income, like a flat income tax.',
};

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
  statewide: StatewideResult;
  assumptions: ShareAssumptions;
  home: HousingChoice;
  taxYear: number;
}

/** The household's property tax, or rent, today and with the change; why the town comes out as it does; its rates */
export const YourPropertyTax: React.FC<PropertyTaxProps> = ({ result, statewide, assumptions, home, taxYear }) => {
  const town = result.town;
  const mine = householdFigures(result, statewide, assumptions, false, home);
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));
  const rows = [
    { label: isPhone ? 'Town' : 'Town (Municipal)', before: town.municipal_rate, after: result.municipalRateAfter },
    { label: 'County', before: town.county_rate, after: result.countyRateAfter },
    { label: 'Local School', before: result.localRateBefore, after: result.localRateAfter },
    { label: 'Statewide School', before: result.stateRateBefore, after: result.stateRateAfter },
    { label: 'Total', before: result.totalRateBefore, after: result.totalRateAfter },
  ];
  const rate = (value: number | null) => (value === null ? '—' : `$${value.toFixed(2)}`);
  // An owner's tax a year on each line at the new rates, and its change, each rounded; the total is the lines' sum
  const yearly = (value: number | null) => Math.round((mine.assessed * (value ?? 0)) / 1000);
  const lines = rows.slice(0, -1).map(row => ({ ...row, tax: yearly(row.after), change: yearly(row.after) - yearly(row.before) }));
  const bill = [...lines, {
    ...rows[rows.length - 1],
    tax: lines.reduce((sum, row) => sum + row.tax, 0),
    change: lines.reduce((sum, row) => sum + row.change, 0),
  }];
  const totalLine = bill[bill.length - 1];

  return (
    <Box component="section" aria-labelledby="property-tax-title" sx={{ mb: 5 }}>
      <Heading id="property-tax-title" small>Property Tax Details</Heading>
      {result.surplus > 0.5 && (
        <Typography variant="body1" sx={{ mb: 2 }}>
          {`${town.name}'s statewide property tax alone would raise ${formatDollarsInWords(result.surplus)} more than its schools now get from all property taxes. No law says what a town would do with it; this page assumes ${town.name} returns it to its taxpayers by lowering its town tax`}
          {result.refundCounty > 0.5 ? ' and, once that reaches zero, the county tax it raises' : ''}
          {result.surplusKept > 0.5 ? `. The last ${formatDollarsInWords(result.surplusKept)} is more than both, so it would keep that.` : '.'}
        </Typography>
      )}
      <Box>
        {/* Phones leave out the table's taxes column, so the total goes in a sentence */}
        {isPhone && !mine.renting && (
          <Typography variant="body2" sx={{ mb: 1 }}>
            {totalLine.change === 0
              ? `Your property taxes would stay at ${formatDollars(totalLine.tax)} a year.`
              : `Your property taxes would ${totalLine.change < 0 ? 'decrease' : 'increase'} by ${dollars(totalLine.change)}, from ${formatDollars(totalLine.tax - totalLine.change)} to ${formatDollars(totalLine.tax)} a year.`}
          </Typography>
        )}
        <TableContainer>
          <Table
            size="small"
            aria-label={`${town.name} tax rates per $1,000 of assessed value, ${taxYear} and new${mine.renting ? '' : ', your taxes a year at the new rates, and the change'}`}
            sx={{ '& .MuiTableCell-root': { px: { xs: 1, sm: 2 } } }}
          >
            <TableHead>
              <TableRow>
                <TableCell><Box component="span" sx={visuallyHidden}>Tax</Box></TableCell>
                <TableCell align="right">{taxYear}</TableCell>
                <TableCell align="right">New</TableCell>
                {!mine.renting && !isPhone && <TableCell align="right">Your Taxes</TableCell>}
                {!mine.renting && <TableCell align="right">Change</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {bill.map(row => {
                const total = row.label === 'Total';
                return (
                  <TableRow key={row.label}>
                    <TableCell component="th" scope="row" sx={{ fontWeight: total ? 600 : 400 }}>{row.label}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: total ? 600 : 400 }}>{rate(row.before)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: total ? 600 : 400 }}>{rate(row.after)}</TableCell>
                    {!mine.renting && !isPhone && <TableCell align="right" sx={{ fontWeight: total ? 600 : 400 }}>{formatDollars(row.tax)}</TableCell>}
                    {!mine.renting && (
                      <TableCell align="right" sx={{ fontWeight: total ? 600 : 500, color: inkFor(row.change), whiteSpace: 'nowrap' }}>
                        {row.change === 0 ? 'No change' : `${row.change > 0 ? '+' : '\u2212'}${dollars(row.change)}`}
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
  children?: React.ReactNode;
}

/** The household's share of the higher state taxes, by kind of tax, and the rates the state would need */
export const YourStateTaxes: React.FC<StateTaxProps> = ({ statewide, sources, home, children }) => {
  const income = digits(home.income);
  const groups = groupedTaxes(statewide.residentTaxes).map(group => ({
    ...group, amount: Math.round(householdShare(statewide.residentTaxes.distribution, group.parts, income)),
  }));
  const total = groups.reduce((sum, group) => sum + group.amount, 0);
  const changes = sources
    .filter(result => result.source.kind === 'rate' && result.newRate !== null && result.source.rate !== null && result.extraRevenue >= 5e4)
    .sort((a, b) => b.extraRevenue - a.extraRevenue);

  return (
    <Box component="section" aria-labelledby="state-taxes-title" sx={{ mb: 5 }}>
      <Heading id="state-taxes-title" small>Addl. State Tax Details</Heading>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 3 }}>
        <Box>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1, fontStyle: 'italic' }}>
            Your household's share at a {formatDollars(income)} income.
          </Typography>
          {groups.map(group => (
            <Box key={group.key} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, borderBottom: `1px solid ${color.border}` }}>
              <Typography variant="body2">{group.label}</Typography>
              <Typography variant="body2" sx={{ fontWeight: 500, color: inkFor(group.amount) }}>{signedDollars(group.amount)}</Typography>
            </Box>
          ))}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5, borderBottom: `1px solid ${color.border}` }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>Total</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, color: inkFor(total) }}>{signedDollars(total)}</Typography>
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
          {statewide.unfunded > 5e5 && (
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
      {children && <Disclosure label="See every source">{children}</Disclosure>}
    </Box>
  );
};
