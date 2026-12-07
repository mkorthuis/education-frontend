import { describe, expect, it } from 'vitest';
import {
  allocateToSources,
  exportedPct,
  householdStateTax,
  currentSweptShare,
  homeTaxChange,
  maxStateShare,
  rateFor,
  runShareModel,
  ShareAssumptions,
  ShareModelData,
  ShareRevenueSource,
  ShareTown,
  SourceAssumption,
  typicalHome,
} from './stateShareModel';

// Every household in one Census income bracket (by its index: 14 is $150,000-199,999, 11 is $75,000-99,999,
// 4 is $25,000-29,999), so a town's households all count at that bracket's midpoint
const brackets = (index: number, households = 4000) => Array.from({ length: 16 }, (_, i) => (i === index ? households : 0));

// Three towns: one with more SWEPT than its formula amount (it keeps the excess), one that gets most of its
// school money from the state, and one between. Values are in dollars; every town's assessed value is its
// market value, so its rates per $1,000 are its taxes over its value.
const town = (id: number, name: string, parts: Partial<ShareTown>): ShareTown => ({
  town_id: id, name, districts: [name], resident_students: 100, cost_adequate_education: 0, formula_aid: 0,
  hold_harmless: 0, swept: 0, adequacy_grant: 0, final_total_state_grant: 0, swept_base: 0, local_education_tax: 0,
  assessed_valuation: 1e9, assessed_valuation_with_utilities: 1e9, equalized_valuation: 1e9,
  equalized_valuation_with_utilities: 1e9, municipal_rate: 5, county_rate: 1, local_education_rate: 0,
  state_education_rate: 0, total_rate: 0, equalization_ratio: 100, population: 10000, households: 4000,
  per_capita_income: 50000, median_household_income: 90000, median_home_value: 400000, owner_occupied_pct: 70,
  seasonal_pct: 5, median_gross_rent: 1500, income_brackets: brackets(11), acs_release: '2020-2024', ...parts,
});

const rich = town(1, 'Lakeside', {
  cost_adequate_education: 1e6, formula_aid: 1e6, swept: 3e6, adequacy_grant: 0, final_total_state_grant: 3e6,
  swept_base: 3e9, local_education_tax: 2e6, assessed_valuation: 3e9, assessed_valuation_with_utilities: 3e9,
  equalized_valuation: 3e9, equalized_valuation_with_utilities: 3e9, local_education_rate: 0.67, state_education_rate: 1,
  total_rate: 7.67, per_capita_income: 90000, income_brackets: brackets(14),
});
const poor = town(2, 'Millville', {
  cost_adequate_education: 4e6, formula_aid: 5e6, swept: 0.5e6, adequacy_grant: 4.5e6, final_total_state_grant: 5e6,
  swept_base: 0.5e9, local_education_tax: 3e6, assessed_valuation: 0.5e9, assessed_valuation_with_utilities: 0.5e9,
  equalized_valuation: 0.5e9, equalized_valuation_with_utilities: 0.5e9, local_education_rate: 6, state_education_rate: 1,
  total_rate: 13, per_capita_income: 30000, income_brackets: brackets(4),
});
const middle = town(3, 'Centerton', {
  cost_adequate_education: 3e6, formula_aid: 3e6, swept: 1e6, adequacy_grant: 2e6, final_total_state_grant: 3e6,
  swept_base: 1e9, local_education_tax: 5e6, local_education_rate: 5, state_education_rate: 1, total_rate: 12,
});

const data: ShareModelData = {
  baseline: {
    fiscal_year: 2026, school_year: '2025-26', tax_year: 2025, swept: 4.5e6, swept_rate: 1, swept_base_tax_year: 2023,
    swept_base: 4.5e9, adequacy_grant: 6.5e6, other_state_aid: 0.5e6, other_state_aid_year: 2025, federal: 1e6,
    federal_year: 2025, federal_relief_left_out: 0, local_education_tax: 10e6, local_other: 0.5e6, local_other_year: 2025,
    total: 23e6, state_share: 50, median_gross_rent: 1400, acs_release: '2020-2024',
  },
  national: [],
  towns: [rich, poor, middle],
  revenue_sources: [],
};

