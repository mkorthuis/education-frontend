import { householdShare, IncomeDistribution, incomeDistribution, ResidentPart, townShare } from './stateShareIncidence';

// The state share model: what happens to each town's school taxes, and to the state's own taxes, if
// New Hampshire's state government paid a larger share of school costs. Every function is pure.
//
// What the model holds fixed: total school revenue (each student costs the same), federal money, and
// districts' other local revenue (meal sales, fees, interest). So every extra dollar the state pays is a
// dollar less of local school property tax, statewide. What it changes:
//
// - The state's money. The statewide education property tax (SWEPT) counts as state money, as the Census
//   Bureau counts it. The increase is raised partly by a higher SWEPT rate and partly by the state's
//   General Fund and Education Trust Fund taxes; `sweptShare` sets the split.
// - How towns get it. Each town's adequacy formula amount (its cost of an adequate education plus
//   extraordinary need aid) goes up by the same percent, as if the per-student rates rose, or in
//   proportion to its local school tax. A town's grant is still its formula amount less its SWEPT, plus its
//   hold-harmless grant.
// - Towns whose SWEPT is more than their formula amount keep the excess under current law (upheld in
//   Rand v. State, 2025), or, as from 1999 to 2011, send it to the state.
//
// The state's other aid (building, special education, career and technical education) stays the same.

export interface ShareBaseline {
  fiscal_year: number;
  school_year: string;
  tax_year: number;
  swept: number;
  swept_rate: number;
  swept_base_tax_year: number;
  swept_base: number;
  adequacy_grant: number;
  other_state_aid: number;
  other_state_aid_year: number;
  federal: number;
  federal_year: number;
  federal_relief_left_out: number;
  local_education_tax: number;
  local_other: number;
  local_other_year: number;
  total: number;
  state_share: number;
  /** The state's median gross rent a month, for towns the Census doesn't publish one for */
  median_gross_rent: number | null;
  acs_release: string | null;
}

export interface ShareNational {
  year: number;
  code: string;
  name: string;
  kind: 'state' | 'nation';
  state_share: number;
  federal_share: number;
  local_share: number;
}

export interface ShareTown {
  town_id: number;
  name: string;
  /** Set for a part of a town the state taxes on its own (Penacook, in Concord): its money counts in the state's
  totals, but it isn't a town to choose or count */
  part_of?: string;
  districts: string[];
  resident_students: number | null;
  cost_adequate_education: number | null;
  formula_aid: number | null;
  hold_harmless: number | null;
  swept: number;
  adequacy_grant: number | null;
  final_total_state_grant: number | null;
  swept_base: number;
  local_education_tax: number;
  assessed_valuation: number;
  assessed_valuation_with_utilities: number;
  equalized_valuation: number;
  equalized_valuation_with_utilities: number;
  municipal_rate: number | null;
  county_rate: number | null;
  local_education_rate: number | null;
  state_education_rate: number | null;
  total_rate: number | null;
  equalization_ratio: number | null;
  population: number | null;
  households: number | null;
  per_capita_income: number | null;
  median_household_income: number | null;
  median_home_value: number | null;
  owner_occupied_pct: number | null;
  seasonal_pct: number | null;
  median_gross_rent: number | null;
  /** Households by income: Census's 16 brackets, under $10,000 to $200,000 or more */
  income_brackets: number[] | null;
  acs_release: string | null;
}

export interface ShareRevenueSource {
  code: string;
  name: string;
  fiscal_year: number;
  status: string;
  general_fund: number | null;
  education_trust_fund: number | null;
  total: number;
  /** What the rate raised before others' shares were taken out, where that differs from the state's total */
  rate_base_total: number | null;
  kind: 'rate' | 'volume' | 'fixed';
  rate: number | null;
  rate_unit: string | null;
  rate_text: string | null;
  base_text: string | null;
  citation: string | null;
  /** The percent of any increase the state keeps, where the law shares it (towns get 30% of meals and rooms) */
  state_share_of_increase: number | null;
  /** The law that sets the rate */
  source_url: string | null;
  /** The report the revenue was read from */
  revenue_source_url: string | null;
  note: string | null;
}

