import React from 'react';
import { Box, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { READING_WIDTH, series, type } from '@/theme/tokens';
import { visuallyHidden } from '@/components/ds';
import { describeChange, formatDollars, percentChange } from '@/features/state/utils/stateMetrics';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { BillYear } from '../utils/taxDollars';

const PARTS = [
  { key: 'schools', name: 'Schools', color: series[0] },
  { key: 'town', name: 'Town', color: series[1] },
  { key: 'county', name: 'County', color: series[2] },
] as const;
// The change in words is over ten years, or since the first year on file
const YEARS = 10;

const BillTooltip = ({ active, payload }: { active?: boolean; payload?: { payload: BillYear }[] }) => {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return (
    <Box sx={{ backgroundColor: 'background.paper', p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, boxShadow: 1 }}>
      <Typography variant="subtitle2">{row.year}: {formatDollars(row.total)}</Typography>
      {PARTS.map(part => <Typography key={part.key} variant="body2">{part.name}: {formatDollars(row[part.key])}</Typography>)}
    </Box>
  );
};

/** The same home's bill each year, in a column split by who got it, with the change over ten years in words */
const BillHistoryChart: React.FC<{ history: BillYear[] }> = ({ history }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const animate = !useMediaQuery('(prefers-reduced-motion: reduce)');
  const last = history[history.length - 1];
  const first = history.find(row => row.year >= last.year - YEARS)!;
  const change = (now: number, then: number) => describeChange(percentChange(now, then) ?? 0);
  const real = percentChange(last.total, calculateInflationAdjustedAmount(first.total, first.year, last.year)) ?? 0;
  const tick = { fontSize: 12, fill: theme.palette.text.secondary };
  return (
    <Box component="section" aria-labelledby="bill-history-title">
      <Typography id="bill-history-title" component="h2" sx={{ ...type.sectionTitle, mb: 1 }}>This Home&apos;s Property Tax by Year</Typography>
      <Typography sx={{ mb: 1.5, maxWidth: READING_WIDTH }}>
        The bill is {change(last.total, first.total)} since {first.year}, from {formatDollars(first.total)} to {formatDollars(last.total)}. After inflation, it&apos;s{' '}
        {describeChange(real)}. The schools&apos; part is {change(last.schools, first.schools)}, the town&apos;s is {change(last.town, first.town)} and the county&apos;s is {change(last.county, first.county)}.
      </Typography>
      <Typography sx={visuallyHidden}>
        {`Stacked column chart of the bill's parts. ${history.map(row => `${row.year}: schools ${formatDollars(row.schools)}, town ${formatDollars(row.town)}, county ${formatDollars(row.county)}`).join('. ')}.`}
      </Typography>
      <Box component="ul" aria-hidden sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, listStyle: 'none', p: 0, m: 0, mb: 1 }}>
        {PARTS.map(part => (
          <Box component="li" key={part.key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 16, height: 10, borderRadius: 0.5, backgroundColor: part.color, flexShrink: 0 }} />
            <Typography variant="body2">{part.name}</Typography>
          </Box>
        ))}
      </Box>
      <Box aria-hidden sx={{ height: isMobile ? 220 : 260, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={history} margin={{ top: 8, right: 8, left: isMobile ? 0 : 4, bottom: 4 }} barCategoryGap="22%">
            <CartesianGrid stroke={theme.palette.grey[200]} vertical={false} />
            <XAxis dataKey="year" tick={tick} interval={isMobile ? 'preserveStartEnd' : 0} axisLine={{ stroke: theme.palette.grey[300] }} tickLine={false} />
            <YAxis tickFormatter={value => formatDollars(value)} tick={tick} axisLine={false} tickLine={false} width={isMobile ? 52 : 60} />
            <Tooltip content={<BillTooltip />} cursor={{ fill: theme.palette.grey[100] }} />
            {PARTS.map(part => (
              <Bar key={part.key} dataKey={part.key} name={part.name} stackId="bill" fill={part.color} stroke={theme.palette.background.paper} strokeWidth={1} maxBarSize={56} isAnimationActive={animate} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, maxWidth: READING_WIDTH }}>
        When a town revalues its property, this assumes your home&apos;s value changed as much as the town&apos;s did. Many homes&apos; didn&apos;t, so your own past bills may
        have been different.
      </Typography>
    </Box>
  );
};

export default BillHistoryChart;
