import React from 'react';
import { Box, useMediaQuery, useTheme } from '@mui/material';
import StateTable, { StateTableColumn } from '@/features/state/components/StateTable';
import { ProcessedReport } from '@/store/slices/financeSlice';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { formatCompactNumber } from '@/utils/formatting';
import { BALANCE_FUNDS, balanceLineDescription, balanceSheetLines } from '../../utils/financialDataProcessing';
import LineHelp from './LineHelp';

// Each fund's balance sheet on June 30: its assets, liabilities and what's left, which add up as the form's
// do (assets = liabilities + fund balance). Each figure opens in place to its lines: the assets and
// liabilities as the form names them, the fund balance by type, in plain words, each with a ? explaining
// it. With Adjust For Inflation, the year's figures are restated in the site's fiscal year's dollars (the
// page's title says so).

type Part = 'assets' | 'liabilities' | 'fundBalance';
const PARTS: { key: Part; label: string }[] = [
  { key: 'assets', label: 'Assets' },
  { key: 'liabilities', label: 'Liabilities' },
  { key: 'fundBalance', label: 'Balance' },
];

// The lines' longest words, with a soft hyphen where they may break on a phone ("Inter-governmental")
const breakable = (name: string) => name.replace('Intergovernmental', 'Inter\u00ADgovernmental').replace('Nonspendable', 'Non\u00ADspendable');

/** A fund's totals or one of its lines, which has a value in one part only, and what the line is */
type Row = { fund: string; name: string; help?: string } & Record<Part, number | null>;

const sum = (rows: Row[], part: Part) => rows.reduce((total, row) => total + (row[part] ?? 0), 0);
const totals = (fund: string, name: string, rows: Row[]): Row =>
  ({ fund, name, assets: sum(rows, 'assets'), liabilities: sum(rows, 'liabilities'), fundBalance: sum(rows, 'fundBalance') });

interface BalanceSheetSummaryProps {
  year: number;
  report: ProcessedReport;
  /** With Adjust For Inflation, the year whose dollars the figures are in */
  dollarsYear?: number | null;
  /** Beside the title, to show another year */
  yearPicker?: React.ReactNode;
}

const BalanceSheetSummary: React.FC<BalanceSheetSummaryProps> = ({ year, report, dollarsYear, yearPicker }) => {
  // On phones, the date as 06/30/25 and the funds' short names ("General", "Trust + Agency", "All")
  const isMobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  const fundName = (fund: string) => (isMobile ? BALANCE_FUNDS.find(entry => entry.name === fund)?.phoneName ?? fund : fund);
  const title = `${isMobile ? `06/30/${String(year).slice(-2)}` : `June 30, ${year}`} Balance Sheet`;

  // Each line, with its value in its part's column
  const restate = (value: number) => (dollarsYear && dollarsYear !== year ? calculateInflationAdjustedAmount(value, year, dollarsYear) : value);
  const lines: Row[] = balanceSheetLines(report).map(line => ({
    fund: line.fund,
    name: breakable(line.name),
    help: balanceLineDescription(line.name),
    assets: null,
    liabilities: null,
    fundBalance: null,
    [line.part]: restate(line.value),
  }));
  const funds = [...new Set(lines.map(line => line.fund))];
  const rows = funds.map(fund => totals(fund, fundName(fund), lines.filter(line => line.fund === fund)));
  const columns: StateTableColumn<Row>[] = [
    { key: 'name', label: 'Fund', render: row => <>{row.name}{row.help && <LineHelp text={row.help} />}</> },
    ...PARTS.map(part => ({
      key: part.key,
      label: part.label,
      align: 'right' as const,
      format: (row: Row) => (row[part.key] === null ? '' : formatCompactNumber(row[part.key] as number)),
    })),
  ];

  return (
    <Box component="section" aria-label={title}>
      <StateTable
        title={title}
        control={yearPicker}
        columns={columns}
        rows={rows}
        cellBreakdown={(row, column) => lines.filter(line => line.fund === row.fund && line[column.key as Part] !== null)}
        // Fund and line names wrap on phones, so the table fits without scrolling
        wrapLabels
        totalRow={totals('', isMobile ? 'All' : 'All Funds', lines)}
        emptyMessage="No balance sheet this year"
        note="Sourced from NH DOE-25. Includes only short-term items. Buildings and long-term debt excluded."
      />
    </Box>
  );
};

export default BalanceSheetSummary;
