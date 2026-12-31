import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { store } from '@/store/store';
import { financeApi } from '@/services/api/endpoints/finances';
import PropertyTaxes from '../pages/PropertyTaxes';
import { billHistory, combinedSpending, generalFundShares, roundToTotal, schoolDollars, stateTaxAverage, taxBill, taxDistricts, TownTaxYear, typicalAssessed, withNewestRates } from '../utils/taxDollars';

const type = (id: number, account: string, name: string, superCategory = 'General Fund - Elementary Expenditures') => ({
  id, name, page: '', line: '', account_no: account, category: { id: 1, name: '', super_category: { id: 1, name: superCategory } },
});
const TYPES = [
  type(1, '1100', 'Regular Programs'), type(2, '1200', 'Special Programs'), type(3, '2600', 'Operation/Maintenance of Plant'),
  type(4, '5250', 'Trust/Agency Funds', 'General Fund - Other Financing Uses'),
  type(5, '1100', 'Regular Programs', 'Special Revenue Fund - Elementary Expenditures'),
  type(6, '1800', 'Community Service Programs'), type(7, '2800', 'Central'),
];
const report = (year: number, values: Record<number, number>) => ({
  doe_form: { year }, expenditures: Object.entries(values).map(([id, value]) => ({ entry_type_id: Number(id), value })),
});
// Conway's 2025 rates
const CONWAY = { municipal_rate: 2.5, county_rate: 0.81, local_education_rate: 7.12, state_education_rate: 1.11, total_rate: 11.54, assessed_valuation: 2000e6 };
// Ten years before: half the value in town, so a home assessed at half as much, and a higher rate
const CONWAY_2015 = { municipal_rate: 5, county_rate: 1, local_education_rate: 9.5, state_education_rate: 2.5, total_rate: 18, assessed_valuation: 1000e6 };
const taxYear = (overrides: Partial<TownTaxYear> = {}): TownTaxYear => ({
  town_id: 113, town_name: 'Conway', tax_year: 2025, district_id: 113, district_name: 'Conway', dra: CONWAY,
  doe: { cooperative_district_id: null, cooperative_district_name: null, local_education_tax: 1000, cooperative_shares: [] }, ...overrides,
});

