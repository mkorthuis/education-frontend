import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// The harness first: it loads the store, which the pages' modules expect to exist
import { answerFrom, DISTRICT_ID } from './entityPages';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { store } from '@/store/store';
import { fetchAllDistrictData } from '@/store/slices/locationSlice';
import { setInflationAdjustment } from '@/store/slices/financeSlice';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { formatCompactNumber } from '@/utils/formatting';
import Financials from '@/features/district/components/Financials';
import { FINANCE_FIXTURES, report } from './financialsFixtures';

vi.mock('@/services/api/utils/apiUtils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/services/api/utils/apiUtils')>()), fetchData: vi.fn() }));

// The Balance Sheet tab with a balance sheet like Goshen's on June 30, 2025, in 2023-24, the year the site
// shows in tests: the general fund's cash and bills, and $653,314 of trust fund investments ($549,000 a
// year before). Before, the tab added the fund balance into the assets ($1.84M) and called the liabilities
// "Debts".

const entryType = (id: number, name: string, category: [number, string], superCategory: [number, string]) => ({
  id, name, page: '', account_no: '', line: '', category: { id: category[0], name: category[1], super_category: { id: superCategory[0], name: superCategory[1] } },
});
const ASSETS: [number, string] = [1, 'Assets'];
const LIABILITIES: [number, string] = [2, 'Liabilities'];
const FUND_EQUITY: [number, string] = [3, 'Fund Equity'];
const GENERAL = 1;
const TRUST = 5;
// Entry type, fund and value on June 30, 2024
const LINES: [number, number, number][] = [
  [1, GENERAL, 280417],
  [2, TRUST, 653314],
  [18, GENERAL, 24382],
  [28, GENERAL, 100000],
  [30, GENERAL, 54471],
  [33, GENERAL, 101564],
  [31, TRUST, 653314],
];
// A year before, the trust fund's $549,000
const linesIn = (year: number) => (year === 2024 ? LINES : LINES.map(([entryTypeId, fund, value]) => [entryTypeId, fund, fund === TRUST ? 549000 : value]));
const ENTRY_TYPES = FINANCE_FIXTURES['finance/entry-types'] as Record<string, unknown>;

let location = '';
const Location = () => {
  location = `${useLocation().pathname}${useLocation().search}`;
  return null;
};

