import React, { useMemo } from 'react';
import { Box, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { visuallyHidden } from '@/components/ds';
import { ChartHeader } from '@/features/state/components/chartText';
import { CONTEXT_COLOR } from '@/features/state/components/TrendChart';
import { formatCompactDollars, formatSchoolYear, niceAxis } from '@/features/state/utils/stateMetrics';
import { shortYear } from '@/features/state/utils/phrases';
import { series } from '@/theme/tokens';
import { formatCompactNumber } from '@/utils/formatting';

// The district's fund balance by year as stacked columns: the general fund's, the trust and agency funds'
// (the trusts voters set up, which grow as they put money in), and the other funds' together. A column's
// height is what's left in all its funds on June 30. A fund in deficit goes below zero. The balance sheet's
// year is highlighted, a band behind its column and its label in bold; clicking another year shows that
// year's balance sheet. With Adjust For Inflation, the years come restated in the site's fiscal year's
// dollars (the page's title says so).

export type FundGroupKey = 'general' | 'trust' | 'other';

/** The chart's groups of funds, in its order, by fund name: the general fund, the trust and agency funds, then the rest */
export const FUND_GROUPS: { key: FundGroupKey; name: string; phoneName: string; color: string }[] = [
  { key: 'general', name: 'General Fund', phoneName: 'General', color: series[0] },
  { key: 'trust', name: 'Trust and Agency Funds', phoneName: 'Trust + Agency', color: series[1] },
  { key: 'other', name: 'Other Funds', phoneName: 'Other', color: CONTEXT_COLOR },
];
export const fundGroup = (fund: string): FundGroupKey =>
  (FUND_GROUPS.find(group => group.key !== 'other' && group.name === fund)?.key ?? 'other');

/** A year's fund balance by group */
export type FundBalanceYear = { year: number } & Record<FundGroupKey, number>;

const total = (row: FundBalanceYear) => row.general + row.trust + row.other;

const FundBalanceTooltip = ({ active, payload, groups }: any) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as FundBalanceYear;
  const line = (color: string, name: string, value: number, bold = false) => (
    <Box key={name} sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
      <Box sx={{ width: 10, height: 10, borderRadius: 0.5, backgroundColor: color, flexShrink: 0 }} />
      <Typography variant="body2" sx={{ fontWeight: bold ? 600 : 400 }}>{name}: {formatCompactNumber(value)}</Typography>
    </Box>
  );
  return (
    <Box sx={{ backgroundColor: 'background.paper', p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, boxShadow: 1 }}>
      <Typography variant="subtitle2" gutterBottom>June 30, {row.year}</Typography>
      {[...(groups as typeof FUND_GROUPS)].reverse().map(group => line(group.color, group.name, row[group.key]))}
      {line('transparent', 'All Funds', total(row), true)}
    </Box>
  );
};

interface FundBalanceChartProps {
  /** By year, oldest first: restated in the site's fiscal year's dollars with Adjust For Inflation */
  rows: FundBalanceYear[];
  /** The balance sheet's year, highlighted */
  selectedYear: number;
  /** Shows a year's balance sheet */
  onSelectYear: (year: number) => void;
}

const FundBalanceChart: React.FC<FundBalanceChartProps> = ({ rows, selectedYear, onSelectYear }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const animate = !useMediaQuery('(prefers-reduced-motion: reduce)');
  const data = useMemo(() => rows.map(row => ({ ...row, label: shortYear(row.year) })), [rows]);
  // The groups with any balance in any year: most districts' other funds have none
  const groups = useMemo(() => FUND_GROUPS.filter(group => rows.some(row => row[group.key] !== 0)), [rows]);

  // Positive groups stack up from zero, a deficit down from it
  const axis = useMemo(() => {
    const highs = rows.map(row => FUND_GROUPS.reduce((sum, group) => sum + Math.max(0, row[group.key]), 0));
    const lows = rows.map(row => FUND_GROUPS.reduce((sum, group) => sum + Math.min(0, row[group.key]), 0));
    return niceAxis(Math.min(0, ...lows), Math.max(0, ...highs), 'zero');
  }, [rows]);

  const first = rows[0];
  const last = rows[rows.length - 1];
  const summary = first && last
    ? `Stacked column chart of fund balance on June 30 of each year, ${formatSchoolYear(first.year)} to ${formatSchoolYear(last.year)}: the general fund, the trust and agency funds, and the other funds. ${formatSchoolYear(first.year)}: ${formatCompactNumber(total(first))}, ${formatCompactNumber(first.trust)} of it in trust and agency funds. ${formatSchoolYear(last.year)}: ${formatCompactNumber(total(last))}, ${formatCompactNumber(last.trust)} of it in trust and agency funds.`
    : 'No data.';

  const axisTick = { fontSize: 12, fill: theme.palette.text.secondary };
  const selected = shortYear(selectedYear);
  const YearTick = ({ x, y, payload }: { x: number; y: number; payload: { value: string } }) => {
    const chosen = payload.value === selected;
    return (
      <text x={x} y={y + 12} textAnchor="middle" fontSize={12} fontWeight={chosen ? 700 : 400} fill={chosen ? theme.palette.text.primary : theme.palette.text.secondary}>
        {payload.value}
      </text>
    );
  };
  const choose = (state: { activeLabel?: string } | null) => {
    const row = data.find(entry => entry.label === state?.activeLabel);
    if (row) onSelectYear(row.year);
  };

  return (
    <Box component="figure" sx={{ m: 0 }} aria-labelledby="fund-balance-chart-title">
      <ChartHeader
        titleId="fund-balance-chart-title"
        title="Fund Balance by Year"
      />
      <Box component="ul" aria-hidden sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 2, rowGap: 0.5, listStyle: 'none', p: 0, m: 0, mb: 1 }}>
        {groups.map(group => (
          <Box component="li" key={group.key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 16, height: 10, borderRadius: 0.5, backgroundColor: group.color, flexShrink: 0 }} />
            <Typography variant="body2">{isMobile ? group.phoneName : group.name}</Typography>
          </Box>
        ))}
      </Box>
      <Typography sx={visuallyHidden}>{summary}</Typography>
      <Box aria-hidden sx={{ height: isMobile ? 240 : 300, width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 16, left: isMobile ? 0 : 4, bottom: 4 }} barCategoryGap="22%" stackOffset="sign" onClick={choose} style={{ cursor: 'pointer' }}>
            <CartesianGrid stroke={theme.palette.grey[200]} vertical={false} />
            <XAxis dataKey="label" tick={YearTick} interval={isMobile ? 'preserveStartEnd' : 0} axisLine={{ stroke: theme.palette.grey[300] }} tickLine={false} />
            <YAxis domain={axis.domain} ticks={axis.ticks} tickFormatter={formatCompactDollars} tick={axisTick} axisLine={false} tickLine={false} width={isMobile ? 48 : 60} />
            <Tooltip content={<FundBalanceTooltip groups={groups} />} cursor={{ fill: theme.palette.grey[100] }} />
            <ReferenceArea x1={selected} x2={selected} fill={theme.palette.primary.main} fillOpacity={0.1} strokeOpacity={0} />
            {groups.map(group => (
              <Bar
                key={group.key}
                dataKey={group.key}
                name={group.name}
                stackId="balance"
                fill={group.color}
                // A thin gap between the groups
                stroke={theme.palette.background.paper}
                strokeWidth={1}
                maxBarSize={56}
                isAnimationActive={animate}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  );
};

export default FundBalanceChart;