const assumptions = (parts: Partial<ShareAssumptions> = {}): ShareAssumptions => ({
  targetShare: 50, sweptShare: 1, keepExcessSwept: true, distribution: 'students', sources: {},
  rentPassThroughPct: 50, rentValueMultiple: 12, ...parts,
});

const byName = (result: ReturnType<typeof runShareModel>, name: string) => result.towns.find(r => r.town.name === name)!;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe('runShareModel', () => {
  it('changes nothing at the state share of today', () => {
    const result = runShareModel(data, assumptions());
    expect(result.statewide.extraStateMoney).toBeCloseTo(0, 2);
    expect(result.statewide.formulaIncrease).toBeCloseTo(0, 6);
    for (const r of result.towns) {
      expect(r.schoolTaxChange).toBeCloseTo(0, 2);
      expect(r.localTaxAfter).toBeCloseTo(r.localTaxBefore, 2);
    }
  });

  it('raises all of the increase from SWEPT, so school property taxes move between towns but not in total', () => {
    // 60% of $23 million is $13.8 million: $2.3 million more
    const result = runShareModel(data, assumptions({ targetShare: 60 }));
    const s = result.statewide;
    expect(s.extraStateMoney).toBeCloseTo(2.3e6, 0);
    expect(s.sweptAfter).toBeCloseTo(6.8e6, 0);
    expect(s.sweptRateAfter).toBeCloseTo((1 * 6.8) / 4.5, 6);
    expect(s.grantsAfter).toBeCloseTo(6.5e6, 0);
    expect(s.extraFromStateTaxes).toBeCloseTo(0, 0);
    expect(sum(result.towns.map(r => r.schoolTaxChange))).toBeCloseTo(0, 0);
    // The town with the most property per student pays more; the one with the least pays less
    expect(byName(result, 'Lakeside').sweptAfter).toBeCloseTo(3e6 * (6.8 / 4.5), 0);
    expect(byName(result, 'Millville').schoolTaxChange).toBeLessThan(0);
    expect(s.shareReached).toBeCloseTo(60, 6);
  });

  it("keeps a town's excess SWEPT at home under current law, and sends it to the state under the donor rule", () => {
    const keep = runShareModel(data, assumptions({ targetShare: 60 }));
    const lakeside = byName(keep, 'Lakeside');
    expect(lakeside.sweptSentToState).toBe(0);
    // Its formula amount is still below its SWEPT, so all its extra SWEPT replaces its own local tax
    expect(lakeside.localTaxAfter).toBeCloseTo(2e6 - (lakeside.sweptAfter - 3e6), 0);
    expect(lakeside.schoolTaxChange).toBeCloseTo(0, 0);

    const send = runShareModel(data, assumptions({ targetShare: 60, keepExcessSwept: false }));
    const donor = byName(send, 'Lakeside');
    expect(donor.sweptSentToState).toBeGreaterThan(0);
    expect(donor.schoolTaxChange).toBeGreaterThan(0);
    expect(send.statewide.townsSendingSwept).toBe(1);
    // The state's money is the same either way; the donor rule shares more of it with the other towns
    expect(send.statewide.stateAfter).toBeCloseTo(keep.statewide.stateAfter, 0);
    expect(byName(send, 'Millville').schoolTaxChange).toBeLessThan(byName(keep, 'Millville').schoolTaxChange);
  });

  it("lowers school property taxes by the state taxes' part of the increase in today's mix", () => {
    const sweptShare = currentSweptShare(data.baseline);
    expect(sweptShare).toBeCloseTo(4.5 / 11.5, 6);
    const result = runShareModel(data, assumptions({ targetShare: 60, sweptShare }));
    const s = result.statewide;
    expect(s.sweptAfter - s.sweptBefore).toBeCloseTo(2.3e6 * sweptShare, 0);
    expect(s.extraFromStateTaxes).toBeCloseTo(2.3e6 * (1 - sweptShare), 0);
    expect(sum(result.towns.map(r => r.schoolTaxChange))).toBeCloseTo(-2.3e6 * (1 - sweptShare), 0);
  });

  it('returns SWEPT a town doesn\u2019t need to its taxpayers through its town tax, so property taxes net to zero', () => {
    // At 80%, SWEPT rises by $6.9 million to $11.4 million. Lakeside's share, $7.6 million, is $2.6 million more than
    // the $5 million its schools now get from property tax (SWEPT $3 million and local $2 million)
    const result = runShareModel(data, assumptions({ targetShare: 80 }));
    const lakeside = byName(result, 'Lakeside');
    const swept = 3e6 * (11.4 / 4.5);
    expect(lakeside.localTaxAfter).toBe(0);
    expect(lakeside.surplus).toBeCloseTo(swept - 5e6, 0);
    expect(lakeside.refundMunicipal).toBeCloseTo(swept - 5e6, 0);
    expect(lakeside.surplusKept).toBeCloseTo(0, 0);
    expect(lakeside.schoolTaxChange).toBeCloseTo(0, 0);
    expect(lakeside.municipalRateAfter!).toBeCloseTo(5 - (1000 * (swept - 5e6)) / 3e9, 6);
    expect(homeTaxChange(lakeside, 300000)).toBeCloseTo((300000 * lakeside.homeRateChange) / 1000, 6);
    // Statewide, school property taxes don't change: SWEPT pays for all of the increase
    expect(result.statewide.schoolTaxAfter).toBeCloseTo(result.statewide.schoolTaxBefore, 0);
  });

  it('keeps what a town can\u2019t return through its town and county taxes', () => {
    const thin = { ...rich, municipal_rate: 0.1, county_rate: 0.1 };
    const result = runShareModel({ ...data, towns: [thin, poor, middle] }, assumptions({ targetShare: 80 }));
    const lakeside = byName(result, 'Lakeside');
    expect(lakeside.refundMunicipal).toBeCloseTo(0.1 * 3e6, 0);
    expect(lakeside.refundCounty).toBeCloseTo(0.1 * 3e6, 0);
    expect(lakeside.surplusKept).toBeCloseTo(lakeside.surplus - 0.6e6, 0);
    expect(lakeside.municipalRateAfter!).toBeCloseTo(0, 6);
    expect(result.statewide.surplusKept).toBeCloseTo(lakeside.surplusKept, 0);
  });

  it('shares out the increase in proportion to local school tax when asked', () => {
    const result = runShareModel(data, assumptions({ targetShare: 60, sweptShare: 0, distribution: 'localTax' }));
    // Lakeside still keeps its excess, so the other two share the $2.3 million by their local taxes (3 to 5)
    const millville = byName(result, 'Millville');
    const centerton = byName(result, 'Centerton');
    expect(millville.localTaxBefore - millville.localTaxAfter).toBeCloseTo(((2.3e6 + 0) * 3) / 8 + 0, -4);
    expect((millville.localTaxBefore - millville.localTaxAfter) / (centerton.localTaxBefore - centerton.localTaxAfter)).toBeCloseTo(3 / 5, 6);
  });

  it("never pays a town more than its whole local school tax, and stops at the share that pays every town's", () => {
    expect(maxStateShare(data)).toBeCloseTo((100 * 21.5) / 23, 6);
    const result = runShareModel(data, assumptions({ targetShare: 99, sweptShare: 0 }));
    expect(result.statewide.shareReached).toBeCloseTo(maxStateShare(data), 4);
    for (const r of result.towns) expect(r.localTaxAfter).toBeGreaterThanOrEqual(0);
    expect(result.statewide.localTaxAfter).toBeCloseTo(0, 0);
  });

  it('gives tax bill rates on assessed value', () => {
    const result = runShareModel(data, assumptions({ targetShare: 60 }));
    const millville = byName(result, 'Millville');
    expect(millville.stateRateAfter! - millville.stateRateBefore!).toBeCloseTo((1000 * (millville.sweptAfter - 0.5e6)) / 0.5e9, 6);
    expect(millville.totalRateAfter! - millville.totalRateBefore!).toBeCloseTo((1000 * millville.schoolTaxChange) / 0.5e9, 6);
    expect(homeTaxChange(millville, 200000)).toBeCloseTo((200000 * millville.schoolTaxChange) / 0.5e9, 4);
  });
});