export interface ShareModelData {
  baseline: ShareBaseline;
  national: ShareNational[];
  towns: ShareTown[];
  revenue_sources: ShareRevenueSource[];
}

/**
 * Who ends up paying part of a tax: its share of the tax, the share of that paid by New Hampshire residents
 * (the rest is paid by visitors and by owners, workers and customers elsewhere), and how a household's share
 * grows with its income (see stateShareIncidence.ts). A business tax has several: its owners, workers and
 * landowners or customers; other taxes have one.
 */
export interface IncidenceChannel {
  label: string;
  sharePct: number;
  inStatePct: number;
  incomeProfile: number;
}

/** How a source can grow: by raising its rate, or (lottery, liquor) only by selling more */
export interface SourceAssumption {
  /** Whether the source is asked to pay its share of the increase at all */
  include: boolean;
  /** For each 1% the rate rises, the % the taxed base shrinks (0.2: a 10% higher rate, a 2% smaller base) */
  baseResponse: number;
  /** The most extra revenue the source can give, as a % of what it raises today; null for no limit */
  ceilingPct: number | null;
  /** Who ends up paying it; the shares add up to 100 */
  channels: IncidenceChannel[];
  /** Why these numbers, with the evidence */
  why?: string;
}

export type Distribution = 'students' | 'localTax';

export interface ShareAssumptions {
  /** The state's share of school revenue to model, in percent */
  targetShare: number;
  /** The part of the increase raised by a higher SWEPT rate, 0 to 1; the rest comes from state taxes */
  sweptShare: number;
  /** Current law: a town keeps SWEPT above its formula amount. False: it sends the excess to the state */
  keepExcessSwept: boolean;
  distribution: Distribution;
  sources: Record<string, SourceAssumption>;
  /** The % of a property tax change a landlord passes on in rent */
  rentPassThroughPct: number;
  /** A rental unit's value as a multiple of a year's rent */
  rentValueMultiple: number;
}

export interface TownResult {
  town: ShareTown;
  /** SWEPT raised in the town, before and after */
  sweptBefore: number;
  sweptAfter: number;
  /** The state's money for the town's schools: SWEPT it keeps plus its grant */
  stateMoneyBefore: number;
  stateMoneyAfter: number;
  /** SWEPT the town sends to the state (only when towns don't keep the excess) */
  sweptSentToState: number;
  localTaxBefore: number;
  localTaxAfter: number;
  /** State money beyond the town's whole school tax: the SWEPT it keeps covers more than its schools need */
  surplus: number;
  /**
   * The part of that surplus the town returns to its taxpayers, by lowering its town (municipal) tax and then, if
   * that reaches zero, the county tax it raises; and what's left beyond both, which it keeps
   */
  refundMunicipal: number;
  refundCounty: number;
  surplusKept: number;
  /** Change in the town's property tax for schools: SWEPT plus local, less what it returns; dollars, and per $1,000 of market value */
  schoolTaxChange: number;
  fullValueRateChange: number;
  /** Change in the school rates a home pays: per $1,000 of assessed value (the bill), and of market value */
  homeRateChange: number;
  homeMarketRateChange: number;
  /** The SWEPT raised beyond the town's formula amount: kept under current law, or sent to the state */
  excessSwept: number;
  /** The share of the town's assessed value that is utility property, which pays the local school tax but not SWEPT */
  utilityShare: number;
  /** Market value of property per resident student */
  valuePerStudent: number | null;
  /** Rates per $1,000 of assessed value, as on a tax bill */
  municipalRateAfter: number | null;
  countyRateAfter: number | null;
  localRateBefore: number | null;
  localRateAfter: number | null;
  stateRateBefore: number | null;
  stateRateAfter: number | null;
  totalRateBefore: number | null;
  totalRateAfter: number | null;
  /** The town's residents' part of the increase in state taxes, and a household's at the town's median income */
  stateTaxChange: number;
  stateTaxMedianHousehold: number | null;
}

