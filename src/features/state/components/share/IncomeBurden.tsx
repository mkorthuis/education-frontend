import React from 'react';
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, useMediaQuery, useTheme } from '@mui/material';
import { householdShare } from '../../utils/stateShareIncidence';
import { groupedTaxes, ResidentTaxes } from '../../utils/stateShareModel';
import { color } from '@/theme/tokens';
import { formatDollars } from '../../utils/stateMetrics';
import { ChartHeader, ChartNote } from '../chartText';
import { Explained, GROUP_TIPS } from './YourTaxes';

// Each kind of tax in a word for the column, with what it covers in its tooltip
const SHORT: Record<string, string> = { business: 'Business', sin: 'Tobacco', other: 'Meals', new: 'New tax' };

// What the higher state taxes would cost a New Hampshire household at each income, by kind of tax, so it
// shows which fall hardest on lower incomes (tobacco, alcohol and gambling) and which on higher ones (business).

const INCOMES = [25000, 50000, 75000, 100000, 150000, 250000, 500000];

// A change with its sign, in red where households would pay more and green where less
const dollars = (value: number) => (Math.abs(value) < 0.5 ? '—' : `${value > 0 ? '+' : '\u2212'}${formatDollars(Math.abs(Math.round(value)))}`);
const ink = (value: number) => (value >= 0.5 ? color.bad : value <= -0.5 ? color.good : undefined);

const IncomeBurden: React.FC<{ taxes: ResidentTaxes }> = ({ taxes }) => {
  const isMobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  const groups = groupedTaxes(taxes);
  if (groups.length === 0) return null;
  const rows = INCOMES.map(income => {
    const byGroup = groups.map(group => householdShare(taxes.distribution, group.parts, income));
    const total = byGroup.reduce((sum, value) => sum + value, 0);
    return { income, byGroup, total };
  });

  return (
    <Box component="section" aria-labelledby="income-burden-title" sx={{ mb: 4 }}>
      <ChartHeader
        titleId="income-burden-title"
        title="Who Would Pay the Higher State Taxes"
        subtitle="What a New Hampshire Household Would Pay a Year, by Its Income"
      />
      <TableContainer>
        <Table size="small" aria-labelledby="income-burden-title">
          <TableHead>
            <TableRow>
              <TableCell>Household Income</TableCell>
              {!isMobile && groups.map(group => (
                <TableCell key={group.key} align="right">
                  <Explained label={SHORT[group.key] ?? group.label} tip={GROUP_TIPS[group.key]} />
                </TableCell>
              ))}
              <TableCell align="right">{isMobile ? 'Tax' : 'All'}</TableCell>
              <TableCell align="right">Share of Income</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(row => (
              <TableRow key={row.income}>
                <TableCell component="th" scope="row">{formatDollars(row.income)}</TableCell>
                {!isMobile && row.byGroup.map((value, index) => <TableCell key={groups[index].key} align="right" sx={{ color: ink(value) }}>{dollars(value)}</TableCell>)}
                <TableCell align="right" sx={{ fontWeight: 600, color: ink(row.total) }}>{dollars(row.total)}</TableCell>
                <TableCell align="right">{`${((100 * row.total) / row.income).toFixed(2)}%`}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <ChartNote fullWidth>
        Each tax is spread over households by its income profile (set out in the Excel model): tobacco, alcohol and gambling take a larger share of a smaller income; business taxes, which fall partly on owners, take more from higher incomes.
      </ChartNote>
    </Box>
  );
};

export default IncomeBurden;