describe('homes', () => {
  it("counts a town by the school rate on its homes, which utility property can move apart from the town's total", () => {
    // Centerton has utility property: a tenth of its assessed value pays the local school tax but not SWEPT
    const utilities = { ...middle, assessed_valuation: 0.9e9, assessed_valuation_with_utilities: 1e9 };
    const result = runShareModel({ ...data, towns: [rich, poor, utilities] }, assumptions({ targetShare: 60 }));
    const centerton = byName(result, 'Centerton');
    const expected = (1000 * (centerton.sweptAfter - 1e6)) / 0.9e9 + (1000 * (centerton.localTaxAfter - 5e6)) / 1e9;
    expect(centerton.homeRateChange).toBeCloseTo(expected, 6);
    expect(centerton.homeMarketRateChange).toBeCloseTo(expected, 6);
    const s = result.statewide;
    expect(s.townsPayingLess + s.townsPayingMore + s.townsAboutSame).toBe(3);
  });

  it('counts a part of a town in the state\u2019s money but not among its towns', () => {
    const whole = runShareModel(data, assumptions({ targetShare: 60 }));
    const parted = runShareModel({ ...data, towns: data.towns.map(t => (t.name === 'Centerton' ? { ...t, part_of: 'Lakeside' } : t)) }, assumptions({ targetShare: 60 }));
    const s = parted.statewide;
    expect(s.townsPayingLess + s.townsPayingMore + s.townsAboutSame).toBe(2);
    expect(s.stateAfter).toBeCloseTo(whole.statewide.stateAfter, 0);
    expect(s.schoolTaxAfter).toBeCloseTo(whole.statewide.schoolTaxAfter, 0);
  });

  it('changes nothing at a share that rounds to today\u2019s', () => {
    const result = runShareModel(data, assumptions({ targetShare: 50.04 }));
    expect(result.statewide.extraStateMoney).toBe(0);
    expect(result.statewide.townsAboutSame).toBe(3);
  });
});

