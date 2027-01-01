import { reportsBenefitsApart } from '@/features/district/utils/benefitsApart';
import { listNames } from '@/features/district/utils/labels';
import { EntryType, isTransfer } from '@/store/slices/financeSlice';

// Where a home's property tax goes: to schools, the town and the county by the tax rate's parts, and the
// schools' part by how its school district (or two) spends its general fund, the fund property taxes pay into.

/** A town's tax rates for a year, per $1,000 of assessed value (NH Department of Revenue Administration) */
interface TaxRates {
  municipal_rate: number;
  county_rate: number;
  local_education_rate: number;
  state_education_rate: number;
  total_rate: number;
}

/** A fire, water or other village district in a town: only homes inside it pay its rate, on top of the town's */
interface VillageRate {
  name: string;
  rate: number;
}

/** A town's year in /finance/property-tax/town */
export interface TownTaxYear {
  town_id: number;
  town_name: string;
  tax_year: number;
  district_id: number | null;
  district_name: string | null;
  dra: (TaxRates & {
    /** The town's total assessed value, without utilities' property: a dam's or power plant's value says nothing of homes' */
    assessed_valuation: number | null;
    /** The same with utilities' property, which pays the local taxes but not the statewide one */
    assessed_valuation_with_utilities?: number | null;
    /** Assessments as a percent of market value; the state publishes a year's the next spring */
    equalization_ratio?: number | null;
  }) | null;
  doe: {
    cooperative_district_id: number | null;
    cooperative_district_name: string | null;
    local_education_tax: number | null;
    /** A second district the town pays into, and how much of its local school tax goes there */
    cooperative_shares: { district_id: number; district_name: string; local_education_tax: number }[];
  } | null;
  /** Its village districts that raise a tax, from tax year 2025 on */
  village_rates?: VillageRate[];
}

/** A school district the town's school taxes go to, and its share of them (0 to 1) */
export interface TaxDistrict {
  district_id: number;
  name: string;
  share: number;
}

/** The districts a town's school taxes go to: its own, and the cooperative that runs its other grades, if any */
export const taxDistricts = (town: TownTaxYear): TaxDistrict[] => {
  const shares = town.doe?.cooperative_shares ?? [];
  const total = town.doe?.local_education_tax ?? 0;
  const own = { district_id: town.district_id ?? town.doe?.cooperative_district_id ?? null, name: town.district_name ?? town.doe?.cooperative_district_name ?? '' };
  if (own.district_id === null) return [];
  if (!shares.length || total <= 0) return [{ district_id: own.district_id, name: own.name, share: 1 }];
  const toOthers = shares.map(entry => ({ district_id: entry.district_id, name: entry.district_name, share: entry.local_education_tax / total }));
  const rest = 1 - toOthers.reduce((sum, entry) => sum + entry.share, 0);
  return [{ district_id: own.district_id, name: own.name, share: rest }, ...toOthers].filter(entry => entry.share > 0.0005);
};

interface SpendingGroup {
  key: string;
  label: string;
  /** A shorter name for phones */
  short?: string;
  /** What it covers, in plain words */
  tip: string;
}

