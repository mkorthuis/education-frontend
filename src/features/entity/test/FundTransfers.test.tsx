import { beforeEach, describe, expect, it, vi } from 'vitest';
// The harness first: it loads the store, which the pages' modules expect to exist
import { answerFrom, DISTRICT_ID, downloadExcel, row, sheet } from './entityPages';
import { render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { store } from '@/store/store';
import { fetchAllDistrictData } from '@/store/slices/locationSlice';
import Financials from '@/features/district/components/Financials';
import { FINANCE_FIXTURES } from './financialsFixtures';

vi.mock('@/services/api/utils/apiUtils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/services/api/utils/apiUtils')>()), fetchData: vi.fn() }));
vi.mock('@/features/state/utils/excel', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/features/state/utils/excel')>()), downloadWorkbook: vi.fn() }));

// Concord in 2023-24, the year the site shows in tests: $13.5M of revenue, $7M of it local, and $10M spent.
// Its general fund also put $140,000 into a trust fund, which the general fund reports as spending and the
// trust fund as revenue, and New Hampshire's totals have every district's transfers. Neither is revenue or
// spending: the money is counted when it comes in and when it's spent.

const ENTRY_TYPES = FINANCE_FIXTURES['finance/entry-types'] as Record<string, any>;
const REPORTS = FINANCE_FIXTURES['finance/report?district_id=111'] as any[];
const TRANSFER = 82;
const TRANSFER_OUT = 51;

const renderFinancials = async (tab: string) => {
  await store.dispatch(fetchAllDistrictData(DISTRICT_ID));
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/district/${DISTRICT_ID}/financials/${tab}`]}>
        <Routes>
          <Route path="/district/:id/financials/:tab?" element={<Financials />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

beforeEach(() => answerFrom({
  ...FINANCE_FIXTURES,
  'finance/entry-types': {
    ...ENTRY_TYPES,
    revenue_entry_types: [
      ...ENTRY_TYPES.revenue_entry_types,
      {
        id: TRANSFER, name: 'Trans from General Fund', page: '', account_no: '5210', line: '',
        category: { id: 30, name: 'Interfund Transfers', super_category: { id: 5, name: 'Other Financing Sources' } },
      },
    ],
    expenditure_entry_types: [
      ...ENTRY_TYPES.expenditure_entry_types,
      {
        id: TRANSFER_OUT, name: 'Trust/Agency Funds', page: '', account_no: '5250', line: '',
        category: { id: 31, name: 'Fund Transfers', super_category: { id: 2, name: 'General Fund - Other Financing Uses' } },
      },
    ],
  },
  'finance/report?district_id=111': [
    REPORTS[0],
    {
      ...REPORTS[1],
      revenues: [...REPORTS[1].revenues, { id: 9002, entry_type_id: TRANSFER, fund_type_id: 1, value: 140000 }],
      expenditures: [...REPORTS[1].expenditures, { id: 9003, entry_type_id: TRANSFER_OUT, fund_type_id: 1, value: 140000 }],
    },
  ],
  'finance/state-revenue': [
    ...(FINANCE_FIXTURES['finance/state-revenue'] as unknown[]),
    { id: 9, year: 2024, entry_type_id: TRANSFER, value: 5000 },
  ],
  'finance/state-expenditure': [
    ...(FINANCE_FIXTURES['finance/state-expenditure'] as unknown[]),
    { id: 9, year: 2024, entry_type_id: TRANSFER_OUT, value: 50000000 },
  ],
}));

describe('Transfers between a district\'s own funds', () => {
  it("aren't in the Overall tab's spending, the district's or the state's", async () => {
    await renderFinancials('overall');

    expect((await screen.findByText(/23\/24 Expenditures:/)).textContent).toBe('23/24 Expenditures: $10.00M');
    // The cost breakdown's shares: the district's 80% on instruction, and the state's, $1.2B of $1.5B
    const { sheets } = await downloadExcel();
    expect(row(sheet(sheets, 'Spending Breakdown'), 'Instruction')).toEqual(['Instruction', 0.8, 0.8, 8000, 16000]);
    expect(row(sheet(sheets, 'Spending By Year'), '2023-24').slice(0, 2)).toEqual(['2023-24', 10000000]);
    expect(sheet(sheets, 'Expenditure Breakdown').rows.map(entry => entry[2])).not.toContain('Trust/Agency Funds');
  });

  it("aren't on the Expenditures tab, which says how much was left out", async () => {
    await renderFinancials('expenditures');
    await screen.findByText('Expenditure Breakdown');

    expect(screen.getByText(/^Not counted:/).textContent?.replace(/\s+/g, ' ')).toBe(
      "Not counted: $140.0K moved between the district's own funds in 23/24, such as deposits into its trust funds. The money is counted when it's spent.",
    );
  });

  it("aren't in the revenue card's totals or shares, the district's or the state's", async () => {
    await renderFinancials('overall');
    await screen.findByText(/23\/24 Revenue:/);

    expect(screen.getByText(/23\/24 Revenue:/).textContent).toBe('23/24 Revenue: $13.50M');
    // $7M of $13.5M, not of $13.64M
    expect((document.body.textContent ?? '').replace(/\s+/g, ' ')).toContain('Local Funding: 51.9% Today vs 75.0% in 22/23.');
    // New Hampshire's local share: $6,000 of $10,000, not of $15,000
    const local = screen.getAllByRole('rowheader', { name: 'Local' }).map(cell => cell.closest('tr')!.textContent);
    expect(local).toContain('Local51.9%60.0%');
  });

  it("aren't on the Revenues tab, which says how much was left out", async () => {
    await renderFinancials('revenues');
    await screen.findByText('Revenue Breakdown');

    expect(screen.queryByText('Trans from General Fund')).not.toBeInTheDocument();
    expect(within(screen.getByText('Total Revenue').closest('tr')!).getByText('$13.50M')).toBeInTheDocument();
    expect(screen.getByText(/^Not counted:/).textContent?.replace(/\s+/g, ' ')).toBe(
      "Not counted: $140.0K moved between the district's own funds in 23/24, such as deposits into its trust funds. The money was counted when it came in.",
    );
  });

  it("aren't in the download's revenue, the district's or the state's", async () => {
    await renderFinancials('overall');
    const { sheets } = await downloadExcel();

    expect(row(sheet(sheets, 'Revenue By Year'), '2023-24')).toEqual([
      '2023-24', 13500000, 7000000, 6000000, 500000, 0, 7000000 / 13500000, 6000000 / 13500000, 500000 / 13500000, 0, 0.6, 0.3, 0.1, 0,
    ]);
    expect(sheet(sheets, 'Revenue Breakdown').rows.map(entry => entry[2])).not.toContain('Trans from General Fund');
  });
});