describe('state taxes', () => {
  const source = (code: string, total: number, kind: ShareRevenueSource['kind'] = 'rate', rate: number | null = 5): ShareRevenueSource => ({
    code, name: code, fiscal_year: 2025, status: 'actual', general_fund: total, education_trust_fund: 0, total, rate_base_total: null,
    kind, rate, rate_unit: 'percent', rate_text: null, base_text: null, citation: null, state_share_of_increase: null,
    source_url: null, revenue_source_url: null, note: null,
  });
  const assumption = (parts: Partial<SourceAssumption> = {}): SourceAssumption => ({
    include: true, baseResponse: 0, ceilingPct: null, channels: [{ label: 'All', sharePct: 100, inStatePct: 100, incomeProfile: 1 }], ...parts,
  });

  it('asks each source for its share, and spreads what a limited one can’t raise over the rest', () => {
    const sources = [source('a', 600), source('b', 300), source('lottery', 100, 'volume', null)];
    const { extra, unfunded } = allocateToSources(sources, { a: assumption(), b: assumption(), lottery: assumption({ ceilingPct: 10 }) }, 200);
    expect(extra.lottery).toBeCloseTo(10, 6);
    expect(extra.a).toBeCloseTo(190 * (600 / 900), 6);
    expect(extra.b).toBeCloseTo(190 * (300 / 900), 6);
    expect(unfunded).toBe(0);
  });

  it("charges what existing taxes can't raise to residents like a flat income tax", () => {
    const capped = { ...source('a', 10e6) };
    const result = runShareModel({ ...data, revenue_sources: [capped] }, assumptions({ targetShare: 60, sweptShare: 0, sources: { a: assumption({ ceilingPct: 10 }) } }));
    expect(result.statewide.unfunded).toBeCloseTo(2.3e6 - 1e6, 0);
    expect(sum(result.towns.map(r => r.stateTaxChange))).toBeCloseTo(2.3e6, 0);
    // Every household's income: 4,000 each at $175,000, $87,500 and $27,500
    expect(householdStateTax(result.statewide.residentTaxes, 90000)).toBeCloseTo((2.3e6 * 90000) / (4000 * (175000 + 87500 + 27500)), 4);
  });

  it('reports what no source can raise', () => {
    const sources = [source('a', 100), source('settlement', 50, 'fixed', null)];
    const { extra, unfunded } = allocateToSources(sources, { a: assumption({ ceilingPct: 20 }), settlement: assumption() }, 50);
    expect(extra.a).toBeCloseTo(20, 6);
    expect(extra.settlement).toBe(0);
    expect(unfunded).toBeCloseTo(30, 6);
  });

  it('raises a rate further when its base shrinks', () => {
    expect(rateFor(7.5, 100, 50, 0)).toBeCloseTo(11.25, 6);
    // Half the rise lost to a smaller base: revenue grows as the square root of the rate
    expect(rateFor(7.5, 100, 50, 0.5)).toBeCloseTo(7.5 * 1.5 ** 2, 6);
    expect(rateFor(7.5, 100, 0, 0.5)).toBe(7.5);
  });

  it("spreads residents' part over households by income, as each tax's income profile says", () => {
    const withSources: ShareModelData = { ...data, revenue_sources: [source('a', 10e6)] };
    const run = (incomeProfile: number, inStatePct = 100) => runShareModel(withSources, assumptions({
      targetShare: 60, sweptShare: 0, sources: { a: assumption({ channels: [{ label: 'All', sharePct: 100, inStatePct, incomeProfile }] }) },
    }));
    // Only New Hampshire's share counts
    expect(sum(run(1, 60).towns.map(r => r.stateTaxChange))).toBeCloseTo(2.3e6 * 0.6, 0);
    // In proportion to income: Lakeside's households earn $175,000, Centerton's $87,500
    const flat = run(1);
    expect(byName(flat, 'Lakeside').stateTaxChange / byName(flat, 'Centerton').stateTaxChange).toBeCloseTo(2, 6);
    expect(flat.sources[0].newRate).toBeCloseTo(5 * 1.23, 6);
    // Profile 0: the same dollars at every income
    const even = run(0);
    expect(byName(even, 'Lakeside').stateTaxChange).toBeCloseTo(byName(even, 'Millville').stateTaxChange, 2);
    expect(householdStateTax(even.statewide.residentTaxes, 30000)).toBeCloseTo(householdStateTax(even.statewide.residentTaxes, 150000), 6);
    // Below 0, as with tobacco: lower-income households pay more dollars
    const tobacco = run(-0.08);
    expect(householdStateTax(tobacco.statewide.residentTaxes, 30000)).toBeGreaterThan(householdStateTax(tobacco.statewide.residentTaxes, 150000));
    // A town's households at its median income
    expect(byName(flat, 'Centerton').stateTaxMedianHousehold).toBeCloseTo((2.3e6 * 90000) / (4000 * 290000), 4);
  });

  it("splits a business tax between its owners, workers and others, each with their own share in New Hampshire", () => {
    const bpt = { include: true, baseResponse: 0, ceilingPct: null, channels: [
      { label: 'Owners', sharePct: 40, inStatePct: 20, incomeProfile: 1.6 },
      { label: 'Workers', sharePct: 35, inStatePct: 90, incomeProfile: 1.36 },
      { label: 'Landowners and customers', sharePct: 25, inStatePct: 70, incomeProfile: 1 },
    ] };
    expect(exportedPct(bpt)).toBeCloseTo(43, 6);
    const result = runShareModel({ ...data, revenue_sources: [source('bpt', 10e6)] }, assumptions({ targetShare: 60, sweptShare: 0, sources: { bpt } }));
    expect(sum(result.towns.map(r => r.stateTaxChange))).toBeCloseTo(2.3e6 * 0.57, 0);
    expect(result.statewide.residentTaxes.parts.map(part => part.profile)).toEqual([1.6, 1.36, 1]);
  });

  it('raises a rate on its whole base when the state keeps only part of an increase', () => {
    // Meals and rooms: the state's $10 million is what's left of $14 million after towns' 30%, and towns get 30% of more
    const meals = { ...source('meals', 10e6), rate_base_total: 14e6, state_share_of_increase: 70 };
    const result = runShareModel({ ...data, revenue_sources: [meals] }, assumptions({ targetShare: 60, sweptShare: 0, sources: { meals: assumption() } }));
    expect(result.sources[0].extraRevenue).toBeCloseTo(2.3e6, 0);
    expect(result.sources[0].newRate).toBeCloseTo(5 * (1 + 2.3e6 / 0.7 / 14e6), 6);
  });
});

describe('typicalHome', () => {
  it("takes the town's median home value at its assessment level, to the thousand", () => {
    expect(typicalHome({ ...rich, median_home_value: 412345, equalization_ratio: 80 })).toBe(330000);
    expect(typicalHome({ ...rich, median_home_value: null })).toBeNull();
  });
});