/** The state taxes New Hampshire residents would pay, in parts by income profile, and every household's income */
export interface ResidentTaxes {
  parts: ResidentPart[];
  distribution: IncomeDistribution;
}

/** What a new tax, for whatever existing taxes can't raise, is assumed to look like: a flat tax on residents' income */
export const NEW_TAX_PROFILE = 1;
export const NEW_TAX = 'new_tax';

/** The % of a tax paid outside New Hampshire, from its channels */
export const exportedPct = (assumption: SourceAssumption): number =>
  100 - assumption.channels.reduce((sum, channel) => sum + (channel.sharePct * channel.inStatePct) / 100, 0);

export interface SourceResult {
  source: ShareRevenueSource;
  assumption: SourceAssumption;
  /** The share of today's General Fund and Education Trust Fund revenue it raises */
  currentShare: number;
  extraRevenue: number;
  /** The most it could raise, and whether it hit that limit */
  maxExtra: number;
  limited: boolean;
  /** For a rate: the rate needed. Null for sources that grow only by selling more */
  newRate: number | null;
  /** The extra the state's residents pay */
  residentsPay: number;
}

export interface StatewideResult {
  /** The share asked for, and the one reached (lower when it's more than the local school tax can give) */
  targetShare: number;
  shareReached: number;
  stateBefore: number;
  stateAfter: number;
  extraStateMoney: number;
  sweptBefore: number;
  sweptAfter: number;
  sweptRateBefore: number;
  sweptRateAfter: number;
  grantsBefore: number;
  grantsAfter: number;
  /** New money asked of the state's General Fund and Education Trust Fund taxes */
  extraFromStateTaxes: number;
  /** The part of that those taxes can't raise within their limits: a new tax, charged to residents by income */
  unfunded: number;
  localTaxBefore: number;
  localTaxAfter: number;
  /** Local and statewide school property tax together, every town */
  schoolTaxBefore: number;
  schoolTaxAfter: number;
  /** The formula's increase for every town, as a fraction of its formula amount (students) or local tax */
  formulaIncrease: number;
  /** Towns by the change in the school rate on homes: down, up, or within ABOUT_SAME of no change */
  townsPayingLess: number;
  townsPayingMore: number;
  townsAboutSame: number;
  householdsPayingLessPct: number;
  /** Counting the state taxes residents pay too: towns whose typical household pays less (ahead) or more (behind)
  overall, and the share of households in them */
  townsAhead: number;
  townsBehind: number;
  householdsAheadPct: number;
  householdsBehindPct: number;
  /** Towns raising more SWEPT than their formula amount, and how much more (kept or sent, by the rule chosen) */
  townsWithExcess: number;
  excessSwept: number;
  townsSendingSwept: number;
  sweptSentToState: number;
  townsWithSurplus: number;
  /** SWEPT those towns raise beyond their schools' whole property tax need; what they return; what's left */
  surplus: number;
  surplusReturned: number;
  surplusKept: number;
  residentTaxes: ResidentTaxes;
  /** Market value of property per resident student, statewide */
  valuePerStudent: number;
}

export interface ShareModelResult {
  statewide: StatewideResult;
  towns: TownResult[];
  sources: SourceResult[];
}

/** A change in a school rate smaller than this, per $1,000 of market value ($20 on a $400,000 home), is "about the same" */
export const ABOUT_SAME = 0.05;

/** The most the state's share can be: the state pays every town's whole local school tax */
export const maxStateShare = (data: ShareModelData): number => {
  const { baseline } = data;
  return 100 * (baseline.swept + baseline.adequacy_grant + baseline.other_state_aid + baseline.local_education_tax) / baseline.total;
};

