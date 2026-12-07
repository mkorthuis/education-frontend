import type { ShareTown } from './stateShareModel';

// Who in New Hampshire pays a state tax, by income. Each tax (or each part of a business tax) has an income
// profile: how a household's share grows with its income. A household with income y bears y^profile of it,
// against the same sum over every New Hampshire household:
//
//   profile 1    in proportion to income, like a flat income tax
//   profile 0    the same dollars at every income: as a share of income, steeply regressive
//   profile < 0  lower-income households pay more dollars (tobacco)
//   profile > 1  more than in proportion to income: business owners' and other capital income
//
// Every household is counted from the Census's 16 household income brackets for each town. The brackets below
// $200,000 count at their midpoints. The open top bracket is a Pareto distribution from $200,000 up to $10
// million, fitted once for the state so that, with the lower brackets, it adds up to the state's total income.
// Small towns' own top-bracket figures are too noisy to fit one by one.

/** Census table B19001's brackets, lowest first; the last has no top */
export const INCOME_BRACKETS: [number, number | null][] = [
  [0, 10000], [10000, 15000], [15000, 20000], [20000, 25000], [25000, 30000], [30000, 35000], [35000, 40000],
  [40000, 45000], [45000, 50000], [50000, 60000], [60000, 75000], [75000, 100000], [100000, 125000],
  [125000, 150000], [150000, 200000], [200000, null],
];
const TOP_FLOOR = 200000;
const TOP_CEILING = 10_000_000;
const MIDPOINTS = INCOME_BRACKETS.slice(0, -1).map(([low, high]) => (low + (high as number)) / 2);

/** E[y^k] for a Pareto distribution with shape a, cut off at TOP_CEILING */
const paretoMoment = (a: number, k: number): number => {
  const scale = (a * TOP_FLOOR ** a) / (1 - (TOP_FLOOR / TOP_CEILING) ** a);
  return scale * (Math.abs(k - a) < 1e-9
    ? Math.log(TOP_CEILING / TOP_FLOOR)
    : (TOP_CEILING ** (k - a) - TOP_FLOOR ** (k - a)) / (k - a));
};

/** The Pareto shape whose mean is the top bracket's mean income */
const fitShape = (mean: number): number => {
  let low = 1.01;
  let high = 20;
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (paretoMoment(mid, 1) > mean) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
};

/** Every town's households by income, and the state's top-bracket shape, ready to sum y^profile */
export interface IncomeDistribution {
  /** Households per bracket, by town id */
  towns: Map<number, number[]>;
  topShape: number;
  /** Each town's sum of y^profile, and the state's, by profile (to three decimals), filled as profiles are asked for */
  weights: Map<number, { towns: Map<number, number>; state: number }>;
}

export const incomeDistribution = (towns: ShareTown[]): IncomeDistribution => {
  const counted = towns.filter(town => town.income_brackets && town.income_brackets.length === INCOME_BRACKETS.length);
  const byTown = new Map(counted.map(town => [town.town_id, town.income_brackets as number[]]));
  // The top bracket's mean: the state's total income less what the lower brackets earn, over its households
  const totalIncome = counted.reduce((sum, town) => sum + (town.per_capita_income ?? 0) * (town.population ?? 0), 0);
  const lower = counted.reduce((sum, town) => sum + MIDPOINTS.reduce((s, mid, i) => s + mid * (town.income_brackets as number[])[i], 0), 0);
  const top = counted.reduce((sum, town) => sum + (town.income_brackets as number[])[MIDPOINTS.length], 0);
  const topMean = top > 0 ? Math.min(Math.max((totalIncome - lower) / top, 1.4 * TOP_FLOOR), 15 * TOP_FLOOR) : 1.4 * TOP_FLOOR;
  return { towns: byTown, topShape: fitShape(topMean), weights: new Map() };
};

/** The sum of y^profile over one town's households (0 for a town the Census doesn't count) */
export const townWeight = (dist: IncomeDistribution, townId: number, profile: number): number => {
  const counts = dist.towns.get(townId);
  if (!counts) return 0;
  const lower = MIDPOINTS.reduce((sum, mid, i) => sum + counts[i] * mid ** profile, 0);
  return lower + counts[MIDPOINTS.length] * paretoMoment(dist.topShape, profile);
};

/** Every town's sum of y^profile and the state's, worked out once per profile */
const weightsAt = (dist: IncomeDistribution, profile: number) => {
  const key = Math.round(profile * 1000) / 1000;
  const known = dist.weights.get(key);
  if (known) return known;
  const towns = new Map([...dist.towns.keys()].map(townId => [townId, townWeight(dist, townId, key)]));
  const made = { towns, state: [...towns.values()].reduce((sum, weight) => sum + weight, 0) };
  dist.weights.set(key, made);
  return made;
};

/** The sum of y^profile over every household in the state */
export const stateWeight = (dist: IncomeDistribution, profile: number): number => weightsAt(dist, profile).state;

/** One part of what a tax's New Hampshire residents pay: its dollars and their income profile, and the tax's code */
export interface ResidentPart {
  amount: number;
  profile: number;
  code: string;
}

/** A household's share of the parts: each part's dollars times its income to the profile, over the state's sum */
export const householdShare = (dist: IncomeDistribution, parts: ResidentPart[], income: number): number =>
  parts.reduce((sum, part) => {
    const total = stateWeight(dist, part.profile);
    return sum + (total > 0 && income > 0 ? (part.amount * income ** part.profile) / total : 0);
  }, 0);

/** A town's share of the parts, over all its households */
export const townShare = (dist: IncomeDistribution, parts: ResidentPart[], townId: number): number =>
  parts.reduce((sum, part) => {
    const weights = weightsAt(dist, part.profile);
    return sum + (weights.state > 0 ? (part.amount * (weights.towns.get(townId) ?? 0)) / weights.state : 0);
  }, 0);
