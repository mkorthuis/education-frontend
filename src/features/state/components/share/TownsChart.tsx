import React, { useMemo, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { color, series } from '@/theme/tokens';
import { ABOUT_SAME, homeTaxChange, TownResult, typicalHome, StatewideResult } from '../../utils/stateShareModel';
import { formatDollars } from '../../utils/stateMetrics';
import { useElementWidth } from '../../hooks/useElementWidth';
import { ChartHeader, visuallyHidden } from '../chartText';
import StateTable from '../StateTable';

// Every town's change in the school tax rate on homes, per $1,000 of market value, one bar each, sorted from
// the largest drop to the largest rise. Market value puts towns on one footing: their bills use assessed
// value, which towns set at different shares of market value. Every town's figures are in a table for screen
// readers, after the chart.

export const LESS_COLOR = series[0];
export const MORE_COLOR = series[1];
const SAME_COLOR = color.trend;

const HEIGHT = 260;
const TOP = 28;
const BOTTOM = 24;
const LEFT = 48;

interface TownsChartProps {
  results: TownResult[];
  statewide: StatewideResult;
  selected: number | null;
  onSelect: (townId: number) => void;
  stateTaxes: boolean;
}

interface Row {
  result: TownResult;
  name: string;
  rateChange: number;
  homeChange: number | null;
  stateTax: number | null;
  overall: number | null;
}

const signed = (value: number, digits = 2) =>
  `${value >= 0.005 ? '+' : value <= -0.005 ? '\u2212' : ''}$${Math.abs(value).toFixed(digits)}`;
const signedDollars = (value: number | null) =>
  value === null ? '—' : `${value >= 0.5 ? '+' : value <= -0.5 ? '\u2212' : ''}${formatDollars(Math.abs(Math.round(value)))}`;
const inkOf = (change: number) => (change <= -ABOUT_SAME ? LESS_COLOR : change >= ABOUT_SAME ? MORE_COLOR : SAME_COLOR);

const niceStep = (span: number) => {
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map(m => m * power).find(step => step >= raw) ?? raw;
};

const TownsChart: React.FC<TownsChartProps> = ({ results, statewide, selected, onSelect, stateTaxes }) => {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const rows: Row[] = useMemo(() => results.map(result => {
    const home = typicalHome(result.town);
    const homeChange = home === null ? null : Math.round(homeTaxChange(result, home));
    const stateTax = stateTaxes && result.stateTaxMedianHousehold !== null ? Math.round(result.stateTaxMedianHousehold) : null;
    return {
      result,
      name: result.town.name,
      rateChange: result.homeMarketRateChange,
      homeChange,
      stateTax,
      overall: homeChange === null ? null : homeChange + (stateTax ?? 0),
    };
  }).sort((a, b) => a.rateChange - b.rateChange), [results, statewide, stateTaxes]);

  const values = rows.map(row => row.rateChange);
  const step = niceStep(Math.max(Math.max(...values, 0) - Math.min(...values, 0), 0.5));
  const top = Math.ceil(Math.max(...values, 0) / step) * step;
  const bottom = Math.floor(Math.min(...values, 0) / step) * step;
  const ticks: number[] = [];
  for (let tick = bottom; tick <= top + step / 2; tick += step) ticks.push(Math.round(tick * 100) / 100);
  const plot = Math.max(width - LEFT - 8, 100);
  const band = plot / Math.max(rows.length, 1);
  const y = (value: number) => TOP + ((top - value) / (top - bottom || 1)) * (HEIGHT - TOP - BOTTOM);
  const active = rows.findIndex(row => row.result.town.town_id === (hover ?? selected));
  const activeRow = active >= 0 ? rows[active] : null;
  const groups = [
    { ink: LESS_COLOR, label: `Pays Less (${statewide.townsPayingLess} Towns)` },
    { ink: SAME_COLOR, label: `About the Same (${statewide.townsAboutSame})` },
    { ink: MORE_COLOR, label: `Pays More (${statewide.townsPayingMore})` },
  ];

  const columns = [
    { key: 'town', label: 'Town', value: (row: Row) => row.name },
    { key: 'rate', label: 'Per $1,000 of market value', shortLabel: 'Per $1,000', align: 'right' as const, format: (row: Row) => signed(row.rateChange), value: (row: Row) => Number(row.rateChange.toFixed(2)) },
    { key: 'bill', label: 'Total tax rate, with change', align: 'right' as const, format: (row: Row) => (row.result.totalRateAfter === null ? '—' : `$${row.result.totalRateAfter.toFixed(2)}`), value: (row: Row) => row.result.totalRateAfter, hideOnPhone: true },
    { key: 'home', label: 'Typical home, a year', shortLabel: 'Home', align: 'right' as const, format: (row: Row) => signedDollars(row.homeChange), value: (row: Row) => row.homeChange },
    ...(stateTaxes ? [
      { key: 'state', label: 'State taxes, median-income household', align: 'right' as const, format: (row: Row) => signedDollars(row.stateTax), value: (row: Row) => row.stateTax, hideOnPhone: true },
      { key: 'overall', label: 'Overall, a year', shortLabel: 'Overall', align: 'right' as const, format: (row: Row) => signedDollars(row.overall), value: (row: Row) => row.overall },
    ] : []),
  ];

  return (
    <Box component="figure" sx={{ m: 0, mb: 4 }}>
      <ChartHeader
        title="Property Tax Change By Town"
        subtitle="Per $1,000 of Market Value"
      />
      <Box sx={{ display: 'flex', columnGap: 3, rowGap: 0.5, mb: 1, flexWrap: 'wrap' }} aria-hidden>
        {groups.map(item => (
          <Box key={item.label} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box sx={{ width: 12, height: 12, borderRadius: '2px', backgroundColor: item.ink }} />
            <Typography variant="body2">{item.label}</Typography>
          </Box>
        ))}
      </Box>
      <Box ref={ref} sx={{ position: 'relative', width: '100%' }} onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`${statewide.townsPayingLess} towns' homes would pay a lower school tax rate, ${statewide.townsPayingMore} a higher one, and ${statewide.townsAboutSame} about the same. The table after the chart lists every town.`}>
            {ticks.map(tick => (
              <g key={tick}>
                <line x1={LEFT} x2={width - 4} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? color.textMuted : color.border} />
                <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end" fontSize={12} fill={color.textMuted}>{signed(tick, step < 1 ? 2 : 0)}</text>
              </g>
            ))}
            {rows.map((row, index) => {
              const x = LEFT + index * band;
              const y0 = y(0);
              const y1 = y(row.rateChange);
              return (
                <rect
                  key={row.result.town.town_id}
                  x={x + (band > 3 ? 0.5 : 0)}
                  width={Math.max(band - (band > 3 ? 1 : 0), 1)}
                  y={Math.min(y0, y1)}
                  height={Math.max(Math.abs(y1 - y0), 1)}
                  fill={inkOf(row.rateChange)}
                  opacity={active >= 0 && index !== active ? 0.7 : 1}
                />
              );
            })}
            {/* The whole column is the target, so thin bars are easy to point at */}
            {rows.map((row, index) => (
              <rect
                key={`hit-${row.result.town.town_id}`}
                x={LEFT + index * band}
                width={band}
                y={TOP}
                height={HEIGHT - TOP - BOTTOM}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover(row.result.town.town_id)}
                onClick={() => onSelect(row.result.town.town_id)}
              />
            ))}
            {activeRow && (() => {
              const x = LEFT + (active + 0.5) * band;
              const anchor = x < LEFT + 80 ? 'start' : x > width - 80 ? 'end' : 'middle';
              return (
                <g pointerEvents="none">
                  <line x1={x} x2={x} y1={TOP - 6} y2={HEIGHT - BOTTOM} stroke={color.text} strokeWidth={1} />
                  <text x={x} y={TOP - 10} textAnchor={anchor} fontSize={12} fontWeight={600} fill={color.text}>
                    {`${activeRow.name} ${signed(activeRow.rateChange)}`}
                  </text>
                </g>
              );
            })()}
          </svg>
        )}
      </Box>
      <Box sx={visuallyHidden}>
        <StateTable
          caption="Every town's change in school property taxes"
          columns={columns}
          rows={rows}
          isHighlighted={row => row.result.town.town_id === selected}
        />
      </Box>
    </Box>
  );
};

export default TownsChart;
