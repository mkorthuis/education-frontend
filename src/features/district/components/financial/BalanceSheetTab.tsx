import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { useAppSelector } from '@/store/hooks';
import ChartSelect from '@/features/state/components/ChartSelect';
import { shortYear } from '@/features/state/utils/phrases';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { balanceSheetLines } from '../../utils/financialDataProcessing';
import { selectFinancialReports, selectAdjustForInflation } from '@/store/slices/financeSlice';
import { FISCAL_YEAR } from '@/utils/environment';
import BalanceSheetSummary from './BalanceSheetSummary';
import FundBalanceChart, { FundBalanceYear, fundGroup } from './FundBalanceChart';
import FundBalanceChange from './FundBalanceChange';

// The balance sheet as the form balances it: what the district has (assets) against what it owes
// (liabilities) and what's left (fund balance), each by fund, so trust funds' money isn't mixed with the
// general fund's. Then how fund balance has changed: every year's by fund, and why it changed since an
// earlier year. The balance sheet can show any year on file (clicking a year on the chart shows it too);
// why it changed is to the site's fiscal year, from a year of its own picker. With Adjust For Inflation,
// every figure is in the site's fiscal year's dollars.

// The site's fiscal year, whose dollars the tab's figures are in with Adjust For Inflation
const DOLLARS_YEAR = parseInt(FISCAL_YEAR);

interface BalanceSheetTabProps {
  districtId?: string;
}

const BalanceSheetTab: React.FC<BalanceSheetTabProps> = ({
  districtId
}) => {
  // Get financial reports from Redux
  const financialReports = useAppSelector(state => selectFinancialReports(state));

  // Get inflation adjustment state from Redux
  const adjustForInflation = useAppSelector(selectAdjustForInflation);
  const [searchParams, setSearchParams] = useSearchParams();

  // The year fund balance changed to: the site's fiscal year, else the district's latest
  const years = useMemo(() => Object.keys(financialReports)
    .filter(year => financialReports[year] !== null)
    .sort((a, b) => parseInt(b) - parseInt(a)), [financialReports]);
  const currentYear = years.includes(FISCAL_YEAR) ? FISCAL_YEAR : years[0];

  // The balance sheet's year: the one in the URL (?year=2023), else the site's
  const asked = searchParams.get('year');
  const balanceSheetYear = asked && years.includes(asked) ? asked : currentYear;
  const chooseYear = (year: string) => {
    const params = new URLSearchParams(searchParams);
    if (year === currentYear) params.delete('year');
    else params.set('year', year);
    setSearchParams(params, { replace: true });
  };

  // Each year's fund balance by group of funds, oldest first
  const chartRows = useMemo(() => [...years].reverse().map(year => {
    const row: FundBalanceYear = { year: parseInt(year), general: 0, trust: 0, other: 0 };
    balanceSheetLines(financialReports[year])
      .filter(line => line.part === 'fundBalance')
      .forEach(line => { row[fundGroup(line.fund)] += adjustForInflation ? calculateInflationAdjustedAmount(line.value, row.year, DOLLARS_YEAR) : line.value; });
    return row;
  }), [years, financialReports, adjustForInflation]);

  const report = balanceSheetYear ? financialReports[balanceSheetYear] : null;
  if (!balanceSheetYear || !report) {
    return <Typography>No balance sheet available.</Typography>;
  }

  return (
    <>
      <BalanceSheetSummary
        year={parseInt(balanceSheetYear)}
        report={report}
        dollarsYear={adjustForInflation ? DOLLARS_YEAR : null}
        yearPicker={(
          <ChartSelect
            label="School year"
            value={balanceSheetYear}
            options={years.map(year => ({ value: year, label: shortYear(parseInt(year)) }))}
            onChange={chooseYear}
          />
        )}
      />

      {chartRows.length > 1 && (
        <Box sx={{ mt: 4 }}>
          <FundBalanceChart rows={chartRows} selectedYear={parseInt(balanceSheetYear)} onSelectYear={year => chooseYear(String(year))} />
        </Box>
      )}

      <Box sx={{ mt: 4 }}>
        <FundBalanceChange
          reports={financialReports}
          toYear={parseInt(currentYear)}
          years={years.map(year => parseInt(year))}
          adjustForInflation={adjustForInflation}
        />
      </Box>
    </>
  );
};

export default BalanceSheetTab;
