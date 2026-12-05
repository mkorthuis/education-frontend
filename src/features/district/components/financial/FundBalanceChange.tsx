import React, { useState } from 'react';
import { Box, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ChartHeader } from '@/features/state/components/chartText';
import { CompareYearPicker } from '@/features/state/components/CompareYear';
import { formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { shortYear } from '@/features/state/utils/phrases';
import { ProcessedReport } from '@/store/slices/financeSlice';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { formatCompactNumber } from '@/utils/formatting';
import { BALANCE_FUNDS, balanceLineDescription, fundBalanceChanges } from '../../utils/financialDataProcessing';
import { PROSE_WIDTH, withSign } from '../../utils/stateAid';
import CalculationTable, { CalcRow } from './CalculationTable';
import { FUND_GROUPS, fundGroup } from './FundBalanceChart';

// Why the district's fund balance changed, as the State Aid tab explains why the grant changed: from an
// earlier year's fund balance (the year before, unless the reader picks another), each fund's types that
// went up or down, to the site's fiscal year's. With Adjust For Inflation, the earlier year is restated in
// the later year's dollars, so the steps are the change beyond inflation.

// The title, and a shorter one for phones, where it sits beside the Compare picker
const TITLE = 'Why the Fund Balance Changed';
const PHONE_TITLE = 'Why It Changed';

interface FundBalanceChangeProps {
  reports: Record<string, ProcessedReport>;
  /** The year the change is to: the site's fiscal year, or the district's latest */
  toYear: number;
  /** Every year on file */
  years: number[];
  adjustForInflation: boolean;
}

const FundBalanceChange: React.FC<FundBalanceChangeProps> = ({ reports, toYear, years, adjustForInflation }) => {
  const isMobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  // The earlier years to compare with, newest first: the year before unless the reader picks another
  const earlier = years.filter(year => year < toYear).sort((a, b) => b - a);
  const [picked, setPicked] = useState<number | null>(null);
  const fromYear = picked !== null && earlier.includes(picked) ? picked : earlier.includes(toYear - 1) ? toYear - 1 : earlier[0];
  if (fromYear === undefined || !reports[toYear] || !reports[fromYear]) return null;

  const restate = (value: number) => (adjustForInflation ? calculateInflationAdjustedAmount(value, fromYear, toYear) : value);
  const changes = fundBalanceChanges(reports[fromYear], reports[toYear]).map(change => ({ ...change, from: restate(change.from) }));
  const fromTotal = changes.reduce((sum, change) => sum + change.from, 0);
  const toTotal = changes.reduce((sum, change) => sum + change.to, 0);
  const fundName = (fund: string) => (isMobile ? BALANCE_FUNDS.find(entry => entry.name === fund)?.phoneName ?? fund : fund);

  let running = fromTotal;
  const steps: CalcRow[] = changes
    // Under $50, a change rounds away to $0.0K
    .filter(change => Math.abs(change.to - change.from) >= 50)
    .map(change => {
      const start = running;
      const delta = change.to - change.from;
      running += delta;
      return {
        key: `${change.fund}|${change.kind}`,
        name: `${fundName(change.fund)}: ${change.kind}`,
        caption: `${formatCompactNumber(change.from)} to ${formatCompactNumber(change.to)}`,
        help: balanceLineDescription(change.kind),
        value: withSign(delta, formatCompactNumber),
        indent: true,
        bar: { from: start, to: running, kind: delta < 0 ? 'down' as const : 'up' as const },
        color: FUND_GROUPS.find(group => group.key === fundGroup(change.fund))!.color,
      };
    });
  const rows: CalcRow[] = [
    { key: 'from', name: `${shortYear(fromYear)} Fund Balance`, value: formatCompactNumber(fromTotal), emphasis: 'subtotal', bar: { from: 0, to: fromTotal, kind: 'total' } },
    ...steps,
    { key: 'to', name: `${shortYear(toYear)} Fund Balance`, value: formatCompactNumber(toTotal), emphasis: 'subtotal', bar: { from: 0, to: toTotal, kind: 'total' } },
  ];

  return (
    <Box component="section" aria-labelledby="fund-balance-change-title">
      <ChartHeader
        titleId="fund-balance-change-title"
        title={TITLE}
        shortTitle={PHONE_TITLE}
        actions={earlier.length > 1 ? (
          <CompareYearPicker years={earlier} year={fromYear} onChange={setPicked} label="Compare fund balance with" />
        ) : undefined}
      />
      {steps.length === 0 ? (
        <Typography variant="body1" sx={PROSE_WIDTH}>
          Fund balance didn't change from {formatSchoolYear(fromYear)} to {formatSchoolYear(toYear)}.
        </Typography>
      ) : (
        <CalculationTable rows={rows} label={`Fund balance from ${formatSchoolYear(fromYear)} to ${formatSchoolYear(toYear)}`} heading="Change" />
      )}
    </Box>
  );
};

export default FundBalanceChange;