/** The SWEPT's share of the state's money for schools today, the split the "current mix" scenario keeps */
export const currentSweptShare = (baseline: ShareBaseline): number =>
  baseline.swept / (baseline.swept + baseline.adequacy_grant + baseline.other_state_aid);

// Bisection to a tenth of a cent on a statewide total
const solve = (f: (x: number) => number, target: number, low: number, high: number): number => {
  let lo = low;
  let hi = high;
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
};

interface TownAid {
  formula: number;
  holdHarmless: number;
  stateMoney: number;
  weight: number;
  /** The most the formula amount can rise before the state pays more than the town's whole school tax */
  headroom: number;
}

const townAid = (town: ShareTown, distribution: Distribution): TownAid => {
  const formula = town.formula_aid ?? 0;
  const holdHarmless = town.hold_harmless ?? 0;
  const stateMoney = town.final_total_state_grant ?? town.swept + (town.adequacy_grant ?? 0);
  return {
    formula,
    holdHarmless,
    stateMoney,
    weight: distribution === 'students' ? (town.cost_adequate_education ?? 0) : town.local_education_tax,
    headroom: Math.max(0, stateMoney + town.local_education_tax - formula - holdHarmless),
  };
};

/** A town's formula amount at a formula increase, up to its headroom */
const formulaAt = (aid: TownAid, increase: number): number =>
  aid.formula + (increase >= 0 ? Math.min(increase * aid.weight, aid.headroom) : Math.max(increase * aid.weight, -aid.formula));

/** A town's grant (negative: SWEPT it sends the state) at a formula increase and SWEPT */
const grantAt = (aid: TownAid, increase: number, swept: number, keepExcess: boolean): number => {
  const owed = formulaAt(aid, increase) - swept;
  return (keepExcess ? Math.max(0, owed) : owed) + aid.holdHarmless;
};

/**
 * How much each source raises toward `needed`: in proportion to what it raises today, each up to its
 * limit, the rest spread over the sources still below theirs. Returns the extra per source and what's left.
 */
export const allocateToSources = (
  sources: ShareRevenueSource[],
  assumptions: Record<string, SourceAssumption>,
  needed: number,
): { extra: Record<string, number>; maxExtra: Record<string, number>; unfunded: number } => {
  const included = sources.filter(source => assumptions[source.code]?.include && source.total > 0);
  const maxExtra: Record<string, number> = {};
  for (const source of included) {
    const assumption = assumptions[source.code];
    const byResponse = source.kind === 'rate' && assumption.baseResponse >= 1 ? 0 : Infinity;
    const byCeiling = source.kind === 'fixed' ? 0 : assumption.ceilingPct === null ? Infinity : (assumption.ceilingPct / 100) * source.total;
    maxExtra[source.code] = Math.min(byResponse, byCeiling);
  }
  const extra: Record<string, number> = Object.fromEntries(included.map(source => [source.code, 0]));
  if (needed <= 0) {
    // Less state money: every included source gives back in proportion
    const total = included.reduce((sum, source) => sum + source.total, 0);
    for (const source of included) extra[source.code] = total ? (needed * source.total) / total : 0;
    return { extra, maxExtra, unfunded: 0 };
  }
  let remaining = needed;
  let open = included.filter(source => maxExtra[source.code] > 0);
  while (remaining > 1e-6 && open.length > 0) {
    const total = open.reduce((sum, source) => sum + source.total, 0);
    const capped = open.filter(source => extra[source.code] + (remaining * source.total) / total >= maxExtra[source.code]);
    if (capped.length === 0) {
      for (const source of open) extra[source.code] += (remaining * source.total) / total;
      remaining = 0;
      break;
    }
    for (const source of capped) {
      remaining -= maxExtra[source.code] - extra[source.code];
      extra[source.code] = maxExtra[source.code];
    }
    open = open.filter(source => !capped.includes(source));
  }
  return { extra, maxExtra, unfunded: Math.max(0, remaining) };
};