/** What school taxes pay for, by the DOE-25's functions (its account numbers) */
const SPENDING_GROUPS: (SpendingGroup & { accounts: string[] })[] = [
  { key: 'teaching', label: 'Teaching', accounts: ['1100', '1300', '1400'], tip: 'Teachers, aides, books and classroom supplies for regular, career and technical, and other programs.' },
  // Part of the lines above on the form, which says how much on a page of its own
  { key: 'tuition', label: 'Tuition to Other Schools', short: 'Tuition', accounts: [], tip: "What the district pays for its students at other districts' schools. It also covers buildings, offices and other costs there. Tuition for special education is under Special Education." },
  { key: 'special', label: 'Special Education', accounts: ['1200'], tip: 'Teaching and tuition for students with disabilities.' },
  { key: 'students', label: 'Student Services', accounts: ['2100'], tip: 'Counselors, nurses, psychologists, and speech and other therapists.' },
  { key: 'buildings', label: 'Buildings', accounts: ['2600'], tip: 'Heat, electricity, custodians, repairs and insurance.' },
  { key: 'buses', label: 'Buses', accounts: ['2700'], tip: 'Getting students to and from school, sports and field trips.' },
  { key: 'principals', label: "Principals' Offices", accounts: ['2400'], tip: 'Principals, assistant principals and school office staff.' },
  // Together: many districts, in an SAU that does this work for several, report all of it as the superintendent's office
  { key: 'district', label: 'District Offices and Technology', short: 'District Offices + Tech', accounts: ['2300', '2500', '2800'], tip: "The superintendent's office (often shared with other districts in an SAU), the school board, payroll, purchasing, hiring, legal costs and computer systems." },
  { key: 'libraries', label: 'Libraries and Teacher Training', short: 'Libraries + Teacher Training', accounts: ['2200'], tip: 'Libraries, classroom technology support, curriculum work and training for teachers.' },
  { key: 'loans', label: 'Loan Payments', accounts: ['5110', '5120'], tip: 'Principal and interest on money borrowed, mostly for school buildings.' },
  { key: 'construction', label: 'Construction', accounts: ['4000'], tip: 'Building projects and land paid for from the yearly budget rather than a loan.' },
  { key: 'benefits', label: 'Staff Benefits', accounts: [], tip: 'Benefits for staff across the district, which it reports together as a central cost. Includes a little other central spending.' },
];
const CENTRAL = '2800';
const OTHER: SpendingGroup = { key: 'other', label: 'Other', tip: 'Adult education, community programs and payments to charter schools.' };
const GROUP_OF = new Map(SPENDING_GROUPS.flatMap(group => group.accounts.map(account => [account, group.key] as const)));

/** A DOE-25 report's spending lines, as /finance/report gives them */
export interface ReportSpending {
  doe_form: { year: number; district_id?: number };
  /** `fund_type_id` is what it was spent on, such as salaries or purchased services; statewide totals don't say */
  expenditures: { value: number; entry_type_id: number; fund_type_id?: number }[] | null;
  /** What it paid other districts and schools for its students, which is in the lines too; null for years before it was read */
  tuition_paid?: { program: string; amount: number }[] | null;
}

/** Each kind of spending's share (0 to 1) of what a report's general fund spent (see generalFund); null without any */
export const sharesOf = ({ amounts, total }: { amounts: Record<string, number>; total: number }): Record<string, number> | null =>
  (total > 0 ? Object.fromEntries(Object.entries(amounts).map(([key, amount]) => [key, amount / total])) : null);

const SAVINGS = '5250';
// Regular and vocational programs, whose purchased services are where tuition for them belongs
const TUITION_ACCOUNTS = ['1100', '1300'];

/**
 * What a district spent from its general fund by kind, in dollars, the total, and what it put into its trust and reserve
 * funds, which isn't in either. School lunches and federal grants have their own funds, which property taxes don't pay into,
 * and money moved between the district's own funds isn't spending.
 * The lines count tuition for regular and vocational programs at other schools as teaching: it's taken out of that, to a
 * line of its own, or left in when it isn't known. `purchased` is the fund type of purchased services, which tuition is part
 * of. Some districts record part of theirs under special education, so no more is taken out than the services bought for teaching.
 */
export const generalFund = (report: ReportSpending, entryTypes: EntryType[], purchased?: number): { amounts: Record<string, number>; total: number; savings: number } => {
  const types = new Map(entryTypes.map(type => [type.id, type]));
  const amounts: Record<string, number> = {};
  const benefitsApart = reportsBenefitsApart(report.doe_form.district_id, report.doe_form.year);
  let total = 0;
  let savings = 0;
  let services = 0;
  (report.expenditures ?? []).forEach(line => {
    const type = types.get(line.entry_type_id);
    if (type?.account_no === SAVINGS && type.category?.super_category?.name.startsWith('General Fund')) savings += line.value;
    if (!type || !line.value || isTransfer(type) || !type.category?.super_category?.name.startsWith('General Fund')) return;
    const key = benefitsApart && type.account_no === CENTRAL ? 'benefits' : GROUP_OF.get(type.account_no) ?? OTHER.key;
    amounts[key] = (amounts[key] ?? 0) + line.value;
    total += line.value;
    if (line.fund_type_id === purchased && TUITION_ACCOUNTS.includes(type.account_no)) services += line.value;
  });
  if (report.tuition_paid) {
    const tuition = report.tuition_paid.filter(paid => paid.program !== 'special').reduce((sum, paid) => sum + paid.amount, 0);
    amounts.tuition = Math.max(0, Math.min(tuition, amounts.teaching ?? 0, purchased === undefined ? Infinity : services));
    amounts.teaching = (amounts.teaching ?? 0) - amounts.tuition;
  }
  return { amounts, total, savings };
};