// Two towns: Conway's rates, assessed at 80% of market value, where 100 homeowners live; and $20 per $1,000, half of it for
// schools, at full value, where 300 do. Conway has far more property, which doesn't count for more
const PEOPLE = (households: number, value: number, students: number) => ({ households, owner_occupied_pct: 50, equalized_valuation: value, resident_students: students });
const TOWN = { town_id: 113, name: 'Conway', districts: ['Conway'], ...CONWAY, equalization_ratio: 80, median_home_value: 400000, acs_release: '2020-2024', ...PEOPLE(200, 4000e6, 1000) };
const OTHER_TOWN = { ...TOWN, town_id: 1, name: 'Berlin', municipal_rate: 8, county_rate: 2, local_education_rate: 9, state_education_rate: 1, total_rate: 20, equalization_ratio: 100, ...PEOPLE(600, 1000e6, 1500) };
// Part of a town the DOE counts apart: neither listed nor counted twice
const PART = { ...OTHER_TOWN, town_id: 2, name: 'Penacook', part_of: 'Concord' };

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

  it('gives staff benefits their own line where a district reports them as a central cost, from the year it began', () => {
    const conway = (year: number) => generalFundShares({ doe_form: { year, district_id: 113 }, expenditures: [{ entry_type_id: 1, value: 80 }, { entry_type_id: 7, value: 20 }] }, TYPES as any)!;
    expect(conway(2026)).toEqual({ teaching: 0.8, benefits: 0.2 });
    expect(conway(2023)).toEqual({ teaching: 0.8, district: 0.2 });
    // Not $0 for the state, whose districts count them in the other lines
    const rows = schoolDollars(1000, [{ share: 1, spending: conway(2026) }], { dollars: 1000, spending: { teaching: 0.9, district: 0.1 } });
    expect(rows.map(row => [row.label, row.dollars, row.compareDollars])).toEqual([['Teaching', 800, 900], ['Staff Benefits', 200, null], ['District Offices and Technology', 0, 100]]);
  });

  it("sets each beside the state's: the average homeowner's taxes, and the same money spent as its districts spend theirs", () => {
    const state = stateTaxAverage([TOWN, OTHER_TOWN, PART])!;
    // A quarter of homeowners at $9.232 per $1,000 of market value (80% of $11.54), the rest at $20
    expect(state.marketRate).toBeCloseTo(17.308, 6);
    expect(state.schools).toBeCloseTo((100 * (0.25 * 0.8 * 8.23 + 0.75 * 10)) / 17.308, 6);
    expect(state.valuePerStudent).toBe(2e6);
    expect(state.schools + state.town + state.county).toBeCloseTo(100, 6);
    const rows = schoolDollars(1000, [{ share: 1, spending: { teaching: 0.7, buildings: 0.3 } }], { dollars: 1000, spending: { teaching: 0.6, buildings: 0.2, buses: 0.195, other: 0.005 } });
    // Buses, which the town's district has none of, since the state's are 1% or more
    expect(rows.map(row => [row.label, row.dollars, row.compareDollars])).toEqual([['Teaching', 700, 600], ['Buildings', 300, 200], ['Buses', 0, 195]]);
  });

  it("puts next year's rates on the towns that have them, moving the assessment ratio where a town revalued", () => {
    const year = (tax_year: number, town_id: number, value: number) => taxYear({ town_id, tax_year, dra: { ...CONWAY_2015, assessed_valuation: value } });
    const [conway, berlin, penacook] = withNewestRates([TOWN, OTHER_TOWN, PART], 2025, [year(2025, 113, 2000e6), year(2026, 113, 2500e6), year(2025, 1, 1000e6), year(2026, 1, 1020e6)]);
    expect([conway.tax_year, conway.total_rate, conway.revalued, conway.equalization_ratio]).toEqual([2026, 18, true, 100]);
    expect([berlin.tax_year, berlin.revalued, berlin.equalization_ratio]).toEqual([2026, false, 100]);
    // New building counts as more property for each student; a revaluation doesn't
    expect([conway.equalized_valuation, berlin.equalized_valuation]).toEqual([4000e6, 1020e6]);
    expect(penacook).toEqual({ ...PART, tax_year: 2025, revalued: false });
  });

  it("figures a typical home's newest assessed value from the survey's middle year, through the revaluations since", () => {
    const year = (tax_year: number, value: number, equalization_ratio: number | null) => taxYear({ tax_year, dra: { ...CONWAY, assessed_valuation: value, equalization_ratio } });
    const years = [year(2022, 1000e6, 60), year(2023, 1500e6, 95), year(2024, 1530e6, 85), year(2025, 1540e6, 80), year(2026, 1550e6, null)];
    // $400,000 at 60%, then up by half
    expect(typicalAssessed(TOWN, years, 2026)).toBe(360000);
    expect(typicalAssessed(TOWN, years, 2022)).toBe(240000);
    expect(typicalAssessed(TOWN, years.slice(1), 2026)).toBeNull();
  });

  it('follows one home back through revaluations, but not through ordinary growth in the town', () => {
    const year = (tax_year: number, value: number | null, dra = {}) => taxYear({ tax_year, dra: { ...CONWAY, ...dra, assessed_valuation: value } });
    const history = billHistory([
      year(2026, 9000e6), year(2025, 2000e6), year(2024, 1960e6), year(2023, 980e6, { municipal_rate: 5 }), taxYear({ tax_year: 2022, dra: null }), year(2021, 970e6), year(2020, null), year(2019, 960e6),
    ], 2025, 400000);
    // Up 2% in 2025, new building; doubled in 2024, a revaluation; nothing after the page's year, without rates, or before a year with no
    // town value to follow the home through
    expect(history.map(row => [row.year, row.town])).toEqual([[2021, 500], [2023, 1000], [2024, 1000], [2025, 1000]]);
    expect(history[history.length - 1]).toEqual({ year: 2025, ...taxBill(CONWAY, 400000) });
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
    expect(combinedSpending([{ share: 0.5, spending: { teaching: 1 } }, { share: 0.5, spending: { teaching: 0.5, buildings: 0.5 } }])).toEqual({ teaching: 0.75, buildings: 0.25 });
  });
});