/** The rate that raises `extra` more than today: revenue grows as the rate to the power (1 - base response) */
export const rateFor = (rate: number, revenue: number, extra: number, baseResponse: number): number => {
  if (extra === 0 || revenue <= 0) return rate;
  const growth = 1 + extra / revenue;
  if (growth <= 0) return 0;
  return rate * growth ** (1 / (1 - Math.min(baseResponse, 0.99)));
};

// Every household's income, worked out once for a set of towns
const distributions = new WeakMap<ShareTown[], IncomeDistribution>();
const incomeDistributionOf = (towns: ShareTown[]): IncomeDistribution => {
  const known = distributions.get(towns);
  if (known) return known;
  const made = incomeDistribution(towns);
  distributions.set(towns, made);
  return made;
};

export const runShareModel = (data: ShareModelData, assumptions: ShareAssumptions): ShareModelResult => {
  const { baseline, towns } = data;
  const stateBefore = baseline.swept + baseline.adequacy_grant + baseline.other_state_aid;
  // Today's share to the whole percent (as the page shows it) is today's exactly, so "NH today" changes nothing
  const today = (100 * stateBefore) / baseline.total;
  const asked = Math.round(assumptions.targetShare) === Math.round(today) ? today : assumptions.targetShare;
  const target = Math.min(Math.max(asked, 0), maxStateShare(data));
  const extraStateMoney = (target / 100) * baseline.total - stateBefore;

  // SWEPT rises by its part of the increase, in every town at the same rate
  const sweptAfterTotal = Math.max(0, baseline.swept + assumptions.sweptShare * extraStateMoney);
  const sweptScale = baseline.swept > 0 ? sweptAfterTotal / baseline.swept : 1;
  const grantsTarget = baseline.adequacy_grant + (1 - assumptions.sweptShare) * extraStateMoney;

  const aid = towns.map(town => townAid(town, assumptions.distribution));
  const sweptAfter = towns.map(town => town.swept * sweptScale);
  const grantsAt = (increase: number) =>
    aid.reduce((sum, townAid_, i) => sum + grantAt(townAid_, increase, sweptAfter[i], assumptions.keepExcessSwept), 0);
  // The formula increase that pays the grants asked for; the most it can be pays every town's whole school tax
  const maxIncrease = Math.max(...aid.map(a => (a.weight > 0 ? a.headroom / a.weight : 0)), 0) + 1;
  const increase = solve(grantsAt, grantsTarget, -1, maxIncrease);

  const results: TownResult[] = towns.map((town, i) => {
    const grant = grantAt(aid[i], increase, sweptAfter[i], assumptions.keepExcessSwept);
    const sweptSentToState = Math.max(0, -grant);
    const stateMoneyAfter = sweptAfter[i] + grant;
    const localNeeded = town.local_education_tax - (stateMoneyAfter - aid[i].stateMoney);
    // Under 50 cents of local school tax left is none (the bisection leaves fractions of a cent)
    const localTaxAfter = localNeeded < 0.5 ? 0 : localNeeded;
    // SWEPT beyond everything the schools now get from property tax goes back to the town's taxpayers: first by
    // lowering its town tax, then the county tax it raises, each to no less than zero; any more, it keeps
    const surplus = Math.max(0, -localNeeded);
    const avu = town.assessed_valuation_with_utilities;
    const refundMunicipal = Math.min(surplus, Math.max(0, ((town.municipal_rate ?? 0) * avu) / 1000));
    const refundCounty = Math.min(surplus - refundMunicipal, Math.max(0, ((town.county_rate ?? 0) * avu) / 1000));
    const schoolTaxChange = sweptAfter[i] - town.swept + localTaxAfter - town.local_education_tax - refundMunicipal - refundCounty;
    const perThousand = (dollars: number) => (avu > 0 ? (1000 * dollars) / avu : 0);
    // A town with no local school tax left has a local rate of $0.00, whatever rounding DRA's published rate carries
    const localRateChange = localTaxAfter === 0 && town.local_education_rate !== null
      ? -town.local_education_rate : perThousand(localTaxAfter - town.local_education_tax);
    const municipalRateChange = -perThousand(refundMunicipal);
    const countyRateChange = -perThousand(refundCounty);
    const stateRateChange = town.assessed_valuation > 0 ? (1000 * (sweptAfter[i] - town.swept)) / town.assessed_valuation : 0;
    const plus = (rate: number | null, change: number) => (rate === null ? null : rate + change);
    const homeRateChange = localRateChange + stateRateChange + municipalRateChange + countyRateChange;
    return {
      town,
      sweptBefore: town.swept,
      sweptAfter: sweptAfter[i],
      stateMoneyBefore: aid[i].stateMoney,
      stateMoneyAfter,
      sweptSentToState,
      localTaxBefore: town.local_education_tax,
      localTaxAfter,
      surplus,
      refundMunicipal,
      refundCounty,
      surplusKept: surplus - refundMunicipal - refundCounty,
      schoolTaxChange,
      fullValueRateChange: town.equalized_valuation_with_utilities > 0
        ? (1000 * schoolTaxChange) / town.equalized_valuation_with_utilities : 0,
      homeRateChange,
      homeMarketRateChange: homeRateChange * assessmentLevel(town),
      excessSwept: Math.max(0, sweptAfter[i] - formulaAt(aid[i], increase)),
      utilityShare: town.assessed_valuation_with_utilities > 0 ? 1 - town.assessed_valuation / town.assessed_valuation_with_utilities : 0,
      valuePerStudent: town.resident_students ? town.equalized_valuation_with_utilities / town.resident_students : null,
      municipalRateAfter: plus(town.municipal_rate, municipalRateChange),
      countyRateAfter: plus(town.county_rate, countyRateChange),
      localRateBefore: town.local_education_rate,
      localRateAfter: plus(town.local_education_rate, localRateChange),
      stateRateBefore: town.state_education_rate,
      stateRateAfter: plus(town.state_education_rate, stateRateChange),
      totalRateBefore: town.total_rate,
      totalRateAfter: plus(town.total_rate, homeRateChange),
      stateTaxChange: 0,
      stateTaxMedianHousehold: null,
    };
  });

  // The grants the formula pays, and what the state's taxes must add: grants less any SWEPT towns send in
  const sweptSent = results.reduce((sum, r) => sum + r.sweptSentToState, 0);
  const grantsAfter = results.reduce((sum, r) => sum + Math.max(0, r.stateMoneyAfter - r.sweptAfter), 0);
  const extraFromStateTaxes = grantsAfter - sweptSent - baseline.adequacy_grant;
  const { extra, maxExtra, unfunded } = allocateToSources(data.revenue_sources, assumptions.sources, extraFromStateTaxes);
  const sources: SourceResult[] = data.revenue_sources
    .filter(source => assumptions.sources[source.code])
    .map(source => {
      const assumption = assumptions.sources[source.code];
      const extraRevenue = extra[source.code] ?? 0;
      return {
        source,
        assumption,
        currentShare: 0,
        extraRevenue,
        maxExtra: maxExtra[source.code] ?? 0,
        limited: assumption.include && extraRevenue > 0 && extraRevenue >= (maxExtra[source.code] ?? Infinity) - 1,
        // A rate raises its whole base; where others share an increase, it must raise more for the state to get its part
        newRate: source.kind === 'rate' && source.rate !== null && assumption.include
          ? rateFor(source.rate, source.rate_base_total ?? source.total, extraRevenue / ((source.state_share_of_increase ?? 100) / 100), assumption.baseResponse)
          : null,
        residentsPay: extraRevenue * (1 - exportedPct(assumption) / 100),
      };
    });
  const sourcesTotal = data.revenue_sources.reduce((sum, source) => sum + source.total, 0);
  for (const result of sources) result.currentShare = sourcesTotal ? result.source.total / sourcesTotal : 0;

  // Residents' part of each tax, by who pays it and how that grows with income, spread over every household.
  // What existing taxes can't raise would take a new tax, charged to residents like a flat income tax.
  const distribution = incomeDistributionOf(towns);
  const parts: ResidentPart[] = [
    ...sources.flatMap(s => s.assumption.channels.map(channel => ({
      amount: (s.extraRevenue * channel.sharePct * channel.inStatePct) / 10000,
      profile: channel.incomeProfile,
      code: s.source.code,
    }))),
    ...(unfunded > 0 ? [{ amount: unfunded, profile: NEW_TAX_PROFILE, code: NEW_TAX }] : []),
  ].filter(part => part.amount !== 0);
  for (const result of results) {
    const town = result.town;
    result.stateTaxChange = townShare(distribution, parts, town.town_id);
    result.stateTaxMedianHousehold = town.median_household_income ? householdShare(distribution, parts, town.median_household_income) : null;
  }

  const householdsOf = (list: TownResult[]) => list.reduce((sum, r) => sum + (r.town.households ?? 0), 0);
  const allHouseholds = householdsOf(results);
  const wholeTowns = results.filter(r => !r.town.part_of);
  const paysLess = wholeTowns.filter(r => r.homeMarketRateChange <= -ABOUT_SAME);
  const paysMore = wholeTowns.filter(r => r.homeMarketRateChange >= ABOUT_SAME);
  // Counting state taxes too: a typical home's change in property tax plus the state taxes of a household at the
  // town's median income, per $1,000 of the home's market value, so "about the same" means what it does for homes
  const overall = (r: TownResult) =>
    r.homeMarketRateChange + (r.town.median_home_value ? (1000 * (r.stateTaxMedianHousehold ?? 0)) / r.town.median_home_value : 0);
  const ahead = wholeTowns.filter(r => overall(r) <= -ABOUT_SAME);
  const behind = wholeTowns.filter(r => overall(r) >= ABOUT_SAME);

  const stateAfter = stateBefore + extraStateMoney;
  return {
    statewide: {
      targetShare: assumptions.targetShare,
      shareReached: (100 * stateAfter) / baseline.total,
      stateBefore,
      stateAfter,
      extraStateMoney,
      sweptBefore: baseline.swept,
      sweptAfter: sweptAfterTotal,
      sweptRateBefore: baseline.swept_rate,
      sweptRateAfter: baseline.swept_rate * sweptScale,
      grantsBefore: baseline.adequacy_grant,
      grantsAfter,
      extraFromStateTaxes,
      unfunded,
      localTaxBefore: baseline.local_education_tax,
      localTaxAfter: results.reduce((sum, r) => sum + r.localTaxAfter, 0),
      schoolTaxBefore: baseline.local_education_tax + baseline.swept,
      // Net of what towns return through lower town and county taxes
      schoolTaxAfter: results.reduce((sum, r) => sum + r.localTaxAfter + r.sweptAfter - r.refundMunicipal - r.refundCounty, 0),
      formulaIncrease: increase,
      townsPayingLess: paysLess.length,
      townsPayingMore: paysMore.length,
      townsAboutSame: wholeTowns.length - paysLess.length - paysMore.length,
      householdsPayingLessPct: allHouseholds ? (100 * householdsOf(paysLess)) / allHouseholds : 0,
      townsAhead: ahead.length,
      townsBehind: behind.length,
      householdsAheadPct: allHouseholds ? (100 * householdsOf(ahead)) / allHouseholds : 0,
      householdsBehindPct: allHouseholds ? (100 * householdsOf(behind)) / allHouseholds : 0,
      townsWithExcess: results.filter(r => r.excessSwept > 0.5).length,
      excessSwept: results.reduce((sum, r) => sum + r.excessSwept, 0),
      townsSendingSwept: results.filter(r => r.sweptSentToState > 0.5).length,
      sweptSentToState: sweptSent,
      townsWithSurplus: results.filter(r => r.surplus > 0.5).length,
      surplus: results.reduce((sum, r) => sum + r.surplus, 0),
      surplusReturned: results.reduce((sum, r) => sum + r.refundMunicipal + r.refundCounty, 0),
      surplusKept: results.reduce((sum, r) => sum + r.surplusKept, 0),
      residentTaxes: { parts, distribution },
      valuePerStudent: towns.reduce((sum, town) => sum + town.equalized_valuation_with_utilities, 0)
        / Math.max(towns.reduce((sum, town) => sum + (town.resident_students ?? 0), 0), 1),
    },
    towns: results,
    sources,
  };
};