/** Two sides of a comparison with tuition apart from teaching on both, or on neither where one side's isn't known */
export const bothAlike = (one: Record<string, number>, other: Record<string, number>): [Record<string, number>, Record<string, number>] => {
  if ('tuition' in one === 'tuition' in other) return [one, other];
  const together = ({ tuition = 0, ...rest }: Record<string, number>) => ({ ...rest, teaching: (rest.teaching ?? 0) + tuition });
  return [together(one), together(other)];
};

/** Whole dollars that add up to the rounded total: the largest remainders round up */
export const roundToTotal = (amounts: number[], total: number): number[] => {
  const floors = amounts.map(Math.floor);
  let left = Math.round(total) - floors.reduce((sum, amount) => sum + amount, 0);
  const rounded = [...floors];
  amounts.map((amount, index) => ({ index, rest: amount - floors[index] })).sort((a, b) => b.rest - a.rest).forEach(({ index }) => {
    if (left > 0) { rounded[index] += 1; left -= 1; }
  });
  return rounded;
};

/**
 * What the bill leaves out in a town with village districts, null in one without: "Excludes village tax rates. Some Conway
 * homes also pay: Center Conway Fire ($0.96 per $1,000), Fire Assessment ($1.02) and North Conway Water ($1.63)."
 */
export const villageTaxes = (town: string, rates: VillageRate[] = []): string | null => {
  // Hampton Beach Village has two rates
  const byName = new Map<string, string[]>();
  rates.filter(({ rate }) => rate > 0).forEach(({ name, rate }) => byName.set(name, [...(byName.get(name) ?? []), `$${rate.toFixed(2)}`]));
  if (!byName.size) return null;
  const said = [...byName].map(([name, each], index) => `${name} (${each.join(' or ')}${index === 0 ? ' per $1,000' : ''})`);
  return `Excludes village tax rates. Some ${town} homes also pay: ${listNames(said)}.`;
};

export interface TaxBill {
  total: number;
  schools: number;
  town: number;
  county: number;
  /** Of the schools' part, what the statewide education property tax raises; it stays in the town's schools */
  stateSchools: number;
}

/** A home's yearly property tax by where it goes, in whole dollars that add up */
export const taxBill = (rates: TaxRates, assessed: number): TaxBill => {
  const at = (rate: number) => (assessed * rate) / 1000;
  const [local, state, town, county] = roundToTotal(
    [at(rates.local_education_rate), at(rates.state_education_rate), at(rates.municipal_rate), at(rates.county_rate)],
    at(rates.local_education_rate + rates.state_education_rate + rates.municipal_rate + rates.county_rate),
  );
  return { total: local + state + town + county, schools: local + state, town, county, stateSchools: state };
};

export interface EarlierBill extends TaxBill {
  /** The home's assessed value that year */
  assessed: number;
}

// A town's total assessed value grows a few percent a year with new building; more than this is a revaluation
const REVALUED = 0.05;

/** What a town's revaluation multiplied its homes' assessed values by, from its total before and after; 1 without one */
const revaluation = (before: number | null | undefined, after: number | null | undefined): number =>
  (before && after && Math.abs(after / before - 1) > REVALUED ? after / before : 1);

/** A month's typical home value (market) in a town, from Zillow's Home Value Index; the month is its last day */
export interface HomeValue {
  month: string;
  value: number;
}

/** What the revaluations after `from` multiplied the town's homes' assessed values by, to `to` */
const revaluedSince = (dra: Map<number, TownTaxYear['dra']>, from: number, to: number): number => {
  let times = 1;
  for (let year = from + 1; year <= to; year += 1) times *= revaluation(dra.get(year - 1)?.assessed_valuation, dra.get(year)?.assessed_valuation);
  return times;
};

