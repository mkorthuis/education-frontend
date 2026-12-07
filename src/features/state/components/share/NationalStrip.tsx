import React, { useMemo } from 'react';
import { Box } from '@mui/material';
import { color } from '@/theme/tokens';
import { ShareNational } from '../../utils/stateShareModel';
import { formatSchoolYear } from '../../utils/stateMetrics';
import { useElementWidth } from '../../hooks/useElementWidth';
import { visuallyHidden } from '../chartText';

// Every state's share of its school revenue on one axis, 0 to 100%: a dot per state, stacked where they'd
// touch, with New Hampshire, the U.S. and the share chosen on the page marked and labeled. The chart alone,
// beside the page's intro, which says what it shows.

const DOT = 5;
const ROW = 2 * DOT + 2;
const SIDE = 16;
const LABELS = 30;

interface Placed {
  row: ShareNational;
  x: number;
  level: number;
}

// Each dot in the lowest level where it doesn't touch a dot already there
const place = (rows: ShareNational[], x: (share: number) => number): Placed[] => {
  const levels: number[][] = [];
  return [...rows].sort((a, b) => a.state_share - b.state_share).map(row => {
    const position = x(row.state_share);
    let level = levels.findIndex(taken => taken.every(other => Math.abs(other - position) >= 2 * DOT + 1));
    if (level === -1) {
      levels.push([]);
      level = levels.length - 1;
    }
    levels[level].push(position);
    return { row, x: position, level };
  });
};

interface NationalStripProps {
  national: ShareNational[];
  /** The share chosen on the page, in percent */
  target: number;
}

const NationalStrip: React.FC<NationalStripProps> = ({ national, target }) => {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const year = Math.max(...national.map(row => row.year));
  const latest = useMemo(() => national.filter(row => row.year === year && row.code !== 'DC'), [national, year]);
  const states = latest.filter(row => row.kind === 'state');
  const us = latest.find(row => row.code === 'US');
  const nh = states.find(row => row.code === 'NH');
  const rank = nh ? states.filter(row => row.state_share > nh.state_share).length + 1 : null;

  const plot = Math.max(width - 2 * SIDE, 100);
  const x = (share: number) => SIDE + (share / 100) * plot;
  const placed = useMemo(() => place(states, x), [states, plot]);
  const levels = Math.max(...placed.map(p => p.level), 0) + 1;
  const baseline = LABELS + levels * ROW + 6;
  // The chosen share sits just under the axis
  const height = baseline + 24;
  // Labels above the stack: New Hampshire's to the left of its line, the U.S. average's to the right, so the two
  // don't run into each other; the highest state's toward the middle, or inward near an edge
  const topLabel = (cx: number, side: 'left' | 'right' | 'middle') =>
    (side === 'left' && cx > 120) || cx > width - 90 ? 'end' : (side === 'right' && cx < width - 120) || cx < 90 ? 'start' : 'middle';

  return (
    <Box component="figure" ref={ref} sx={{ m: 0, mb: 4, width: '100%' }}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-labelledby="national-strip-summary">
          <Box component="desc" id="national-strip-summary" sx={visuallyHidden}>
            {nh && us && `New Hampshire's state government paid ${Math.round(nh.state_share)}% of its public school revenue in ${formatSchoolYear(year)}, the ${rank === states.length ? 'lowest' : `${rank}th highest`} of the 50 states. The U.S. average: ${Math.round(us.state_share)}%.`}
          </Box>
          {/* The U.S. average: a line from its label down to the axis, behind the dots */}
          {us && (
            <g>
              <line x1={x(us.state_share)} x2={x(us.state_share)} y1={LABELS - 8} y2={baseline} stroke={color.textMuted} strokeWidth={1} />
              <text x={x(us.state_share)} y={LABELS - 12} textAnchor={topLabel(x(us.state_share), 'right')} fontSize={12} fontWeight={600} fill={color.text}>
                {`U.S. Average ${Math.round(us.state_share)}%`}
              </text>
            </g>
          )}
          {/* The axis, 0 to 100% */}
          <line x1={x(0)} x2={x(100)} y1={baseline} y2={baseline} stroke={color.border} />
          {[0, 25, 50, 75, 100].map(tick => (
            <line key={tick} x1={x(tick)} x2={x(tick)} y1={baseline} y2={baseline + 4} stroke={color.border} />
          ))}
          {placed.map(({ row, x: cx, level }) => {
            const isNh = row.code === 'NH';
            return (
              <circle
                key={row.code}
                cx={cx}
                cy={baseline - DOT - 3 - level * ROW}
                r={isNh ? DOT + 1 : DOT}
                fill={isNh ? color.primary : color.trend}
                stroke={color.surface}
                strokeWidth={2}
              >
                <title>{`${row.name}: ${Math.round(row.state_share)}%`}</title>
              </circle>
            );
          })}
          {/* Labels above the stack, each with a short line down to its dot, for New Hampshire and the highest state */}
          {placed.filter((p, index) => p.row.code === 'NH' || index === placed.length - 1).map(({ row, x: cx, level }) => {
            const ink = row.code === 'NH' ? color.primary : color.text;
            return (
              <g key={`label-${row.code}`}>
                <line x1={cx} x2={cx} y1={LABELS - 8} y2={baseline - 2 * DOT - 4 - level * ROW} stroke={ink} strokeWidth={1} />
                <text x={cx} y={LABELS - 12} textAnchor={topLabel(cx, row.code === 'NH' ? 'left' : 'middle')} fontSize={12} fontWeight={600} fill={ink}>
                  {`${row.code === 'NH' ? 'New Hampshire' : row.name} ${Math.round(row.state_share)}%`}
                </text>
              </g>
            );
          })}
          {/* The share chosen on the page, just under the axis, even where it's the U.S. average (labeled above) */}
          {(() => {
            const cx = x(target);
            return (
              <g>
                <line x1={cx} x2={cx} y1={baseline - 4} y2={baseline + 6} stroke={color.primaryDark} strokeWidth={2} />
                <text x={cx} y={baseline + 19} textAnchor={cx < 90 ? 'start' : cx > width - 90 ? 'end' : 'middle'} fontSize={12} fontWeight={600} fill={color.primaryDark}>
                  {`Your Choice ${Math.round(target)}%`}
                </text>
              </g>
            );
          })()}
        </svg>
      )}
    </Box>
  );
};

export default NationalStrip;
