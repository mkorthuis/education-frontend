import { describe, expect, it } from 'vitest';
import type { ProcessedReport } from '@/store/slices/financeSlice';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import {
  balanceSheetLines,
  comparisonStartYear,
  fundBalanceChanges,
  prepareDetailedExpenditureComparisonData,
  prepareDetailedRevenueComparisonData,
} from '../utils/financialDataProcessing';

// The Revenues and Expenditures tabs compare a year's lines with another year's. Every line in either year
// is a row, so each year's column adds up to its report.

const item = (entryTypeId: number, name: string, category: [number, string], superCategory: [number, string], value: number, fund = 1) => ({
  id: entryTypeId * 100 + fund,
  value,
  entry_type: { id: entryTypeId, name, page: '', account_no: '', line: '', category: { id: category[0], name: category[1], super_category: { id: superCategory[0], name: superCategory[1] } } },
  fund_type: { id: fund, state_id: '', state_name: '' },
});

const report = (parts: Partial<Pick<ProcessedReport, 'revenues' | 'expenditures' | 'balance_sheets'>>) =>
  ({ revenues: [], expenditures: [], balance_sheets: [], adm: { id: 1, elementary: 0, middle: 0, high: 0, total: 0 }, ...parts } as unknown as ProcessedReport);

const total = (rows: { currentValue: number; previousValue: number }[], field: 'currentValue' | 'previousValue') =>
  rows.reduce((sum, row) => sum + row[field], 0);

const STATE: [number, string] = [2, 'Revenue from State Sources'];
const LOCAL: [number, string] = [1, 'Revenue from Local Sources'];
const UNRESTRICTED: [number, string] = [10, 'Unrestricted Grants-In-Aid'];
const RESTRICTED: [number, string] = [11, 'Restricted Grants-In-Aid'];

describe('Comparison tables', () => {
  it('lists a revenue line that ended, one that started, and one renamed on the form', () => {
    // Conway: building aid ends after 2023-24; a new grant starts in 2024-25; special education aid was
    // "catastrophic aid" (another entry type) on earlier forms
    const before = report({
      revenues: [
        item(40, 'Adequacy Aid Grant', UNRESTRICTED, STATE, 2603652),
        item(44, 'School Building Aid', RESTRICTED, STATE, 1059832),
        item(201747, 'Special Education Aid', RESTRICTED, STATE, 90000),
        item(1, 'Taxes', [1, 'Assessments'], LOCAL, 17000000),
      ] as any,
    });
    const after = report({
      revenues: [
        item(40, 'Adequacy Aid Grant', UNRESTRICTED, STATE, 2603652),
        item(57, 'Other Restricted State Aid', RESTRICTED, STATE, 4114),
        item(47, 'Special Education Aid', RESTRICTED, STATE, 8218),
        item(1, 'Taxes', [1, 'Assessments'], LOCAL, 18000000),
      ] as any,
    });
    const rows = prepareDetailedRevenueComparisonData(after, before, false, 2025, 2024);
    const row = (name: string) => rows.find(entry => entry.name === name);

    expect(row('School Building Aid')).toMatchObject({ currentValue: 0, previousValue: 1059832, difference: -1059832, percentChange: -100 });
    expect(row('Other Restricted State Aid')).toMatchObject({ currentValue: 4114, previousValue: 0, percentChange: 0 });
    expect(row('Special Education Aid')).toMatchObject({ currentValue: 8218, previousValue: 90000 });
    // Each column adds up to its year's report
    expect(total(rows, 'previousValue')).toBe(2603652 + 1059832 + 90000 + 17000000);
    expect(total(rows, 'currentValue')).toBe(2603652 + 4114 + 8218 + 18000000);
    // The line that ended sorts below the others in its group, as having nothing this year
    const restricted = rows.filter(entry => entry.subCategory === 'Restricted Grants-In-Aid').map(entry => entry.name);
    expect(restricted[restricted.length - 1]).toBe('School Building Aid');
  });

  it('restates a line that ended in the current year\'s dollars too', () => {
    const before = report({ revenues: [item(44, 'School Building Aid', RESTRICTED, STATE, 1000000)] as any });
    const after = report({ revenues: [item(40, 'Adequacy Aid Grant', UNRESTRICTED, STATE, 500000)] as any });
    const rows = prepareDetailedRevenueComparisonData(after, before, true, 2025, 2024);
    expect(rows.find(entry => entry.name === 'School Building Aid')?.previousValue).toBe(calculateInflationAdjustedAmount(1000000, 2024, 2025));
  });

  it('lists a spending line that ended, keeping food service under its school level', () => {
    const ELEMENTARY: [number, string] = [1, 'General Fund - Elementary Expenditures'];
    const FOOD: [number, string] = [9, 'Food Service Operations'];
    const before = report({
      expenditures: [
        item(1, 'Regular Programs', [1, 'Instruction'], ELEMENTARY, 5000000),
        item(5, 'School Administration', [2, 'Support Services'], ELEMENTARY, 447),
        item(90, 'Elementary Food Service', [20, 'Food Service'], FOOD, 300000),
      ] as any,
    });
    const after = report({ expenditures: [item(1, 'Regular Programs', [1, 'Instruction'], ELEMENTARY, 5200000)] as any });
    const rows = prepareDetailedExpenditureComparisonData(after, before, false, 2025, 2024);

    expect(rows.find(entry => entry.name === 'School Administration')).toMatchObject({ currentValue: 0, previousValue: 447 });
    expect(rows.find(entry => entry.name === 'Food Service Operations')).toMatchObject({
      category: 'Elementary Expenditures', subCategory: 'Support Services', currentValue: 0, previousValue: 300000,
    });
    expect(total(rows, 'previousValue')).toBe(5300447);
  });
});