/** The newest year, to `taxYear`, that the state has measured the town's assessment level for, as of its April 1; 0 for none */
export const levelYear = (years: TownTaxYear[], taxYear: number): number =>
  Math.max(...years.filter(entry => entry.tax_year <= taxYear && entry.dra?.equalization_ratio).map(entry => entry.tax_year), 0);

/** The home value for a year's April, if it's there */
export const aprilValue = (homeValues: HomeValue[], year: number): number | undefined => homeValues.find(entry => entry.month.startsWith(`${year}-04`))?.value;

/**
 * A typical home's assessed value in `taxYear`: Zillow's value for it, at the town's assessment level. The state
 * measures that level as of April 1, so it goes with that April's value (a later one would come out too high), then
 * through any revaluation since. Zillow has no value for a few of the smallest towns: theirs is the Census's median
 * home value, at the level of the middle year of its five-year survey, followed the same way.
 */
export const typicalAssessed = (
  town: { median_home_value: number | null; acs_release: string | null }, years: TownTaxYear[], taxYear: number, homeValues: HomeValue[] = [],
): number | null => {
  const dra = new Map(years.map(entry => [entry.tax_year, entry.dra]));
  const measured = levelYear(years, taxYear);
  const april = aprilValue(homeValues, measured);
  const survey = Number(town.acs_release?.split('-')[1]) - 2;
  const [market, year] = april ? [april, measured] : [town.median_home_value, survey];
  const level = dra.get(year)?.equalization_ratio;
  if (!market || !level) return null;
  return Math.round((market * level * revaluedSince(dra, year, taxYear)) / 100 / 1000) * 1000;
};

/** How much more property a town has to tax than in `from`, beyond revaluations, which add none: 0.14 is 14% more. Null without every year's total */
export const addedProperty = (years: TownTaxYear[], from: number, to: number): number | null => {
  const total = new Map(years.map(entry => [entry.tax_year, entry.dra?.assessed_valuation]));
  let times = 1;
  for (let year = from + 1; year <= to; year += 1) {
    const [before, after] = [total.get(year - 1), total.get(year)];
    if (!before || !after) return null;
    if (revaluation(before, after) === 1) times *= after / before;
  }
  return times - 1;
};

/** All the property tax a town raises for schools in a year; null without its total value */
export const schoolTaxesRaised = (dra: TownTaxYear['dra'] | undefined): number | null => {
  if (!dra?.assessed_valuation) return null;
  return (dra.local_education_rate * (dra.assessed_valuation_with_utilities ?? dra.assessed_valuation) + dra.state_education_rate * dra.assessed_valuation) / 1000;
};

/**
 * The same home's bill in an earlier year, `since`. Its assessed value stays the same between revaluations; where the town's
 * total value jumped or fell, the home's is taken back by as much. (Today's value at an old rate would be far off: a town's
 * rate drops when its values go up.) Null where a year on the way is without the town's total value, since the home can't
 * be followed past it, or the earlier year isn't on file.
 */
export const earlierBill = (years: TownTaxYear[], taxYear: number, assessed: number, since: number): EarlierBill | null => {
  const newestFirst = years.filter(entry => entry.dra && entry.tax_year <= taxYear && entry.tax_year >= since).sort((a, b) => b.tax_year - a.tax_year);
  let value = assessed;
  let later: number | null = null;
  for (const { tax_year, dra } of newestFirst) {
    const total = dra!.assessed_valuation;
    if (!total) return null;
    value /= revaluation(total, later);
    later = total;
    if (tax_year === since) return { assessed: value, ...taxBill(dra!, value) };
  }
  return null;
};

/** A State Share model town with the tax year its rates are for */
export type DatedTown<T> = T & { tax_year: number };

/**
 * The model's towns with next year's rates, where they're set: the model waits for the DOE's figures, which come months
 * after DRA's rates. `rates` is DRA's for both years. The state publishes a year's equalization ratio the next spring,
 * so a town that has revalued since has its last ratio moved by as much as its total value.
 */
