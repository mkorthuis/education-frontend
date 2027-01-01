import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { askForTown, store } from '@/store/store';
import { enrollmentApi } from '@/services/api/endpoints/enrollments';
import { financeApi } from '@/services/api/endpoints/finances';
import { locationApi } from '@/services/api/endpoints/locations';
import PropertyTaxes from '../pages/PropertyTaxes';
import { addedProperty, bothAlike, combinedSpending, earlierBill, generalFund, roundToTotal, schoolDollars, sharesOf, spendingSections, stateTaxAverage, taxBill, taxDistricts, schoolTaxesRaised, TownTaxYear, typicalAssessed, villageTaxes, withNewestRates } from '../utils/taxDollars';
import { NoteFacts, spendingNotes, tuitionTip } from '../utils/spendingNotes';
import { schoolsVsState, schoolTaxReason, schoolTaxStory, change, compactDollars, otherMoney, schoolStory } from '../utils/tenYears';

const type = (id: number, account: string, name: string, superCategory = 'General Fund - Elementary Expenditures') => ({
  id, name, page: '', line: '', account_no: account, category: { id: 1, name: '', super_category: { id: 1, name: superCategory } },
});
const TYPES = [
  type(1, '1100', 'Regular Programs'), type(2, '1200', 'Special Programs'), type(3, '2600', 'Operation/Maintenance of Plant'),
  type(4, '5250', 'Trust/Agency Funds', 'General Fund - Other Financing Uses'),
  type(5, '1100', 'Regular Programs', 'Special Revenue Fund - Elementary Expenditures'),
  type(6, '1800', 'Community Service Programs'), type(7, '2800', 'Central'),
];
const report = (year: number, values: Record<number, number>, more = {}) => ({
  doe_form: { year }, expenditures: Object.entries(values).map(([id, value]) => ({ entry_type_id: Number(id), value })), ...more,
});
const tuition = (regular: number, vocational = 0) => ({ tuition_paid: [{ program: 'regular', amount: regular }, { program: 'vocational', amount: vocational }, { program: 'special', amount: 1 }] });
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
    const shares = sharesOf(generalFund(report(2026, { 1: 60, 2: 20, 3: 15, 4: 500, 5: 300, 6: 5 }), TYPES as any));
    expect(shares).toEqual({ teaching: 0.6, special: 0.2, buildings: 0.15, other: 0.05 });
    expect(sharesOf(generalFund(report(2026, { 4: 500 }), TYPES as any))).toBeNull();
  });

  it('gives staff benefits their own line where a district reports them as a central cost, from the year it began', () => {
    const conway = (year: number) => sharesOf(generalFund({ doe_form: { year, district_id: 113 }, expenditures: [{ entry_type_id: 1, value: 80 }, { entry_type_id: 7, value: 20 }] }, TYPES as any))!;
    expect(conway(2026)).toEqual({ teaching: 0.8, benefits: 0.2 });
    expect(conway(2023)).toEqual({ teaching: 0.8, district: 0.2 });
    // Not $0 for the state, whose districts count them in the other lines
    const rows = schoolDollars(1000, conway(2026), { dollars: 1000, spending: { teaching: 0.9, district: 0.1 } });
    expect(rows.map(row => [row.label, row.dollars, row.compareDollars])).toEqual([['Teaching', 800, 900], ['Staff Benefits', 200, null], ['District Offices and Technology', 0, 100]]);
  });

  it("sets each beside the state's: the average homeowner's taxes, and the same money spent as its districts spend theirs", () => {
    const state = stateTaxAverage([TOWN, OTHER_TOWN, PART])!;
    // A quarter of homeowners at $9.232 per $1,000 of market value (80% of $11.54), the rest at $20
    expect(state.marketRate).toBeCloseTo(17.308, 6);
    expect(state.schools).toBeCloseTo((100 * (0.25 * 0.8 * 8.23 + 0.75 * 10)) / 17.308, 6);
    expect(state.valuePerStudent).toBe(2e6);
    expect(state.schools + state.town + state.county).toBeCloseTo(100, 6);
    const rows = schoolDollars(1000, { teaching: 0.7, buildings: 0.3 }, { dollars: 1000, spending: { teaching: 0.6, buildings: 0.2, buses: 0.195, other: 0.005 } });
    // Buses and the rest, which the town's district has none of, so both sides add up
    expect(rows.map(row => [row.label, row.dollars, row.compareDollars])).toEqual([['Teaching', 700, 600], ['Buildings', 300, 200], ['Buses', 0, 195], ['Other', 0, 5]]);
  });

  it("puts next year's rates on the towns that have them, moving the assessment ratio where a town revalued", () => {
    const year = (tax_year: number, town_id: number, value: number) => taxYear({ town_id, tax_year, dra: { ...CONWAY_2015, assessed_valuation: value } });
    const [conway, berlin, penacook] = withNewestRates([TOWN, OTHER_TOWN, PART], 2025, [year(2025, 113, 2000e6), year(2026, 113, 2500e6), year(2025, 1, 1000e6), year(2026, 1, 1020e6)]);
    expect([conway.tax_year, conway.total_rate, conway.equalization_ratio]).toEqual([2026, 18, 100]);
    expect([berlin.tax_year, berlin.equalization_ratio]).toEqual([2026, 100]);
    // New building counts as more property for each student; a revaluation doesn't
    expect([conway.equalized_valuation, berlin.equalized_valuation]).toEqual([4000e6, 1020e6]);
    expect(penacook).toEqual({ ...PART, tax_year: 2025 });
  });

  it("figures a typical home's newest assessed value from the survey's middle year, through the revaluations since", () => {
    const year = (tax_year: number, value: number, equalization_ratio: number | null) => taxYear({ tax_year, dra: { ...CONWAY, assessed_valuation: value, equalization_ratio } });
    const years = [year(2022, 1000e6, 60), year(2023, 1500e6, 95), year(2024, 1530e6, 85), year(2025, 1540e6, 80), year(2026, 1550e6, null)];
    // $400,000 at 60%, then up by half
    expect(typicalAssessed(TOWN, years, 2026)).toBe(360000);
    expect(typicalAssessed(TOWN, years, 2022)).toBe(240000);
    expect(typicalAssessed(TOWN, years.slice(1), 2026)).toBeNull();
    // Zillow's, for the April of the last year the state measured the level: 80% of $450,000, not the newest value
    const homes = [{ month: '2025-03-31', value: 1 }, { month: '2025-04-30', value: 450000 }, { month: '2026-11-30', value: 500000 }];
    expect(typicalAssessed(TOWN, years, 2026, homes)).toBe(360000);
    expect(typicalAssessed(TOWN, [...years.slice(0, 4), year(2026, 3080e6, null)], 2026, homes)).toBe(720000);
    // A town Zillow has no value for that April
    expect(typicalAssessed(TOWN, years, 2026, homes.slice(2))).toBe(360000);
  });

  it('tells new property from a revaluation, and adds up what a town raises', () => {
    const year = (tax_year: number, value: number | null) => taxYear({ tax_year, dra: { ...CONWAY, assessed_valuation: value } });
    // Up 2%, then half again in a revaluation, then 3%
    const years = [year(2022, 1000e6), year(2023, 1020e6), year(2024, 1530e6), year(2025, 1575.9e6)];
    expect(addedProperty(years, 2022, 2025)).toBeCloseTo(1.02 * 1.03 - 1, 6);
    expect(addedProperty([...years.slice(0, 2), year(2024, null), years[3]], 2022, 2025)).toBeNull();
    // Utilities' property pays the local taxes, not the statewide one
    expect(schoolTaxesRaised({ ...CONWAY, assessed_valuation: 1000e6, assessed_valuation_with_utilities: 1100e6 })).toBeCloseTo(1.11 * 1e6 + 7.12 * 1.1e6, 0);
    expect(schoolTaxesRaised(null)).toBeNull();
  });

  it('puts spending in sections, named for what they hold, comparing only like with like', () => {
    const town = { teaching: 0.5, special: 0.1, buildings: 0.2, benefits: 0.15, loans: 0.05 };
    const rows = schoolDollars(1000, town, { dollars: 1000, spending: { teaching: 0.7, buildings: 0.1, buses: 0.1, loans: 0.1 } });
    expect(spendingSections(rows).map(section => [section.title, section.dollars, section.compareDollars, section.compareExact === null])).toEqual([
      ['Students and Teaching', 600, 700, false], ['Buildings and Buses', 200, 200, false], ['Benefits and Loans', 200, 100, true],
    ]);
    expect(spendingSections(schoolDollars(1000, { teaching: 0.9, loans: 0.1 })).map(section => section.title)).toEqual(['Students and Teaching', 'Loans']);
  });

  it('follows one home back through revaluations, but not through ordinary growth in the town', () => {
    const year = (tax_year: number, value: number | null, dra = {}) => taxYear({ tax_year, dra: { ...CONWAY, ...dra, assessed_valuation: value } });
    const years = [
      year(2026, 9000e6), year(2025, 2000e6), year(2024, 1960e6), year(2023, 980e6, { municipal_rate: 5 }), taxYear({ tax_year: 2022, dra: null }), year(2021, 970e6), year(2020, null), year(2019, 960e6),
    ];
    const then = (since: number) => earlierBill(years, 2025, 400000, since);
    expect(then(2025)).toEqual({ assessed: 400000, ...taxBill(CONWAY, 400000) });
    // Up 2% in 2025, new building; doubled in 2024, a revaluation
    expect([2024, 2023, 2021].map(since => [then(since)?.assessed, then(since)?.town])).toEqual([[400000, 1000], [200000, 1000], [200000, 500]]);
    // Not a year without rates, nor one past a year with no town value to follow the home through
    expect([then(2022), then(2020), then(2019)]).toEqual([null, null, null]);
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
    const rows = schoolDollars(1000, combinedSpending([{ share: 0.4, spending: { teaching: 1 } }, { share: 0.6, spending: { teaching: 0.5, buildings: 0.5 } }]));
    expect(rows.map(row => [row.label, row.dollars])).toEqual([['Teaching', 700], ['Buildings', 300]]);
    expect(combinedSpending([{ share: 0.5, spending: { teaching: 1 } }, { share: 0.5, spending: { teaching: 0.5, buildings: 0.5 } }])).toEqual({ teaching: 0.75, buildings: 0.25 });
  });
});