const MODEL = { baseline: { tax_year: 2025 }, national: [], revenue_sources: [], towns: [TOWN, OTHER_TOWN, PART] };
const Address = () => <p>Address: {useLocation().search}</p>;
// The page writes its choices to the address bar
const show = (entry: string) => {
  window.history.replaceState(null, '', entry);
  return render(<Provider store={store}><BrowserRouter><PropertyTaxes /><Address /></BrowserRouter></Provider>);
};

// The API's rows for a town, or every town in a year
const rates = (...rows: TownTaxYear[]) => async ({ town_id, year }: { town_id?: number; year?: string }) =>
  rows.filter(row => (town_id === undefined || row.town_id === town_id) && (year === undefined || row.tax_year === Number(year)));

// The first renders can take more than the default waits while the rest of the suite runs
const SLOW = { timeout: 8000 };
describe('Where Do Your Property Taxes Go?', { timeout: 20000 }, () => {
  beforeEach(() => {
    vi.spyOn(financeApi, 'getStateShareModel').mockResolvedValue(MODEL);
    vi.spyOn(financeApi, 'getTownPropertyTax').mockImplementation(rates(taxYear()));
    vi.spyOn(financeApi, 'getEntryTypes').mockResolvedValue({ expenditure_entry_types: TYPES });
    // No statewide totals yet for the year asked first
    vi.spyOn(financeApi, 'getStateExpenditure').mockResolvedValueOnce([]).mockResolvedValue([{ entry_type_id: 1, value: 50 }, { entry_type_id: 2, value: 30 }, { entry_type_id: 3, value: 20 }]);
    vi.spyOn(financeApi, 'getFinanceData').mockResolvedValue([report(2026, { 1: 60, 2: 25, 3: 15 })]);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("opens to a town and home from its link, and follows a new home value", async () => {
    show('/property-taxes?town=conway&home=400000');
    expect(await screen.findByRole('heading', { name: 'Your 2025 Property Tax: $4,616' }, SLOW)).toBeInTheDocument();
    // SWEPT is counted with the schools, and named
    expect(screen.getByText(/The schools' part includes \$444 of Statewide Education Property Tax \(SWEPT\)\..*Conway collects it for its own schools\./s)).toBeInTheDocument();
    const spending = within(screen.getByRole('region', { name: 'What Your $3,292 for Schools Pays For' }));
    expect(spending.getAllByRole('listitem').slice(0, 3).map(row => row.textContent)).toEqual([
      'Teaching$1,975State Average $1,646', 'Special Education$823State Average $988', 'Buildings$494State Average $658',
    ]);
    // $500,000 of market value at $17.308 per $1,000
    expect(screen.getByText(/At the rate the average New Hampshire homeowner pays/)).toHaveTextContent(
      'a home with the same market value (about $500,000) would pay $8,654. One reason rates differ is how much property a town has to tax: Conway has about $4.0 million of it for each public school student, and the state $2.0 million.');
    expect(screen.getByText('71% (state average 53%)')).toBeInTheDocument();
    expect(spending.getByRole('link', { name: "See Conway School District's Financials" })).toHaveAttribute('href', '/district/113/financials');
    expect(financeApi.getFinanceData).toHaveBeenCalledWith({ district_id: 113, year: '2026' });

    await userEvent.clear(screen.getByLabelText('Home Value (Assessed)'));
    expect(screen.getByText("Enter Your Home's Assessed Value.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Home Value (Assessed)'), '200000');
    expect(screen.getByRole('heading', { name: 'Your 2025 Property Tax: $2,308' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Address: ?town=conway&home=200000')).toBeInTheDocument());
  });

  it('shows the same home\'s bill by year, and what its school taxes paid for ten years earlier', async () => {
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear({ tax_year: 2015, dra: CONWAY_2015 }), taxYear()));
    vi.mocked(financeApi.getFinanceData).mockImplementation(async ({ year }: any) => [year === '2016' ? report(2016, { 1: 50, 2: 25, 3: 25 }) : report(2026, { 1: 60, 2: 25, 3: 15 })]);
    show('/property-taxes?town=113&home=400000');
    // $200,000 at $18 per $1,000 then
    const history = within(await screen.findByRole('region', { name: "This Home's Property Tax by Year" }, SLOW));
    expect(history.getByText(/^The bill is up 28% since 2015, from \$3,600 to \$4,616\. After inflation, it's down \d+%\./)).toHaveTextContent("The schools' part is up 37%, the town's is unchanged and the county's is up 62%.");
    const spending = within(screen.getByRole('region', { name: 'What Your $3,292 for Schools Pays For' }));
    expect(spending.getAllByRole('listitem')[0]).toHaveTextContent('State Average');
    await userEvent.click(spending.getByRole('button', { name: 'Ten Years Earlier' }));
    // $2,400 of school taxes then
    expect(spending.getAllByRole('listitem').slice(0, 3).map(row => row.textContent)).toEqual(['Teaching$1,9752015 $1,200', 'Special Education$8232015 $600', 'Buildings$4942015 $600']);
    expect(spending.getByText(/2015 is what this home's \$2,400 of school taxes paid for then, in that year's dollars\. Prices have risen \d+% since\./)).toBeInTheDocument();
    // In 2025's dollars: prices up from 237.0 to 321.9 on the CPI
    await userEvent.click(spending.getByRole('button', { name: 'Adjust For Inflation', pressed: false }));
    expect(spending.getAllByRole('listitem').slice(0, 3).map(row => row.textContent)).toEqual(['Teaching$1,9752015 $1,630', 'Special Education$8232015 $815', 'Buildings$4942015 $815']);
    expect(spending.getByText(/\$2,400 of school taxes paid for then, \$3,260 in 2025's dollars\./)).toBeInTheDocument();
    // Only beside an earlier year
    await userEvent.click(spending.getByRole('button', { name: 'State Average' }));
    expect(spending.queryByRole('button', { name: 'Adjust For Inflation' })).not.toBeInTheDocument();
  });

  it("uses the newest tax rate with the last year's districts and spending reports, and says so", async () => {
    // Up to $12.23, with the town's value up 25%, a revaluation; the DOE's figures come later
    const next = taxYear({ tax_year: 2026, district_id: null, district_name: null, doe: null,
      dra: { municipal_rate: 3.52, county_rate: 0.93, local_education_rate: 6.63, state_education_rate: 1.15, total_rate: 12.23, assessed_valuation: 2500e6 } });
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear(), next, taxYear({ town_id: 1, town_name: 'Berlin' })));
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByRole('heading', { name: 'Your 2026 Property Tax: $4,892' }, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'What Your $3,112 for Schools Pays For' })).toBeInTheDocument();
    expect(screen.getByText(/The 2026 tax rate pays for the 2026-27 school year, whose spending reports aren't in yet, so this uses 2025-26's\./)).toBeInTheDocument();
    expect(financeApi.getFinanceData).toHaveBeenCalledWith({ district_id: 113, year: '2026' });
    // Assessed at 80% of market value before, and 100% since
    expect(screen.getByText(/Assessed values in Conway changed in 2026, so use your newest bill\./)).toBeInTheDocument();
    expect(screen.getByText(/a home with the same market value \(about \$400,000\)/)).toBeInTheDocument();
    cleanup();

    show('/property-taxes?town=1&home=100000');
    expect(await screen.findByText("Berlin's 2026 tax rate isn't in yet, so this is its 2025 bill.", {}, SLOW)).toBeInTheDocument();
  });

  it("starts at the town's typical home, and lists only whole towns", async () => {
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear({ tax_year: 2022, dra: { ...CONWAY, equalization_ratio: 75 } }), taxYear()));
    show('/property-taxes');
    expect(await screen.findByText('Pick Your Town to See Where Your Taxes Go.', {}, SLOW)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Town'));
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Conway', 'Berlin']);
    await userEvent.click(screen.getByRole('option', { name: 'Conway' }));
    await waitFor(() => expect(screen.getByLabelText('Home Value (Assessed)')).toHaveValue('300,000'), SLOW);
    expect(screen.getByText(/A typical home in Conway was assessed at about \$300,000 in 2025, by our estimate\./)).toBeInTheDocument();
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