export const withNewestRates = <T extends RatedTown & { town_id: number; total_rate: number | null }>(
  towns: T[], taxYear: number, rates: TownTaxYear[],
): DatedTown<T>[] => {
  const find = (year: number) => new Map(rates.filter(entry => entry.tax_year === year && entry.dra).map(entry => [entry.town_id, entry.dra!]));
  const before = find(taxYear);
  const newest = find(taxYear + 1);
  return towns.map(town => {
    const dra = newest.get(town.town_id);
    if (!dra) return { ...town, tax_year: taxYear };
    const was = before.get(town.town_id)?.assessed_valuation;
    const change = was && dra.assessed_valuation ? dra.assessed_valuation / was : 1;
    const revalued = revaluation(was, dra.assessed_valuation) !== 1;
    return {
      ...town, tax_year: taxYear + 1,
      municipal_rate: dra.municipal_rate, county_rate: dra.county_rate, total_rate: dra.total_rate,
      local_education_rate: dra.local_education_rate, state_education_rate: dra.state_education_rate,
      equalization_ratio: revalued && town.equalization_ratio ? town.equalization_ratio * change : town.equalization_ratio,
      // The newest total, at market value: new building since, but not a revaluation, which adds no property
      equalized_valuation: revalued ? town.equalized_valuation : town.equalized_valuation * change,
    };
  });
};

/** What the statewide averages need of each town (a State Share model town) */
interface RatedTown {
  part_of?: string | null;
  municipal_rate: number | null;
  county_rate: number | null;
  local_education_rate: number | null;
  state_education_rate: number | null;
  /** Assessments as a percent of market value */
  equalization_ratio: number | null;
  households: number | null;
  owner_occupied_pct: number | null;
  equalized_valuation: number;
  resident_students: number | null;
}

export interface StateTaxAverage {
  /** Of the average homeowner's property tax, the percent that goes to each */
  schools: number;
  town: number;
  county: number;
  /** The average homeowner's tax per $1,000 of market value */
  marketRate: number;
  /** Property value (market) per public school student, statewide */
  valuePerStudent: number;
}

/** A town's property value (market) per public school student living there; null without any */
export const valuePerStudent = (town: RatedTown): number | null =>
  (town.resident_students ? town.equalized_valuation / town.resident_students : null);

/**
 * The property tax the average New Hampshire homeowner pays, per $1,000 of market value: each town's rate, at market
 * value since towns assess at different shares of it, counted by its homeowners. All the tax over all the property
 * would come out about 10% lower: towns with the most expensive property, which tend to have low rates, would count
 * for far more than the people who live in them.
 */
export const stateTaxAverage = (towns: RatedTown[]): StateTaxAverage | null => {
  const sum = { schools: 0, town: 0, county: 0, owners: 0, value: 0, students: 0 };
  towns.forEach(entry => {
    if (entry.part_of) return;
    const owners = ((entry.households ?? 0) * (entry.owner_occupied_pct ?? 0)) / 100;
    const level = (entry.equalization_ratio ?? 0) / 100;
    if (owners > 0 && level > 0) {
      sum.schools += owners * level * ((entry.local_education_rate ?? 0) + (entry.state_education_rate ?? 0));
      sum.town += owners * level * (entry.municipal_rate ?? 0);
      sum.county += owners * level * (entry.county_rate ?? 0);
      sum.owners += owners;
    }
    if (entry.resident_students) {
      sum.value += entry.equalized_valuation;
      sum.students += entry.resident_students;
    }
  });
  const all = sum.schools + sum.town + sum.county;
  if (all <= 0) return null;
  return {
    schools: (100 * sum.schools) / all, town: (100 * sum.town) / all, county: (100 * sum.county) / all,
    marketRate: all / sum.owners, valuePerStudent: sum.students ? sum.value / sum.students : 0,
  };
};

export interface SchoolDollar extends SpendingGroup {
  dollars: number;
  /** The other side of the comparison: the state average's, or an earlier year's; null without one */
  compareDollars: number | null;
  /** Its share of the schools' part, 0 to 100 */
  percent: number;
  /** Both sides before rounding, so a small amount's change doesn't jump with the home's value */
  exact: number;
  compareExact: number | null;
}

