import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { store } from '@/store/store';
import { financeApi } from '@/services/api/endpoints/finances';
import PropertyTaxes from '../pages/PropertyTaxes';
import { generalFundShares, roundToTotal, schoolDollars, taxBill, taxDistricts, TownTaxYear } from '../utils/taxDollars';

const type = (id: number, account: string, name: string, superCategory = 'General Fund - Elementary Expenditures') => ({
  id, name, page: '', line: '', account_no: account, category: { id: 1, name: '', super_category: { id: 1, name: superCategory } },
});
const TYPES = [
  type(1, '1100', 'Regular Programs'), type(2, '1200', 'Special Programs'), type(3, '2600', 'Operation/Maintenance of Plant'),
  type(4, '5250', 'Trust/Agency Funds', 'General Fund - Other Financing Uses'),
  type(5, '1100', 'Regular Programs', 'Special Revenue Fund - Elementary Expenditures'),
  type(6, '1800', 'Community Service Programs'),
];
const report = (year: number, values: Record<number, number>) => ({
  doe_form: { year }, expenditures: Object.entries(values).map(([id, value]) => ({ entry_type_id: Number(id), value })),
});
// Conway's 2025 rates
const CONWAY = { municipal_rate: 2.5, county_rate: 0.81, local_education_rate: 7.12, state_education_rate: 1.11, total_rate: 11.54 };
const taxYear = (overrides: Partial<TownTaxYear> = {}): TownTaxYear => ({
  town_id: 113, town_name: 'Conway', tax_year: 2025, district_id: 113, district_name: 'Conway', dra: CONWAY,
  doe: { cooperative_district_id: null, cooperative_district_name: null, local_education_tax: 1000, cooperative_shares: [] }, ...overrides,
});

describe('Tax dollars', () => {
  it('splits the bill in whole dollars that add up', () => {
    expect(taxBill(CONWAY, 400000)).toEqual({ total: 4616, schools: 3292, town: 1000, county: 324, stateSchools: 444 });
    expect(roundToTotal([1.4, 1.4, 1.2], 4)).toEqual([2, 1, 1]);
  });

  it("counts what a district spends from its general fund, not grants or money moved between its funds", () => {
    const shares = generalFundShares(report(2026, { 1: 60, 2: 20, 3: 15, 4: 500, 5: 300, 6: 5 }), TYPES as any)!;
    expect(shares).toEqual({ teaching: 0.6, special: 0.2, buildings: 0.15, other: 0.05 });
    expect(generalFundShares(report(2026, { 4: 500 }), TYPES as any)).toBeNull();
  });

  it('divides school taxes between a town\'s own district and its cooperative', () => {
    const exeter = taxYear({ district_id: 173, district_name: 'Exeter', doe: {
      cooperative_district_id: null, cooperative_district_name: null, local_education_tax: 1000,
      cooperative_shares: [{ district_id: 172, district_name: 'Exeter Region Cooperative', local_education_tax: 600 }],
    } });
    expect(taxDistricts(exeter).map(({ name, share }) => [name, share])).toEqual([['Exeter', 0.4], ['Exeter Region Cooperative', 0.6]]);
    // A town wholly in a cooperative, which the tax data lists only as one (Randolph)
    const randolph = taxYear({ district_id: null, district_name: null, doe: { cooperative_district_id: 203, cooperative_district_name: 'Gorham Randolph Shelburne Cooperative', local_education_tax: 1000, cooperative_shares: [] } });
    expect(taxDistricts(randolph)).toEqual([{ district_id: 203, name: 'Gorham Randolph Shelburne Cooperative', share: 1 }]);
    const rows = schoolDollars(1000, [{ share: 0.4, spending: { teaching: 1 } }, { share: 0.6, spending: { teaching: 0.5, buildings: 0.5 } }]);
    expect(rows.map(row => [row.label, row.dollars])).toEqual([['Teaching', 700], ['Buildings', 300]]);
  });
});

