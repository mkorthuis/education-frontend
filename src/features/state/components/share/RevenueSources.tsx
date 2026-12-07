import React from 'react';
import { Alert, Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useMediaQuery, useTheme } from '@mui/material';
import { color } from '@/theme/tokens';
import { SourceResult, StatewideResult } from '../../utils/stateShareModel';
import { formatDollarsShort } from '../../utils/phrases';
import { ChartHeader } from '../chartText';
import { titleCase } from '../../utils/labels';

interface RevenueSourcesProps {
  statewide: StatewideResult;
  sources: SourceResult[];
  /** The year of the state's revenue figures */
  fiscalYear: number | null;
  /** Whether the state's own taxes pay part of the increase */
  stateTaxes: boolean;
}

/** "7.5%", "$1.78 a pack", "$0.75 per $100": a rate in its own unit */
export const formatRate = (value: number, unit: string | null): string => {
  switch (unit) {
    case 'percent': return `${value.toFixed(value < 1 ? 3 : 2).replace(/0+$/, '').replace(/\.$/, '')}%`;
    case 'dollars_per_pack': return `$${value.toFixed(2)} a pack`;
    case 'dollars_per_100': return `$${value.toFixed(2)} per $100`;
    case 'dollars_per_1000': return `$${value.toFixed(2)} per $1,000`;
    case 'dollars_per_gallon': return `$${value.toFixed(2)} a gallon`;
    default: return value.toFixed(2);
  }
};

const signedShort = (value: number) => (Math.abs(value) < 5e4 ? '—' : `${value > 0 ? '+' : '−'}${formatDollarsShort(Math.abs(value))}`);
const ruled = { borderTop: `2px solid ${color.rule}`, fontWeight: 600 };

/** Why a source raises what it does, under its name */
const reason = (result: SourceResult): string | null => {
  const { source, assumption } = result;
  if (!assumption.include) return 'Left out';
  if (source.kind === 'rate' && assumption.baseResponse >= 1) return 'A higher rate would bring in less';
  if (assumption.ceilingPct === 0) return 'Already priced for the most profit';
  if (result.limited) return `Capped at +${assumption.ceilingPct}% of today's revenue`;
  if (source.kind === 'volume') return 'No rate: grows only by selling more';
  if (source.state_share_of_increase) return `Towns get ${100 - source.state_share_of_increase}% of any increase, so the rate rises more`;
  return null;
};

/** What each of the state's own revenue sources would raise, and the rate it would take. */
const RevenueSources: React.FC<RevenueSourcesProps> = ({ statewide, sources, fiscalYear, stateTaxes }) => {
  const isMobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  const shown = sources.filter(result => result.source.total > 0);
  const raisable = shown.filter(result => result.source.kind !== 'fixed');
  const fixed = shown.filter(result => result.source.kind === 'fixed');
  const fixedTotal = fixed.reduce((sum, result) => sum + result.source.total, 0);
  const shortYear = fiscalYear ? `${String(fiscalYear - 1).slice(-2)}/${String(fiscalYear).slice(-2)}` : null;

  // Phones show two columns: the rate change goes under the source's name ("Rate: 7.5% → 10.45%")
  const row = (key: string, name: React.ReactNode, note: string | null, today: number | null, extra: number, before: string, after: string | null, bold = false) => {
    const cell = bold ? ruled : {};
    const phoneRate = before && before !== '—' ? `Rate: ${after ? `${before} → ${after}` : before}` : null;
    return (
      <TableRow key={key}>
        <TableCell component="th" scope="row" sx={cell}>
          {name}
          {isMobile && phoneRate && <Typography variant="body2" sx={{ fontWeight: 600 }}>{phoneRate}</Typography>}
          {note && <Typography variant="body2" color="text.secondary">{note}</Typography>}
        </TableCell>
        {!isMobile && <TableCell align="right" sx={cell}>{today === null ? '' : formatDollarsShort(today)}</TableCell>}
        <TableCell align="right" sx={{ whiteSpace: 'nowrap', ...cell }}>{signedShort(extra)}</TableCell>
        {!isMobile && (
          <>
            <TableCell align="right" sx={{ whiteSpace: 'nowrap', ...cell }}>{before}</TableCell>
            <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontWeight: 600, ...cell }}>{after ?? (bold ? '' : '—')}</TableCell>
          </>
        )}
      </TableRow>
    );
  };

  return (
    <Box component="section" aria-labelledby="sources-title" sx={{ mb: 4 }}>
      <ChartHeader
        titleId="sources-title"
        title="Where State Money Would Come From"
        subtitle={stateTaxes && shortYear ? `Using ${shortYear} Data` : 'The Extra the Statewide Property Tax Would Raise a Year'}
      />
      <TableContainer>
        <Table size="small" aria-labelledby="sources-title">
          <TableHead>
            <TableRow>
              <TableCell>Source</TableCell>
              {!isMobile && <TableCell align="right">Raises Today</TableCell>}
              <TableCell align="right">Extra</TableCell>
              {!isMobile && (
                <>
                  <TableCell align="right">Rate Today</TableCell>
                  <TableCell align="right">Rate Needed</TableCell>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {row('swept', 'Statewide Education Property Tax (SWEPT)', null,
              statewide.sweptBefore, statewide.sweptAfter - statewide.sweptBefore,
              `$${statewide.sweptRateBefore.toFixed(2)}`, `$${statewide.sweptRateAfter.toFixed(2)}`)}
            {stateTaxes && raisable.map(result => {
              const { source } = result;
              const hasRate = source.rate !== null && source.kind === 'rate';
              return row(
                source.code,
                titleCase(source.name),
                reason(result),
                source.total,
                result.extraRevenue,
                hasRate ? formatRate(source.rate as number, source.rate_unit) : '—',
                hasRate && result.newRate !== null && Math.abs(result.extraRevenue) >= 5e4 ? formatRate(result.newRate, source.rate_unit) : null,
              );
            })}
            {stateTaxes && statewide.unfunded > 5e4 && row('new', 'A New Tax', 'What existing taxes can’t raise within their limits; charged to households by income, as an income tax would be', null, statewide.unfunded, '—', null)}
            {stateTaxes && fixed.length > 0 && row('fixed', "Revenue That Can't Be Raised", fixed.map(result => result.source.name).join(', '), fixedTotal, 0, '—', null)}
            {row('total', 'Extra for Schools', null, null, statewide.extraStateMoney, '', null, true)}
          </TableBody>
        </Table>
      </TableContainer>
      {stateTaxes && statewide.unfunded > 5e4 && (
        <Alert severity="warning" sx={{ mt: 2 }}>
          New Hampshire's existing taxes can't raise {formatDollarsShort(statewide.unfunded)} of the {formatDollarsShort(statewide.extraFromStateTaxes)} asked of them within their limits. That part would take a new tax, such as an income or sales tax; the household figures charge it by income.
        </Alert>
      )}
    </Box>
  );
};

export default RevenueSources;