/** Several districts' spending as one, each by its share of the town's school taxes */
export const combinedSpending = (districts: { share: number; spending: Record<string, number> }[]): Record<string, number> => {
  const combined: Record<string, number> = {};
  districts.forEach(({ share, spending }) => Object.entries(spending).forEach(([key, part]) => { combined[key] = (combined[key] ?? 0) + share * part; }));
  return combined;
};

/**
 * What the schools' part of a home's tax pays for, largest first: spent as its districts spend their general funds, together
 * (see combinedSpending). Each kind is beside what `compare`'s dollars pay for, if given. Both sides add up to their totals,
 * so a kind of spending only one of them has is listed too.
 */
export const schoolDollars = (
  schools: number, spending: Record<string, number>, compare: { dollars: number; spending: Record<string, number> } | null = null,
): SchoolDollar[] => {
  const groups: SpendingGroup[] = [...SPENDING_GROUPS, OTHER];
  const percents = groups.map(group => 100 * (spending[group.key] ?? 0));
  const dollars = roundToTotal(percents.map(percent => (schools * percent) / 100), schools);
  const compared = compare && roundToTotal(groups.map(group => compare.dollars * (compare.spending[group.key] ?? 0)), compare.dollars);
  return groups
    .map(({ key, label, short, tip }, index) => {
      // Without a line of their own on the other side, benefits are in its other lines: not $0
      const comparable = compare !== null && (key !== 'benefits' || compare.spending[key] !== undefined);
      return {
        key, label, short, tip, dollars: dollars[index], percent: percents[index],
        compareDollars: comparable ? compared![index] : null,
        exact: (schools * percents[index]) / 100,
        compareExact: comparable ? compare.dollars * (compare.spending[key] ?? 0) : null,
      };
    })
    .filter(row => row.percent > 0 || (row.compareDollars ?? 0) > 0)
    .sort((a, b) => b.percent - a.percent || (b.compareDollars ?? 0) - (a.compareDollars ?? 0));
};

/** schoolDollars beside another year's or the state's, with tuition apart from teaching on both sides or neither */
export const schoolDollarsBeside = (schools: number, spending: Record<string, number>, compare: { dollars: number; spending: Record<string, number> }): SchoolDollar[] => {
  const [own, other] = bothAlike(spending, compare.spending);
  return schoolDollars(schools, own, { dollars: compare.dollars, spending: other });
};

/** Several kinds of spending together, under a heading */
export interface SpendingSection {
  title: string;
  rows: SchoolDollar[];
  dollars: number;
  /** Null without a comparison */
  compareDollars: number | null;
  exact: number;
  /** Null where the sides don't count the same things: one has staff benefits on their own line and the other doesn't */
  compareExact: number | null;
}

/** The spending in four sections. The last is named for what's in it: a district may have only loans. */
export const spendingSections = (rows: SchoolDollar[]): SpendingSection[] => {
  const last = [['benefits', 'Benefits'], ['loans', 'Loans'], ['other', 'Other']].filter(([key]) => rows.some(row => row.key === key)).map(([, name]) => name);
  const sections: [string, string[]][] = [
    ['Students and Teaching', ['teaching', 'tuition', 'special', 'students', 'libraries']],
    ['Buildings and Buses', ['buildings', 'buses', 'construction']],
    ['Running the Schools', ['principals', 'district']],
    [listNames(last), ['benefits', 'loans', 'other']],
  ];
  return sections
    .map(([title, keys]) => ({ title, rows: rows.filter(row => keys.includes(row.key)) }))
    .filter(section => section.rows.length > 0)
    .map(({ title, rows: own }) => ({
      title, rows: own,
      dollars: own.reduce((sum, row) => sum + row.dollars, 0),
      compareDollars: rows.some(row => row.compareDollars !== null) ? own.reduce((sum, row) => sum + (row.compareDollars ?? 0), 0) : null,
      exact: own.reduce((sum, row) => sum + row.exact, 0),
      compareExact: own.every(row => row.compareExact !== null) ? own.reduce((sum, row) => sum + row.compareExact!, 0) : null,
    }));
};