/** A town's assessed value as a share of market value (DRA's equalization ratio), 1 when it isn't known */
export const assessmentLevel = (town: ShareTown): number => (town.equalization_ratio ? town.equalization_ratio / 100 : 1);

/** A typical home's assessed value: the town's median home value (Census) at the town's assessment level */
export const typicalHome = (town: ShareTown): number | null => {
  if (!town.median_home_value) return null;
  return Math.round((town.median_home_value * assessmentLevel(town)) / 1000) * 1000;
};

/** The state taxes residents pay, by kind: which fall most on higher incomes (business) and which on lower */
export const STATE_TAX_GROUPS: { key: string; label: string; codes: string[] | null }[] = [
  { key: 'business', label: 'Business Taxes', codes: ['bpt', 'bet'] },
  { key: 'sin', label: 'Tobacco, Alcohol, Gambling', codes: ['tobacco', 'liquor', 'beer', 'lottery', 'video_lottery'] },
  { key: 'other', label: 'Meals, Real Estate Transfer and Other', codes: null },
  { key: 'new', label: 'A New Tax', codes: [NEW_TAX] },
];

/** Each group of state taxes with its parts, leaving out groups with nothing in them (a dollar or more either way:
when the state's share falls, its taxes do too) */
export const groupedTaxes = (taxes: ResidentTaxes): { key: string; label: string; parts: ResidentPart[] }[] => {
  const named = STATE_TAX_GROUPS.flatMap(group => group.codes ?? []);
  return STATE_TAX_GROUPS
    .map(group => ({
      key: group.key,
      label: group.label,
      parts: taxes.parts.filter(part => (group.codes ? group.codes.includes(part.code ?? '') : !named.includes(part.code ?? ''))),
    }))
    .filter(group => group.parts.some(part => Math.abs(part.amount) >= 1));
};

/** One household's share of the state taxes residents pay, at its income */
export const householdStateTax = (taxes: ResidentTaxes, income: number): number =>
  householdShare(taxes.distribution, taxes.parts, income);

/** The change in a home's yearly property tax, from its assessed value and the change in its rates: the two school
rates, and the town and county rates where the town returns SWEPT it doesn't need */
export const homeTaxChange = (result: TownResult, assessedValue: number): number => (assessedValue * result.homeRateChange) / 1000;

/** A renter's monthly rent change, if the landlord passes on part of the change in the school rate on the unit */
export const rentChange = (result: TownResult, assumptions: ShareAssumptions, monthlyRent = result.town.median_gross_rent): number | null => {
  if (!monthlyRent) return null;
  const unitValue = monthlyRent * 12 * assumptions.rentValueMultiple;
  return (unitValue * (result.homeMarketRateChange / 1000) * (assumptions.rentPassThroughPct / 100)) / 12;
};
