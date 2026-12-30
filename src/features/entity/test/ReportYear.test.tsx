import { afterEach, describe, expect, it, vi } from 'vitest';
// The harness first: it loads the store, which the pages' modules expect to exist
import { answerFrom, DISTRICT_ID } from './entityPages';
import { cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { store } from '@/store/store';
import { fetchAllDistrictData } from '@/store/slices/locationSlice';
import { clearFinanceState, fetchStateADM, fetchStateExpenditure, fetchStateRevenue } from '@/store/slices/financeSlice';
import Financials from '@/features/district/components/Financials';
import { FINANCE_FIXTURES, report, STATE_AID_FIXTURES } from './financialsFixtures';

vi.mock('@/services/api/utils/apiUtils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/services/api/utils/apiUtils')>()), fetchData: vi.fn() }));

// Districts' DOE-25 reports don't all come in at once, so the Financials pages show each district's newest:
// here 2024-25, a year after the fiscal year the site shows in tests (2023-24), or 2023-24 without one.

const REPORTS = FINANCE_FIXTURES['finance/report?district_id=111'] as unknown[];
// 2024-25: $12M spent, half of it on regular programs, and $15M received
const NEWEST = report(2025, [6000000, 3000000, 2000000, 1000000], [9000000, 5000000, 1000000], [3000000, 6000000]);
const rows = (path: string) => FINANCE_FIXTURES[path] as Record<string, unknown>[];

const showTab = async (tab: string, reports: unknown[], stateIsBehind = false) => {
  answerFrom({
    ...FINANCE_FIXTURES,
    ...STATE_AID_FIXTURES,
    'finance/report?district_id=111': reports,
    // New Hampshire's lines and students have the newer year; its total spending doesn't yet
    'finance/state-expenditure': [
      ...rows('finance/state-expenditure'),
      ...(stateIsBehind ? [] : [
        { id: 11, year: 2025, entry_type_id: 1, value: 500000000 },
        { id: 12, year: 2025, entry_type_id: 3, value: 500000000 },
      ]),
    ],
    'finance/state-revenue': [
      ...rows('finance/state-revenue'),
      ...(stateIsBehind ? [] : [{ id: 21, year: 2025, entry_type_id: 1, value: 1000 }]),
    ],
    'finance/state-adm': [...rows('finance/state-adm'), { year: 2025, elementary: 50000, middle: 20000, high: 20000, total: 90000 }],
  });
  // The store keeps the state's figures from one district to the next, so each test loads its own
  await Promise.all([fetchStateExpenditure({}), fetchStateRevenue({}), fetchStateADM({})].map(load => store.dispatch(load as any)));
  await store.dispatch(fetchAllDistrictData(DISTRICT_ID));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[`/district/${DISTRICT_ID}/financials/${tab}`]}>
        <Routes>
          <Route path="/district/:id/financials/:tab?" element={<Financials />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};
const pageText = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const headers = () => screen.getAllByRole('columnheader').map(cell => cell.textContent);

afterEach(() => {
  cleanup();
  store.dispatch(clearFinanceState());
});

describe("The Financials pages' year", () => {
  it('is the newest the district has a report for, past the fiscal year the site shows', async () => {
    await showTab('overall', [...REPORTS, NEWEST]);

    expect(await screen.findByText('24/25 Expenditures: $12.00M')).toBeInTheDocument();
    expect(screen.getByText('24/25 Revenue: $15.00M')).toBeInTheDocument();
    // Cost per pupil comes out later, so it says its own year
    expect(pageText()).toContain('23/24 Cost Per Pupil: $18.4K');
    // Last year's is 2023-24
    expect(pageText()).toContain('Increased 20.0% Last Year ($10.00M).');
    // Beside the state through 2023-24, the latest year of its total spending: $8M to $10M, and $1.9B to $2B
    expect(pageText()).toContain('Over 1 Year to 23/24, Costs Increased Faster than the State Average.');
    expect(pageText()).toContain('District Annual Change of 25.0% vs. State Avg. 5.3%.');
    // The breakdown is beside the state's in 2024-25: 75% on instruction, and the state's 50%
    expect(screen.getByRole('row', { name: /^Instruction 75\.0% 50\.0%/ })).toBeInTheDocument();
    expect(headers().filter(header => header?.startsWith('State'))).toEqual(['State', 'State', 'State']);
  });

  it("names the state's year beside it when the statewide totals are a year behind", async () => {
    await showTab('overall', [...REPORTS, NEWEST], true);

    expect(await screen.findByText('24/25 Expenditures: $12.00M')).toBeInTheDocument();
    // Its spending and its revenue are in 2023-24; cost per pupil is the same year as the district's
    expect(headers().filter(header => header?.startsWith('State'))).toEqual(['State 23/24', 'State 23/24', 'State']);
    expect(screen.getByRole('row', { name: /^Instruction 75\.0% 80\.0%/ })).toBeInTheDocument();
    // 60% of the district's $15M is local, and 60% of the state's $10,000 in 2023-24
    expect(screen.getByRole('row', { name: /^Local 60\.0% 60\.0%/ })).toBeInTheDocument();
  });

  it("is the site's fiscal year for a district whose newer report isn't in", async () => {
    await showTab('overall', REPORTS);

    expect(await screen.findByText('23/24 Expenditures: $10.00M')).toBeInTheDocument();
    expect(pageText()).toContain('Over 1 Year, Costs Increased Faster than the State Average.');
    // Beside the state's in 2023-24, though New Hampshire has newer lines
    expect(screen.getByRole('row', { name: /^Instruction 80\.0% 80\.0%/ })).toBeInTheDocument();
  });

  it('is the same on the tables of lines and the balance sheet', async () => {
    await showTab('expenditures', [...REPORTS, NEWEST]);
    await screen.findByText('Expenditure Breakdown');
    expect(headers()).toEqual(expect.arrayContaining(['24/25 Spend', '23/24 Spend']));
    cleanup();

    await showTab('revenues', [...REPORTS, NEWEST]);
    await screen.findByText('Revenue Breakdown');
    expect(headers()).toEqual(expect.arrayContaining(['24/25 Revenue', '23/24 Revenue']));
    cleanup();

    await showTab('state-aid', [...REPORTS, NEWEST]);
    expect(await screen.findByRole('heading', { name: /^State Aid in 24\/25/ })).toBeInTheDocument();
  });

  it("shows a district's only report by itself, with nothing to compare it with", async () => {
    await showTab('expenditures', [NEWEST]);

    await screen.findByText('Expenditure Breakdown');
    expect(headers()).toEqual(expect.arrayContaining(['24/25 Spend', '% of Total Budget']));
    expect(pageText()).not.toContain('Previous');
    expect(screen.queryByRole('button', { name: 'percentage view' })).not.toBeInTheDocument();
  });
});