// The Balance Sheet tab: what the district has, what it owes and what's left, each by fund, as the form
// balances them. Goshen on June 30, 2025: the general fund's cash and the trust fund's investments.
describe('Balance sheet', () => {
  const ASSETS: [number, string] = [1, 'Assets'];
  const LIABILITIES: [number, string] = [2, 'Liabilities'];
  const FUND_EQUITY: [number, string] = [3, 'Fund Equity'];
  const GENERAL = 1;
  const TRUST = 5;
  const balanceSheet = (unassigned: number, retained: number, voted: number, trust: number) => report({
    balance_sheets: [
      item(1, 'Cash', [1, 'Current Assets'], ASSETS, 24382 + unassigned + retained + voted, GENERAL),
      item(2, 'Investments', [1, 'Current Assets'], ASSETS, trust, TRUST),
      item(18, 'Payroll Deductions', [2, 'Current Liabilities'], LIABILITIES, 24382, GENERAL),
      item(28, 'Reserve for Amts Voted', [5, 'Committed'], FUND_EQUITY, voted, GENERAL),
      item(30, 'Unassigned Fund Balance Retained', [5, 'Committed'], FUND_EQUITY, retained, GENERAL),
      item(33, 'Unassigned Fund Balance', [6, 'Assigned'], FUND_EQUITY, unassigned, GENERAL),
      item(31, 'Reserved for Special Purposes', [6, 'Assigned'], FUND_EQUITY, trust, TRUST),
    ] as any,
  });
  const goshen = balanceSheet(101564, 54471, 100000, 653314);

  it('keeps fund balance out of the assets, so assets equal liabilities plus fund balance', () => {
    const lines = balanceSheetLines(goshen);
    const sum = (part: string) => lines.filter(line => line.part === part).reduce((total, line) => total + line.value, 0);
    // $933,731, not $1.84M with the fund balance counted again
    expect(sum('assets')).toBe(933731);
    expect(sum('assets')).toBe(sum('liabilities') + sum('fundBalance'));
  });

  it("lists each fund's lines: its assets, liabilities, then fund balance by type, in plain words", () => {
    // The form files the unassigned balance under "Assigned" and the retained balance under "Committed"
    expect(balanceSheetLines(goshen).map(line => [line.fund, line.part, line.name, line.value])).toEqual([
      ['General Fund', 'assets', 'Cash', 280417],
      ['General Fund', 'liabilities', 'Payroll Deductions', 24382],
      ['General Fund', 'fundBalance', 'Unassigned', 101564],
      ['General Fund', 'fundBalance', 'Unassigned, Retained', 54471],
      ['General Fund', 'fundBalance', 'Set Aside by Voters', 100000],
      ['Trust and Agency Funds', 'assets', 'Investments', 653314],
      ['Trust and Agency Funds', 'fundBalance', 'For Special Purposes', 653314],
    ]);
  });

  it("lists each fund's balance by type in two years, for why it changed", () => {
    // A year before: more unassigned, less retained and voted, and less in the trust funds
    const yearBefore = balanceSheet(271500, 36200, 75000, 549000);
    expect(fundBalanceChanges(yearBefore, goshen)).toEqual([
      { fund: 'General Fund', kind: 'Unassigned', from: 271500, to: 101564 },
      { fund: 'General Fund', kind: 'Unassigned, Retained', from: 36200, to: 54471 },
      { fund: 'General Fund', kind: 'Set Aside by Voters', from: 75000, to: 100000 },
      { fund: 'Trust and Agency Funds', kind: 'For Special Purposes', from: 549000, to: 653314 },
    ]);
  });
});

// The Overall tab's "Over N Years" lines compare with ten years back, or with the district's earliest
// year on file since then
describe('Comparison start year', () => {
  it('is ten years back when that year is on file', () => {
    expect(comparisonStartYear([2013, 2015, 2016, 2024, 2025], 2025)).toBe(2015);
  });

  it('is the earliest year since then when the district has none ten years back', () => {
    // Goshen's reports start in 2015-16, its first year as its own district
    expect(comparisonStartYear(['2016', '2017', '2024', '2025'], 2025)).toBe(2016);
    // A missing year: the next one on file, not an older one
    expect(comparisonStartYear([2014, 2016, 2025], 2025)).toBe(2016);
  });

  it('is null without an earlier year to compare with', () => {
    expect(comparisonStartYear([2025], 2025)).toBeNull();
    expect(comparisonStartYear([], 2025)).toBeNull();
  });
});