describe('Notes on what school taxes pay for', () => {
  const repairs = 'Buildings is higher than usual because of about $1.3M in repairs paid from savings.';
  const conway: NoteFacts = {
    name: 'Conway', year: 2026, amounts: { teaching: 13671494, principals: 2126233, benefits: 3191398 }, total: 38168656, savings: 2771429, written: [{ kind: 'note', year: 2026, text: repairs }],
  };
  const jackson: NoteFacts = {
    name: 'Jackson', year: 2026, amounts: { teaching: 728559, tuition: 906550, principals: 262505 }, total: 3479033, savings: 103000,
    written: [{ kind: 'tuition', year: 2026, text: "Bartlett's school (grades 7 and 8) and Kennett High" }],
  };

  it("says staff benefits on their own line, and what's written about the report's year", () => {
    expect(spendingNotes(conway)).toEqual(['Conway reports some staff benefits on their own line. Most districts count them under Teaching and other lines.', repairs]);
    expect(spendingNotes({ ...conway, year: 2027 })).toHaveLength(1);
    // A town that pays into two districts is told whose it is
    expect(spendingNotes(conway, false)[1]).toBe(`Conway: ${repairs}`);
    expect(spendingNotes(jackson)).toEqual([]);
  });

  it('says when a lot went into savings', () => {
    expect(spendingNotes({ name: "Hart's Location", year: 2026, amounts: { tuition: 28251, district: 7144 }, total: 35395, savings: 12000, written: [] }))
      .toEqual(["Hart's Location also put $12K into savings, equal to 34% of its spending. It isn't included."]);
  });

  it('says where tuition goes, and that a town has no schools of its own', () => {
    expect(tuitionTip(jackson)).toBe("What Jackson pays for its students at Bartlett's school (grades 7 and 8) and Kennett High. It also covers buildings, offices and other costs there. Tuition for special education is under Special Education.");
    // Still so with a later report, until it's looked up again
    expect(tuitionTip({ ...jackson, year: 2027 })).toBe(tuitionTip(jackson));
    expect(tuitionTip({ ...jackson, name: 'Albany', amounts: {}, written: [{ kind: 'tuition', year: 2026, text: "Conway's schools" }] })).toMatch(/^Albany has no schools of its own, so it pays for its students at Conway's schools\. /);
    expect(tuitionTip({ ...jackson, written: [] })).toMatch(/^What Jackson pays for its students at other districts' schools\. /);
  });
});

describe('Tuition apart from teaching', () => {
  it('comes out of teaching, and never more than there is', () => {
    expect(generalFund(report(2026, { 1: 60, 2: 25, 3: 15 }, tuition(15, 5)), TYPES)).toMatchObject({ amounts: { teaching: 40, tuition: 20, special: 25 }, total: 100 });
    expect(generalFund(report(2026, { 1: 60, 2: 40 }, tuition(70)), TYPES).amounts).toEqual({ teaching: 0, tuition: 60, special: 40 });
    // Only what was bought for teaching, not its salaries: the rest of the tuition is under special education
    const lines = [{ entry_type_id: 1, value: 42, fund_type_id: 3 }, { entry_type_id: 1, value: 18, fund_type_id: 1 }, { entry_type_id: 2, value: 40, fund_type_id: 3 }];
    const recorded = { doe_form: { year: 2026 }, expenditures: lines, ...tuition(50) };
    expect(generalFund(recorded, TYPES, 3).amounts).toEqual({ teaching: 18, tuition: 42, special: 40 });
    expect(generalFund({ ...recorded, expenditures: [{ ...lines[0], value: -5 }, ...lines.slice(1)] }, TYPES, 3).amounts).toMatchObject({ teaching: 13, tuition: 0 });
    // Not zero where the year's wasn't read
    expect(generalFund(report(2026, { 1: 60, 2: 40 }, { tuition_paid: null }), TYPES).amounts).toEqual({ teaching: 60, special: 40 });
  });

  it('is apart on both sides of a comparison or neither', () => {
    const [apart, together] = [{ teaching: 0.4, tuition: 0.2, special: 0.4 }, { teaching: 0.7, special: 0.3 }];
    expect(bothAlike(apart, apart)).toEqual([apart, apart]);
    const [one, other] = bothAlike(apart, together);
    expect(one).toEqual({ teaching: expect.closeTo(0.6), special: 0.4 });
    expect(other).toEqual(together);
  });
});

describe('Village tax rates', () => {
  it('names the districts that raise a tax, and says nothing in a town without one', () => {
    expect(villageTaxes('Conway', [{ name: 'Center Conway Fire', rate: 0.96 }, { name: 'Fire Assessment', rate: 1.02 }, { name: 'North Conway Water', rate: 1.63 }]))
      .toBe('Excludes village tax rates. Some Conway homes also pay: Center Conway Fire ($0.96 per $1,000), Fire Assessment ($1.02) and North Conway Water ($1.63).');
    expect(villageTaxes('Hampton', [{ name: 'Hampton Beach Village', rate: 0.07 }, { name: 'Hampton Beach Village', rate: 0.5 }]))
      .toBe('Excludes village tax rates. Some Hampton homes also pay: Hampton Beach Village ($0.07 or $0.50 per $1,000).');
    expect(villageTaxes('Epsom', [{ name: 'Epsom Village', rate: 0 }])).toBeNull();
    expect(villageTaxes('Concord')).toBeNull();
  });
});

describe('The ten-year story', () => {
  const facts = { town: 'Conway', since: '15/16', students: { then: 1322, now: 1022 }, cost: { then: 21576, now: 28329 }, taxShare: { then: 49.3, now: 62.5 }, aid: { then: 6.7e6, now: 4.4e6 } };
  it('says what happened to students, their cost and who pays', () => {
    expect(schoolStory(facts)).toBe("Conway has fewer students, but each one costs more. With less state and federal aid, property taxes now cover 63% of the schools' budget, up from 49%.");
    expect(schoolStory({ ...facts, students: { then: 1000, now: 1100 }, aid: { then: 1, now: 2 } })).toBe("Conway has more students, and each one costs more. Property taxes now cover 63% of the schools' budget, up from 49%.");
    expect(schoolStory({ ...facts, students: { then: 1000, now: 1001 }, cost: { then: 100, now: 100 }, taxShare: { then: 60, now: 55 } }))
      .toBe("Conway has about as many students as in 15/16, and each one costs about the same after inflation. Property taxes now cover 55% of the schools' budget, down from 60%.");
    // Two districts have no one cost or share; a town can lack any of it
    expect(schoolStory({ ...facts, cost: null, taxShare: null })).toBe('Conway has fewer students than in 15/16.');
    expect(schoolStory({ ...facts, students: null, cost: null, taxShare: null })).toBe('');
  });

  it("sets a town's schools beside the state's in words", () => {
    expect(schoolsVsState('Conway', { cost: { own: 28329, state: 23811 }, taxShare: { own: 62.4, state: 72.2 } }))
      .toBe("Conway's cost per student is 19% higher than the state average. Property taxes cover 62% of the schools' budget, compared with 72% statewide.");
    expect(schoolsVsState('Bow', { cost: { own: 20000, state: 23811 }, taxShare: { own: 71.4, state: 72.2 } }))
      .toBe("Bow's cost per student is 16% lower than the state average. Property taxes cover 71% of the schools' budget, about the same as statewide.");
    expect(schoolsVsState('Hill', { cost: { own: 23900, state: 23811 }, taxShare: null })).toBe("Hill's cost per student is about the same as the state average.");
    expect(schoolsVsState('Exeter', { cost: null, taxShare: null })).toBe('');
  });

  it("says why a bill differs from a similar home's", () => {
    expect(schoolTaxReason('Jackson', { value: 0.27, rate: -0.46, taxes: -0.31 })).toBe('Homes in Jackson are worth more than average, but the school tax rate is 46% lower, so your school taxes are 31% lower than');
    expect(schoolTaxReason('Conway', { value: -0.11, rate: -0.34, taxes: -0.41 })).toBe('Homes in Conway are worth less than average and the school tax rate is 34% lower, so your school taxes are 41% lower than');
    expect(schoolTaxReason('Bow', { value: 0.01, rate: 0.2, taxes: 0.21 })).toBe('Homes in Bow are worth about the average, and the school tax rate is 20% higher, so your school taxes are 21% higher than');
    expect(schoolTaxReason('Berlin', { value: -0.5, rate: 1, taxes: 0.005 })).toBe('Homes in Berlin are worth less than average, but the school tax rate is 100% higher, so your school taxes are about the same as');
    // What decides the bill comes last
    expect(schoolTaxReason('Auburn', { value: 0.39, rate: -0.15, taxes: 0.18 })).toBe('The school tax rate in Auburn is 15% lower, but homes are worth more than average, so your school taxes are 18% higher than');
    expect(schoolTaxReason('Acworth', { value: -0.29, rate: 0.1, taxes: -0.22 })).toBe('The school tax rate in Acworth is 10% higher, but homes are worth less than average, so your school taxes are 22% lower than');
    expect(schoolTaxReason('Millsfield', { value: null, rate: -0.5, taxes: -0.5 })).toBe('In Millsfield, the school tax rate is 50% lower, so your school taxes are 50% lower than');
  });

  it("says what a district's other money is from its own report", () => {
    const milan = { other: 411130, tuition: 271126, tuition_from_districts: 271126, meal_sales: 33659, interest: 42278, gifts: 32212 };
    expect(otherMoney(milan, 'Milan')).toBe('Mostly tuition from other districts for students they send to Milan (66%). The rest includes interest (10%), school meal sales (8%) and gifts (8%).');
    expect(otherMoney({ ...milan, tuition_from_districts: 0 }, 'New Castle')).toMatch(/^Mostly tuition from families and others \(66%\)\./);
    expect(otherMoney({ other: 100, tuition: 0, tuition_from_districts: 0, meal_sales: 45, interest: 30, gifts: 2 }, 'Bow')).toBe('Includes school meal sales (45%) and interest (30%).');
    expect(otherMoney({ other: 100, tuition: 100, tuition_from_districts: 100, meal_sales: 0, interest: 0, gifts: 0 }, 'Conway')).toBe('Mostly tuition from other districts for students they send to Conway (100%).');
    expect(otherMoney({ other: 100, tuition: 0, tuition_from_districts: 0, meal_sales: 0, interest: 0, gifts: 0 }, 'Bow')).toBe('Fees, rent, refunds and other small sources.');
  });

  it("gives a reason for the school taxes only where the town's figures show it", () => {
    const taxes = { town: 'Conway', since: 2016, taxes: { then: 5108, now: 4892 }, raised: { then: 24.2, now: 26.4 }, added: 0.139, schoolsRelyMore: true };
    expect(schoolTaxStory(taxes)).toBe('Even so, we estimate your school taxes are 4% lower than in 2016 after inflation. Conway has about 14% more property to tax, so the cost is spread wider.');
    expect(schoolTaxStory({ ...taxes, raised: { then: 40, now: 36 }, added: 0, schoolsRelyMore: false })).toBe('We estimate your school taxes are 4% lower than in 2016 after inflation. The school taxes Conway raises have grown less than prices.');
    expect(schoolTaxStory({ ...taxes, taxes: { then: 4000, now: 5000 } })).toBe('We estimate your school taxes are 25% higher than in 2016 after inflation. The school taxes Conway raises have grown faster than prices, even with about 14% more property to share them.');
    expect(schoolTaxStory({ ...taxes, taxes: { then: 4000, now: 4010 } })).toBe('We estimate your school taxes are about the same as in 2016 after inflation.');
    expect(schoolTaxStory({ ...taxes, raised: null, added: null })).toBe('Even so, we estimate your school taxes are 4% lower than in 2016 after inflation.');
    expect(change({ then: 0, now: 5 })).toBeNull();
    expect([compactDollars(373000), compactDollars(6654089), compactDollars(999600)]).toEqual(['$373K', '$6.7M', '$1.0M']);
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
const SOURCES = (property_tax: number, state_federal: number, other: number, building_aid = 0) => ({ property_tax, state_federal, other, building_aid, tuition: other, tuition_from_districts: other, meal_sales: 0, interest: 0, gifts: 0, total: property_tax + state_federal + other });
// Conway's two reports, with what each form works out besides its lines
const REPORT_2016 = { revenue_sources: SOURCES(16.6e6, 6.65e6, 10.4e6, 1.06e6), tuition_paid: [] };
const REPORT_2026 = { revenue_sources: SOURCES(27.3e6, 4.36e6, 12e6), tuition_paid: [], cost_per_pupil: { total: 28329.77, adm_total: 1319.31 } };
// Every district's together: 2025-26's isn't in the statewide totals of spending yet, so those are 2024-25's
const STATE_2025 = { year: 2025, revenue_sources: SOURCES(70e6, 25e6, 5e6), tuition_paid: [] };
const STATE_2026 = { year: 2026, revenue_sources: SOURCES(72.2e6, 22.4e6, 5.4e6), tuition_paid: [], cost_per_pupil: { total: 23811.64 } };
const reports = (then = {}, now = {}) => async ({ year }: any) =>
  [year === '2016' ? report(2016, { 1: 50, 2: 25, 3: 25 }, { ...REPORT_2016, ...then }) : report(2026, { 1: 60, 2: 25, 3: 15 }, { ...REPORT_2026, ...now })];
// Phones get a shorter page: a wide screen is asked for
const screenIs = (wide: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({
  matches: wide, media: query, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
}));
const cellsOf = (table: HTMLElement) => within(table).getAllByRole('row').map(row => within(row).queryAllByRole('cell').map(cell => cell.textContent));
const rowsOf = (table: HTMLElement) => within(table).getAllByRole('row').map(row => row.textContent);

describe('How Your Property Taxes Fund Local Schools', { timeout: 20000 }, () => {
  beforeEach(() => {
    screenIs(true);
    vi.spyOn(financeApi, 'getStateShareModel').mockResolvedValue(MODEL);
    vi.spyOn(financeApi, 'getTownPropertyTax').mockImplementation(rates(taxYear({ tax_year: 2015, dra: CONWAY_2015 }), taxYear()));
    vi.spyOn(financeApi, 'getFundTypes').mockResolvedValue({ expenditure_fund_types: [] });
    vi.spyOn(financeApi, 'getEntryTypes').mockResolvedValue({ expenditure_entry_types: TYPES });
    // No statewide totals yet for the year asked first
    vi.spyOn(financeApi, 'getStateExpenditure').mockResolvedValueOnce([]).mockResolvedValue([{ entry_type_id: 1, value: 50 }, { entry_type_id: 2, value: 30 }, { entry_type_id: 3, value: 20 }]);
    vi.spyOn(financeApi, 'getFinanceData').mockImplementation(reports());
    vi.spyOn(enrollmentApi, 'getTownEnrollment').mockResolvedValue([{ year: 2016, enrollment: 700 }, { year: 2016, enrollment: 622 }, { year: 2026, enrollment: 1022 }]);
    vi.spyOn(financeApi, 'getPerPupilExpendituresForDistrict').mockResolvedValue([{ year: 2025, total: 26469 }, { year: 2016, total: 15527 }]);
    vi.spyOn(financeApi, 'getPerPupilExpendituresForState').mockResolvedValue([]);
    vi.spyOn(financeApi, 'getSpendingNotes').mockResolvedValue([]);
    // For the tabs under the site's header
    vi.spyOn(locationApi, 'getDistrictById').mockImplementation(async (id: number) => ({ id, name: 'Conway' }));
    vi.spyOn(locationApi, 'getSchoolsByDistrictId').mockResolvedValue([{ id: 1, name: 'Kennett High School' }]);
    vi.spyOn(financeApi, 'getStateFinanceData').mockResolvedValue([STATE_2025, STATE_2026]);
    vi.spyOn(financeApi, 'getTownHomeValues').mockResolvedValue([{ month: '2026-11-30', value: 445445 }]);
    vi.spyOn(financeApi, 'getStateHomeValues').mockResolvedValue([{ month: '2026-11-30', value: 501325 }]);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("opens to a town and home from its link, and follows a new home value", async () => {
    show('/property-taxes?town=conway&home=400000');
    const bill = within(await screen.findByRole('region', { name: 'Your 2025 Property Tax Bill: $4,616' }, SLOW));
    // One title, over the results
    expect(screen.getAllByRole('heading', { level: 1 }).map(title => title.textContent)).toEqual(['How Your Property Taxes Fund Local Schools']);
    expect(bill.getAllByRole('listitem').map(item => item.textContent)).toEqual(['School Tax$3,29271% (state avg 53%)Incl. $444 of SWEPT', 'Town Tax$1,00022% (state avg 38%)', 'County Tax$3247% (state avg 10%)']);
    const spending = within(screen.getByRole('region', { name: 'Your $3,292 of School Taxes Pay For' }));
    expect(rowsOf(spending.getByRole('table'))).toEqual([
      'Students and Teaching85%$2,798', 'Teaching$1,975', 'Special Education$823', 'Buildings and Buses15%$494', 'Buildings$494', 'Total$3,292',
    ]);
    await userEvent.hover(screen.getByText('Key Assumptions'));
    expect(await screen.findByText('Property taxes pay for the same share of every category.')).toBeInTheDocument();
    expect(spending.getByRole('link', { name: "See Conway's Full School Budget" })).toHaveAttribute('href', '/district/113/financials/expenditures');
    expect(financeApi.getFinanceData).toHaveBeenCalledWith({ district_id: 113, year: '2026' });

    await userEvent.clear(screen.getByLabelText('Home Value (Assessed)'));
    expect(screen.getByText("Enter Your Home's Assessed Value.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Home Value (Assessed)'), '200000');
    expect(screen.getByRole('heading', { name: 'Your 2025 Property Tax Bill: $2,308' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Address: ?town=conway&home=200000')).toBeInTheDocument());
  });

  it('shows what changed in ten years: students, money, the home and what its school taxes pay for', async () => {
    show('/property-taxes?town=113&home=400000');
    const changed = within(await screen.findByRole('region', { name: "What's Changed Over 10 Years?" }, SLOW));
    expect(changed.getByText("Conway has fewer students, but each one costs more. With less state and federal aid, property taxes now cover 63% of the schools' budget, up from 49%.")).toBeInTheDocument();
    // $200,000 at $18 per $1,000 then: $3,600, or $4,890 in 2025's dollars. The town's value doubled, a revaluation, so no property was added
    expect(changed.getByText(/^We estimate your school taxes are about the same as in 2015 after inflation\./)).toHaveTextContent('In actual dollars, your school taxes rose from $2,400 to $3,292.');
    expect(cellsOf(changed.getByRole('table', { name: 'Student Population Changes' })).slice(1)).toEqual([
      ['1,322', '1,022', '↓ down 23%', '–No comparison'], ['$15,527', '$28,329', '↑ up 82%', '↑ up 31%'],
    ]);
    expect(cellsOf(changed.getByRole('table', { name: 'Education Funding Changes' }))[1].slice(0, 3)).toEqual(['$6.7M', '$4.4M', '↓ down 34%']);
    expect(rowsOf(changed.getByRole('table', { name: 'Your Property Tax Changes' }))).toEqual([
      'Your Property Tax Changes20152025ChangeAfter Inflation', 'Property Value$200K$400K↑ up 100%↑ up 47%', 'Tax Rate per $1,000$18.00$11.54↓ down 36%–No comparison',
      'Your Bill$3,600$4,616↑ up 28%↓ down 6%', 'Your School Taxes$2,400$3,292↑ up 37%↑ up 1%',
    ]);
    // $2,400 of school taxes then, in 2025's dollars: prices up from 237.0 to 321.9 on the CPI
    expect(rowsOf(changed.getByRole('table', { name: 'How School Spending Has Changed' })).slice(1)).toEqual([
      'Students and Teaching$2,445$2,798↑ up 14%', 'Buildings and Buses$815$494↓ down 39%', 'Total$3,260$3,292↑ up 1%',
    ]);
    // Each group opens to the spending in it, and closes again
    const group = changed.getByRole('button', { name: 'Students and Teaching' });
    expect(group).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(group);
    expect(group).toHaveAttribute('aria-expanded', 'true');
    expect(rowsOf(changed.getByRole('table', { name: 'How School Spending Has Changed' })).slice(1)).toEqual([
      'Students and Teaching$2,445$2,798↑ up 14%', 'Teaching$1,630$1,975↑ up 21%', 'Special Education$815$823↑ up 1%', 'Buildings and Buses$815$494↓ down 39%', 'Total$3,260$3,292↑ up 1%',
    ]);
    await userEvent.click(changed.getByText('$2,445'));
    expect(group).toHaveAttribute('aria-expanded', 'false');
    await userEvent.hover(changed.getByText('Students Living in Conway'));
    expect(await screen.findByText("Public school students in kindergarten through grade 12 who live in Conway, including those at charter schools and at schools in other towns. It leaves out preschool, private school and home-schooled students, and students from other towns. Cost per Student is based on all 1,319 students in Conway's schools, including those from other towns.")).toBeInTheDocument();
    await userEvent.hover(changed.getByText('Cost per Student'));
    expect(await screen.findByText(/Doesn't include any tuition the district pays for students at other schools\.$/)).toBeInTheDocument();
    await userEvent.hover(changed.getByText('State/Federal (Excl. SWEPT)'));
    expect(await screen.findByText(/^State money is mostly adequacy aid, .* SWEPT is counted with property taxes\. About \$1\.1M of the drop here is building aid, which goes toward paying off school building loans\.$/)).toBeInTheDocument();
  });

  it("compares the town with the state: its funding, the home's taxes and the same money split as the state's districts split theirs", async () => {
    show('/property-taxes?town=113&home=400000');
    const state = within(await screen.findByRole('region', { name: 'Conway Compared With State Averages' }, SLOW));
    expect(rowsOf(state.getByRole('table', { name: 'Education Funding' })).slice(1)).toEqual([
      'Cost per Student$28,329$23,811↑ up 19%', 'Funded by Property Taxes62.5%72.2%↓ down 10 pts', 'Funded by State/Federal10.0%22.4%↓ down 12 pts', 'Funded by Tuition and Other27.5%5.4%↑ up 22 pts',
    ]);
    // $500,000 of market value at $17.308 per $1,000
    expect(rowsOf(state.getByRole('table', { name: 'Your Property Tax vs. State Averages' }))).toEqual([
      // No typical home to go by here, so it's the same one
      'Your Property Tax vs. State AveragesYour HomeSame Home, State AvgDifference', 'Home Value (Market)$500,000$500,0000%', '× Tax Rate per $1,000$9.23$17.31↓ down 47%', '= Your Bill$4,616$8,654↓ down 47%', 'Your School Taxes$3,292$4,573↓ down 28%',
    ]);
    expect(state.getByText(/^What your/)).toHaveTextContent("What your $3,292 in school taxes pays for vs. $4,573 for the same home at the state's average tax rate");
    // The same home's school taxes there, spent as the state's districts spend theirs (half, 30% and 20%): real dollars, adding up to the table above's
    expect(rowsOf(state.getByRole('table', { name: 'Your School Taxes vs. State' })).slice(1)).toEqual([
      'Students and Teaching$2,798$3,658↓ down 24%', 'Buildings and Buses$494$915↓ down 46%', 'Total$3,292$4,573↓ down 28%',
    ]);
    for (const group of ['Students and Teaching', 'Buildings and Buses']) await userEvent.click(state.getByRole('button', { name: group }));
    expect(rowsOf(state.getByRole('table', { name: 'Your School Taxes vs. State' })).slice(1)).toEqual([
      'Students and Teaching$2,798$3,658↓ down 24%', 'Teaching$1,975$2,286↓ down 14%', 'Special Education$823$1,372↓ down 40%', 'Buildings and Buses$494$915↓ down 46%', 'Buildings$494$915↓ down 46%', 'Total$3,292$4,573↓ down 28%',
    ]);
    await userEvent.hover(state.getByText('× Tax Rate per $1,000'));
    expect(await screen.findByText("At market value, so towns can be compared. One reason Conway's is lower is that it has more property to tax: about $4.0 million for each public school student, and the state has $2.0 million.")).toBeInTheDocument();
    // In words above the tables, as the ten years are
    const words = state.getByText(/^Conway's cost/);
    expect(words).toHaveTextContent(/^Conway's cost per student is 19% higher than the state average\. Property taxes cover 6\d% of the schools' budget, compared with 72% statewide\.$/);
    expect(words.nextElementSibling).toHaveTextContent('In Conway, the school tax rate is 28% lower, so your school taxes are 28% lower than for the same home at the state average.');
    expect(words.compareDocumentPosition(state.getByRole('table', { name: 'Education Funding' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('compares with a similar home: as far from the typical home in the state as this one is from the town\'s', async () => {
    // Conway's typical home: 80% of $400,000, or $320,000. This one is a quarter above it, so the state's is a quarter above $480,000: $600,000
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear({ dra: { ...CONWAY, equalization_ratio: 80 } })));
    vi.mocked(financeApi.getTownHomeValues).mockResolvedValue([{ month: '2025-04-30', value: 400000 }, { month: '2026-11-30', value: 445445 }]);
    vi.mocked(financeApi.getStateHomeValues).mockResolvedValue([{ month: '2025-04-30', value: 480000 }, { month: '2026-11-30', value: 501325 }]);
    show('/property-taxes?town=113&home=400000');
    const state = within(await screen.findByRole('region', { name: 'Conway Compared With State Averages' }, SLOW));
    const facts = rowsOf(state.getByRole('table', { name: 'Your Property Tax vs. State Averages' }));
    // Each line leads to the next: $500,000 at $9.232 per $1,000 is $4,616, and $600,000 at $17.308 is $10,385
    expect(facts.slice(0, 3)).toEqual(['Your Property Tax vs. State AveragesYour HomeSimilar Home, State AvgDifference', 'Home Value (Market)$500,000$600,000↓ down 17%', '× Tax Rate per $1,000$9.23$17.31↓ down 47%']);
    expect(facts[3]).toMatch(/^= Your Bill\$4,616\$10,385↓ down 56%$/);
    expect(state.getByText(/^Homes in Conway/)).toHaveTextContent(/^Homes in Conway are worth less than average and the school tax rate is \d+% lower, so your school taxes are \d+% lower than for a similar home at the state average\.$/);
    expect(state.getByRole('link', { name: 'Zillow' })).toHaveAttribute('href', 'https://www.zillow.com/research/data/');
    expect(state.getByText(/^Market home values from/)).toHaveTextContent('Market home values from Zillow');
    expect(facts[4]!.split('↓')[0]).toBe('Your School Taxes$3,292$5,488');
    expect(rowsOf(state.getByRole('table', { name: 'Your School Taxes vs. State' })).pop()).toContain('Total$3,292$5,488');
    expect(state.getByText(/^What your/)).toHaveTextContent('What your $3,292 in school taxes pays for vs. $5,488 for a similar home at the state average');
    await userEvent.hover(state.getAllByText('similar home')[0]);
    expect(await screen.findByText("Your home is worth 25% more than Conway's typical home, so the similar one is worth 25% more than New Hampshire's, taxed at the state's average rate.")).toBeInTheDocument();
    cleanup();

    screenIs(false);
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByRole('table', { name: 'Your Property Tax vs. State Averages' }, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(/^Market home values from/)).not.toBeInTheDocument();
  });

  it("doesn't call a town's students up or down where some go to school in another state", async () => {
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear({ district_id: 463, district_name: 'Rollinsford' })));
    show('/property-taxes?town=113&home=400000');
    const changed = within(await screen.findByRole('region', { name: "What's Changed Over 10 Years?" }, SLOW));
    expect(cellsOf(changed.getByRole('table', { name: 'Student Population Changes' }))[1]).toEqual(['1,322', '1,022', '–No comparison', '–No comparison']);
    expect(changed.queryByText(/fewer students/)).not.toBeInTheDocument();
    await userEvent.hover(changed.getByText('Students Living in Conway'));
    expect(await screen.findByText(/Students attending Maine schools aren't included in NH DOE's enrollment report\./)).toBeInTheDocument();
  });

  it('keeps the height of the results while they are out, so a reader partway down stays there', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(4000);
    show('/property-taxes?town=113&home=400000');
    await screen.findByRole('heading', { name: /^Your 2025 Property Tax Bill/ }, SLOW);
    await userEvent.clear(screen.getByLabelText('Home Value (Assessed)'));
    const prompt = screen.getByText("Enter Your Home's Assessed Value.");
    const held = () => { for (let box = prompt.parentElement; box; box = box.parentElement) if (getComputedStyle(box).minHeight === '4000px') return true; return false; };
    expect(held()).toBe(true);
  });

  it('starts the title at the left edge and moves it over the results as the page scrolls', async () => {
    // The columns start at 0 and the results at 350
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return { left: this.tagName === 'H1' ? 350 : 0 } as DOMRect; });
    // No one who asked for less motion
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: !query.includes('reduced-motion'), media: query, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} }));
    show('/property-taxes?town=113&home=400000');
    await screen.findByRole('heading', { name: /^Your 2025 Property Tax Bill/ }, SLOW);
    const words = () => screen.getByRole('heading', { level: 1 }).firstElementChild as HTMLElement;
    const scrolledTo = (y: number) => { vi.stubGlobal('scrollY', y); window.dispatchEvent(new Event('scroll')); return words().style.transform; };
    expect(words().style.transform).toBe('translateX(-350px)');
    expect(scrolledTo(80)).toBe('translateX(-175px)');
    expect(scrolledTo(900)).toMatch(/^translateX\(-?0px\)$/);
  });

  it('lists the notes there are, with the assumptions last', async () => {
    vi.mocked(financeApi.getSpendingNotes).mockResolvedValue([{ kind: 'note', year: 2026, text: 'Buildings is higher than usual because of a new roof.' }]);
    show('/property-taxes?town=113&home=400000');
    const spending = within(await screen.findByRole('region', { name: 'Your $3,292 of School Taxes Pay For' }, SLOW));
    const list = spending.getByRole('heading', { name: 'Notes' }).nextElementSibling as HTMLElement;
    expect(within(list).getAllByRole('listitem').map(item => item.textContent)).toEqual(['Buildings is higher than usual because of a new roof.', 'Key Assumptions']);
  });

  it('asks for a town when a tab is pressed without one, until one is picked', async () => {
    show('/property-taxes');
    const box = await screen.findByRole('combobox', { name: 'Town' }, SLOW);
    const message = "Pick a town first to open its school district's pages.";
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    act(() => { store.dispatch(askForTown()); });
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(box).toHaveFocus();
    await userEvent.type(box, 'Conway');
    await userEvent.click(await screen.findByRole('option', { name: 'Conway' }));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    // Then the tabs have its district's pages
    await waitFor(() => expect(store.getState().page.district).toMatchObject({ id: 113, name: 'Conway' }), SLOW);
    expect(store.getState().page.district.availablePages.find(page => page.name === 'Financials')).toMatchObject({ path: '/district/113/financials', enabled: true });
  });

  it('puts tuition on a line of its own, then and now and beside the state', async () => {
    // $30 of 2026's $60 for teaching, $10 of 2016's $50, and $5 of the state's $50
    vi.mocked(financeApi.getFinanceData).mockImplementation(reports(tuition(10), tuition(28, 2)));
    vi.mocked(financeApi.getStateFinanceData).mockResolvedValue([{ ...STATE_2025, ...tuition(5) }, STATE_2026]);
    show('/property-taxes?town=113&home=400000');
    const spending = within(await screen.findByRole('region', { name: 'Your $3,292 of School Taxes Pay For' }, SLOW));
    expect(rowsOf(spending.getByRole('table')).slice(0, 4)).toEqual(['Students and Teaching85%$2,798', 'Teaching$988', 'Tuition to Other Schools$987', 'Special Education$823']);
    await userEvent.hover(spending.getByText('Tuition to Other Schools'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/other districts' schools\. It also covers buildings, offices and other costs there\./);
    for (const title of ['How School Spending Has Changed', 'Your School Taxes vs. State']) {
      const table = screen.getByRole('table', { name: title });
      await userEvent.click(within(table).getByRole('button', { name: 'Students and Teaching' }));
      expect(rowsOf(table).filter(row => /^T(eaching|uition)/.test(row!))).toHaveLength(2);
    }
  });

  it('says which village taxes the bill leaves out, only in a town with them', async () => {
    show('/property-taxes?town=113&home=400000');
    const plain = await screen.findByRole('heading', { name: 'Your 2025 Property Tax Bill: $4,616' }, SLOW);
    expect(plain.querySelector('[tabindex]')).toBeNull();
    cleanup();
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear({ village_rates: [{ name: 'Center Conway Fire', rate: 0.86 }] })));
    show('/property-taxes?town=113&home=400000');
    const heading = await screen.findByRole('heading', { name: /^Your 2025 Property Tax Bill/ }, SLOW);
    await userEvent.hover(within(heading).getByText('Property Tax Bill'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Excludes village tax rates. Some Conway homes also pay: Center Conway Fire ($0.86 per $1,000).');
  });

  it('is shorter on a phone: spending by size, without the actual dollars', async () => {
    screenIs(false);
    show('/property-taxes?town=113&home=400000');
    const spending = within(await screen.findByRole('region', { name: 'Your $3,292 of School Taxes Pay For' }, SLOW));
    expect(spending.queryByRole('table')).not.toBeInTheDocument();
    expect(spending.getAllByRole('listitem').slice(0, 4).map(row => row.textContent)).toEqual(['Teaching$1,975', 'Special Education$823', 'Buildings$494', 'Total$3,292']);
    // The assumptions open, here as on wide screens, and stand alone in a town without notes
    expect(spending.queryByRole('heading', { name: 'Notes' })).not.toBeInTheDocument();
    await userEvent.hover(spending.getByText('Key Assumptions'));
    expect(within(await screen.findByRole('tooltip')).getAllByRole('listitem').map(item => item.textContent)).toEqual([
      'Spending in each category is from the 25/26 school year, as reported to the state (DOE-25).', 'Property taxes pay for the same share of every category.',
      'School lunches, federal grants and money put into savings are not included.',
    ]);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByText('Your School Taxes')).toHaveLength(2);
    expect(screen.queryByText(/In actual dollars/)).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Compared With The State' })).toBeInTheDocument();
    expect(screen.getByText(/We estimate your school taxes are about the same as in 2015 after inflation\./)).toBeInTheDocument();
  });

  it("uses the newest tax rate with the last year's districts and spending reports, and says so", async () => {
    // Up to $12.23, with the town's value up 25%, a revaluation; the DOE's figures come later
    const next = taxYear({ tax_year: 2026, district_id: null, district_name: null, doe: null,
      dra: { municipal_rate: 3.52, county_rate: 0.93, local_education_rate: 6.63, state_education_rate: 1.15, total_rate: 12.23, assessed_valuation: 2500e6 } });
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear(), next, taxYear({ town_id: 1, town_name: 'Berlin' })));
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByRole('heading', { name: 'Your 2026 Property Tax Bill: $4,892' }, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your $3,112 of School Taxes Pay For' })).toBeInTheDocument();
    await userEvent.hover(screen.getByText('Key Assumptions'));
    expect(await screen.findByText('26/27 spending will be split the same way as 25/26, the latest year reported to the state (DOE-25).')).toBeInTheDocument();
    expect(financeApi.getFinanceData).toHaveBeenCalledWith({ district_id: 113, year: '2026' });
    // Assessed at 80% of market value before, and 100% since: $400,000 of market value, at a state average that
    // Conway's new rate is in too (a quarter of homeowners at $12.23, the rest at $20)
    expect(rowsOf(screen.getByRole('table', { name: /^Your Property Tax vs/ }))).toContain('= Your Bill$4,892$7,223↓ down 32%');
    // No rates ten years before
    expect(screen.queryByRole('table', { name: 'Your Property Tax Changes' })).not.toBeInTheDocument();
    cleanup();

    show('/property-taxes?town=1&home=100000');
    expect(await screen.findByText("Berlin's 2026 tax rate isn't in yet, so this is its 2025 bill.", {}, SLOW)).toBeInTheDocument();
  });

  it("starts at the town's typical home, and lists only whole towns", async () => {
    vi.mocked(financeApi.getTownPropertyTax).mockImplementation(rates(taxYear({ dra: { ...CONWAY, equalization_ratio: 75 } })));
    vi.mocked(financeApi.getTownHomeValues).mockResolvedValue([{ month: '2025-04-30', value: 400000 }, { month: '2026-11-30', value: 445445 }]);
    show('/property-taxes');
    expect(await screen.findByText('Pick Your Town to See How Your Taxes Fund Schools.', {}, SLOW)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Town'));
    expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['Conway', 'Berlin']);
    await userEvent.click(screen.getByRole('option', { name: 'Conway' }));
    await waitFor(() => expect(screen.getByLabelText('Home Value (Assessed)')).toHaveValue('300,000'), SLOW);
  });

  it("shows the bill and the rest without what can't be loaded", async () => {
    const missing = Object.assign(new Error('missing'), { response: { status: 404 } });
    vi.mocked(financeApi.getFinanceData).mockReset().mockImplementation(async ({ year }: any) => { if (year !== '2025') throw missing; return [report(2025, { 1: 60, 2: 40 })]; });
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByText("Conway's 2025-26 report isn't in yet, so its spending is from 2024-25.", {}, SLOW)).toBeInTheDocument();
    await userEvent.hover(screen.getByText('Key Assumptions'));
    expect(await screen.findByText('25/26 spending will be split the same way as 24/25, the latest year reported to the state (DOE-25).')).toBeInTheDocument();
    cleanup();

    vi.mocked(financeApi.getFinanceData).mockReset().mockRejectedValue(missing);
    for (const call of ['getPerPupilExpendituresForDistrict', 'getStateFinanceData', 'getTownHomeValues', 'getStateHomeValues'] as const) {
      vi.mocked(financeApi[call] as any).mockRejectedValue(missing);
    }
    vi.mocked(enrollmentApi.getTownEnrollment).mockRejectedValue(missing);
    show('/property-taxes?town=113&home=400000');
    expect(await screen.findByText(/has no spending report for Conway School District/, {}, SLOW)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your 2025 Property Tax Bill: $4,616' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Student Population Changes' })).not.toBeInTheDocument();
  });
});