const TOWN = { town_id: 113, name: 'Conway', districts: ['Conway'], ...CONWAY, equalization_ratio: 83.72, median_home_value: 400000 };
const MODEL = { baseline: { tax_year: 2025 }, national: [], revenue_sources: [], towns: [TOWN, { ...TOWN, town_id: 1, name: 'Penacook', part_of: 'Concord' }] };
const Address = () => <p>Address: {useLocation().search}</p>;
// The page writes its choices to the address bar
const show = (entry: string) => {
  window.history.replaceState(null, '', entry);
  return render(<Provider store={store}><BrowserRouter><PropertyTaxes /><Address /></BrowserRouter></Provider>);
};

// The first renders can take more than the default waits while the rest of the suite runs
const SLOW = { timeout: 8000 };
describe('Where Do Your Property Taxes Go?', { timeout: 20000 }, () => {
  beforeEach(() => {
    vi.spyOn(financeApi, 'getStateShareModel').mockResolvedValue(MODEL);
    vi.spyOn(financeApi, 'getTownPropertyTax').mockResolvedValue([taxYear()]);
    vi.spyOn(financeApi, 'getEntryTypes').mockResolvedValue({ expenditure_entry_types: TYPES });
    vi.spyOn(financeApi, 'getFinanceData').mockResolvedValue([report(2026, { 1: 60, 2: 25, 3: 15 })]);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("opens to a town and home from its link, and follows a new home value", async () => {
    show('/property-taxes?town=conway&home=400000');
    expect(await screen.findByRole('heading', { name: 'Your 2025 Property Tax: $4,616' }, SLOW)).toBeInTheDocument();
    // SWEPT is counted with the schools, and named
    expect(screen.getByText(/The schools' part includes \$444 of Statewide Education Property Tax \(SWEPT\)\..*Conway collects it for its own schools\./s)).toBeInTheDocument();
    const spending = within(screen.getByRole('region', { name: 'What Your $3,292 for Schools Pays For' }));
    expect(spending.getAllByRole('listitem').slice(0, 3).map(row => row.textContent)).toEqual(['Teaching$1,975', 'Special Education$823', 'Buildings$494']);
    expect(spending.getByRole('link', { name: "See Conway School District's Financials" })).toHaveAttribute('href', '/district/113/financials');
    expect(financeApi.getFinanceData).toHaveBeenCalledWith({ district_id: 113, year: '2026' });

    await userEvent.clear(screen.getByLabelText('Home Value (Assessed)'));
    expect(screen.getByText("Enter Your Home's Assessed Value.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Home Value (Assessed)'), '200000');
    expect(screen.getByRole('heading', { name: 'Your 2025 Property Tax: $2,308' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Address: ?town=conway&home=200000')).toBeInTheDocument());
  });

  it("starts at the town's typical home, and lists only whole towns", async () => {
    show('/property-taxes');
    expect(await screen.findByText('Pick Your Town to See Where Your Taxes Go.', {}, SLOW)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Town'));
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Conway']);
    await userEvent.click(screen.getByRole('option', { name: 'Conway' }));
    await waitFor(() => expect(screen.getByLabelText('Home Value (Assessed)')).not.toHaveValue(''));
  });

  it("uses the year before's spending when a report isn't in, and says so; without one, shows only the bill", async () => {
    const missing = Object.assign(new Error('missing'), { response: { status: 404 } });
    vi.mocked(financeApi.getFinanceData).mockReset().mockRejectedValueOnce(missing).mockResolvedValueOnce([report(2025, { 1: 60, 2: 40 })]);
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByText(/Conway's 2025-26 report isn't in yet, so its spending is from 2024-25\./, {}, SLOW)).toBeInTheDocument();
    cleanup();

    vi.mocked(financeApi.getFinanceData).mockReset().mockRejectedValue(missing);
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByText(/has no spending report for Conway School District/, {}, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your 2025 Property Tax: $4,616' })).toBeInTheDocument();
  });
});