const renderBalanceSheet = async (search = '') => {
  await store.dispatch(fetchAllDistrictData(DISTRICT_ID));
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/district/${DISTRICT_ID}/financials/balance-sheet${search}`]}>
        <Routes>
          <Route path="/district/:id/financials/:tab?" element={<><Financials /><Location /></>} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

// A row of the balance sheet table, its row header first
const rowText = (row: HTMLElement) => Array.from(row.querySelectorAll('th, td')).map(cell => cell.textContent);

beforeEach(() => answerFrom({
  ...FINANCE_FIXTURES,
  'finance/entry-types': {
    ...ENTRY_TYPES,
    balance_entry_types: [
      entryType(1, 'Cash', [1, 'Current Assets'], ASSETS),
      entryType(2, 'Investments', [1, 'Current Assets'], ASSETS),
      entryType(18, 'Payroll Deductions', [2, 'Current Liabilities'], LIABILITIES),
      entryType(28, 'Reserve for Amts Voted', [5, 'Committed'], FUND_EQUITY),
      entryType(30, 'Unassigned Fund Balance Retained', [5, 'Committed'], FUND_EQUITY),
      entryType(31, 'Reserved for Special Purposes', [6, 'Assigned'], FUND_EQUITY),
      entryType(33, 'Unassigned Fund Balance', [6, 'Assigned'], FUND_EQUITY),
    ],
  },
  'finance/fund-types': {
    ...(FINANCE_FIXTURES['finance/fund-types'] as Record<string, unknown>),
    balance_fund_types: [{ id: GENERAL, state_name: 'General', state_id: 'Fund 10' }, { id: TRUST, state_name: 'Trust/Agency', state_id: 'Fund 70' }],
  },
  'finance/report?district_id=111': [2023, 2024].map(year => ({
    ...report(year, [5000000], [5000000], []),
    balance_sheets: linesIn(year).map(([entryTypeId, fund, value]) => ({ id: entryTypeId * 10 + fund, entry_type_id: entryTypeId, fund_type_id: fund, value })),
  })),
}));

afterEach(() => {
  store.dispatch(setInflationAdjustment(false));
});

describe('Balance Sheet tab', () => {
  it("shows each fund's balance sheet first, each figure opening to its lines", async () => {
    await renderBalanceSheet();

    const summary = within(await screen.findByRole('region', { name: 'June 30, 2024 Balance Sheet' }));
    // Assets = liabilities + balance, in each fund
    const [header, ...rows] = summary.getAllByRole('row');
    expect(within(header).getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Fund', 'Assets', 'Liabilities', 'Balance']);
    expect(rows.map(rowText)).toEqual([
      ['General Fund', '$280.4K', '$24.4K', '$256.0K'],
      ['Trust and Agency Funds', '$653.3K', '$0', '$653.3K'],
      ['All Funds', '$933.7K', '$24.4K', '$909.3K'],
    ]);
    expect(summary.getByText('Sourced from NH DOE-25. Includes only short-term items. Buildings and long-term debt excluded.')).toBeInTheDocument();
    // The trust fund owes nothing: its $0 doesn't open; the totals don't either
    expect(summary.queryByRole('button', { name: '$0, Liabilities, Trust and Agency Funds' })).not.toBeInTheDocument();
    expect(summary.queryByRole('button', { name: /All Funds/ })).not.toBeInTheDocument();

    // The general fund's balance: its types, in place under its row
    const balance = summary.getByRole('button', { name: '$256.0K, Balance, General Fund' });
    await userEvent.click(balance);
    expect(balance).toHaveAttribute('aria-expanded', 'true');
    expect(summary.getAllByRole('row').slice(1, 6).map(rowText)).toEqual([
      ['General Fund', '$280.4K', '$24.4K', '$256.0K'],
      ['Unassigned', '', '', '$101.6K'],
      ['Unassigned, Retained', '', '', '$54.5K'],
      ['Set Aside by Voters', '', '', '$100.0K'],
      ['Trust and Agency Funds', '$653.3K', '$0', '$653.3K'],
    ]);

    // Another figure takes its place; clicking it again closes it
    const assets = summary.getByRole('button', { name: '$280.4K, Assets, General Fund' });
    await userEvent.click(assets);
    expect(balance).toHaveAttribute('aria-expanded', 'false');
    expect(summary.getAllByRole('row').slice(2, 3).map(rowText)).toEqual([['Cash', '$280.4K', '', '']]);
    expect(summary.getByRole('img', { name: 'Money in the bank and on hand.' })).toBeInTheDocument();
    await userEvent.click(assets);
    expect(summary.getAllByRole('row').map(rowText)).toHaveLength(4);
  });

  it('gives the date and the funds short names on phones', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: /max-width:\s*599\.95px/.test(query), media: query, onchange: null,
      addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
    }));
    try {
      await renderBalanceSheet();
      const summary = within(await screen.findByRole('region', { name: '06/30/24 Balance Sheet' }));
      expect(summary.getAllByRole('row').slice(1).map(row => rowText(row)[0])).toEqual(['General', 'Trust + Agency', 'All']);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('charts fund balance by year, by fund, and says why it changed since the year before', async () => {
    await renderBalanceSheet();
    await screen.findByRole('region', { name: 'June 30, 2024 Balance Sheet' });

    // The chart's words for screen readers: every year, and the trust funds' share
    const chart = within(screen.getByRole('figure', { name: 'Fund Balance by Year' }));
    expect(chart.getByText(/^Stacked column chart of fund balance/).textContent).toContain(
      '2022-23: $805.0K, $549.0K of it in trust and agency funds. 2023-24: $909.3K, $653.3K of it in trust and agency funds.',
    );

    // From 2022-23's fund balance, the trust funds' $104.3K, to 2023-24's
    const change = within(screen.getByRole('table', { name: 'Fund balance from 2022-23 to 2023-24' }));
    expect(change.getAllByRole('row').slice(1).map(row => row.textContent)).toEqual([
      '22/23 Fund Balance$805.0K',
      'Trust and Agency Funds: For Special Purposes$549.0K to $653.3K+$104.3K',
      '23/24 Fund Balance$909.3K',
    ]);
    // Not a budget: no shares of one; and no tables of every line's change
    expect(screen.queryByRole('button', { name: /percentage view/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Change in Assets')).not.toBeInTheDocument();
    // What each line is, in a ? beside it rather than a list below
    expect(screen.queryByText('Types of Fund Balance')).not.toBeInTheDocument();
    expect(change.getByRole('img', { name: /^Set aside for a purpose\. In trust funds, the trusts' money\. DOE-25 line: Reserved for Special Purposes\.$/ })).toBeInTheDocument();
  });

  it('shows another year, from its picker or the URL', async () => {
    await renderBalanceSheet();
    await screen.findByRole('region', { name: 'June 30, 2024 Balance Sheet' });

    await userEvent.click(screen.getByRole('combobox', { name: 'School year' }));
    await userEvent.click(screen.getByRole('option', { name: '22/23' }));
    const summary = within(await screen.findByRole('region', { name: 'June 30, 2023 Balance Sheet' }));
    expect(rowText(summary.getByText('Trust and Agency Funds').closest('tr')!)).toEqual(['Trust and Agency Funds', '$549.0K', '$0', '$549.0K']);
    expect(location).toBe(`/district/${DISTRICT_ID}/financials/balance-sheet?year=2023`);
    // Why fund balance changed stays on 2023-24, from 2022-23
    expect(screen.getByRole('table', { name: 'Fund balance from 2022-23 to 2023-24' })).toBeInTheDocument();

    // Back to the site's year, which needs no year in the URL
    await userEvent.click(screen.getByRole('combobox', { name: 'School year' }));
    await userEvent.click(screen.getByRole('option', { name: '23/24' }));
    expect(await screen.findByRole('region', { name: 'June 30, 2024 Balance Sheet' })).toBeInTheDocument();
    expect(location).toBe(`/district/${DISTRICT_ID}/financials/balance-sheet`);
  });

  it('opens at the year in the URL', async () => {
    await renderBalanceSheet('?year=2023');
    expect(await screen.findByRole('region', { name: 'June 30, 2023 Balance Sheet' })).toBeInTheDocument();
  });

  it("restates another year's balance sheet in the site's year's dollars, with Adjust For Inflation", async () => {
    store.dispatch(setInflationAdjustment(true));
    await renderBalanceSheet('?year=2023');

    // The page's title says the figures are in current dollars; the balance sheet's doesn't repeat it
    const summary = within(await screen.findByRole('region', { name: 'June 30, 2023 Balance Sheet' }));
    expect(summary.queryByText(/In Current Dollars/)).not.toBeInTheDocument();
    const inDollarsOf2024 = (value: number) => formatCompactNumber(calculateInflationAdjustedAmount(value, 2023, 2024));
    expect(rowText(summary.getByText('All Funds').closest('tr')!)).toEqual([
      'All Funds', inDollarsOf2024(829417), inDollarsOf2024(24382), inDollarsOf2024(805035),
    ]);
    // Opened, its lines are restated too
    await userEvent.click(summary.getByRole('button', { name: `${inDollarsOf2024(549000)}, Assets, Trust and Agency Funds` }));
    expect(rowText(summary.getByText('Investments').closest('tr')!)).toEqual(['Investments', inDollarsOf2024(549000), '', '']);
    // Why fund balance changed starts from 2022-23's, restated too: the steps are the change beyond inflation
    const change = within(screen.getByRole('table', { name: 'Fund balance from 2022-23 to 2023-24' }));
    expect(change.getAllByRole('row')[1].textContent).toBe(`22/23 Fund Balance${inDollarsOf2024(805035)}`);
  });
});
