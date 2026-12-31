import { EntryType, isTransfer } from '@/store/slices/financeSlice';

// Where a home's property tax goes: to schools, the town and the county by the tax rate's parts, and the
// schools' part by how its school district (or two) spends its general fund, the fund property taxes pay into.

/** A town's tax rates for a year, per $1,000 of assessed value (NH Department of Revenue Administration) */
export interface TaxRates {
  municipal_rate: number;
  county_rate: number;
  local_education_rate: number;
  state_education_rate: number;
  total_rate: number;
}

/** A town's year in /finance/property-tax/town */
export interface TownTaxYear {
  town_id: number;
  town_name: string;
  tax_year: number;
  district_id: number | null;
  district_name: string | null;
  dra: TaxRates | null;
  doe: {
    cooperative_district_id: number | null;
    cooperative_district_name: string | null;
    local_education_tax: number | null;
    /** A second district the town pays into, and how much of its local school tax goes there */
    cooperative_shares: { district_id: number; district_name: string; local_education_tax: number }[];
  } | null;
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

export interface SpendingGroup {
  key: string;
  label: string;
  /** What it covers, in plain words */
  tip: string;
}

/** What school taxes pay for, by the DOE-25's functions (its account numbers) */
export const SPENDING_GROUPS: (SpendingGroup & { accounts: string[] })[] = [
  { key: 'teaching', label: 'Teaching', accounts: ['1100', '1300', '1400'], tip: 'Teachers, aides, books and classroom supplies for regular, career and technical, and other programs. Includes tuition the district pays for students it sends to other schools.' },
  { key: 'special', label: 'Special Education', accounts: ['1200'], tip: 'Teaching and tuition for students with disabilities.' },
  { key: 'students', label: 'Student Services', accounts: ['2100'], tip: 'Counselors, nurses, psychologists, and speech and other therapists.' },
  { key: 'buildings', label: 'Buildings', accounts: ['2600'], tip: 'Heat, electricity, custodians, repairs and insurance.' },
  { key: 'buses', label: 'Buses', accounts: ['2700'], tip: 'Getting students to and from school, sports and field trips.' },
  { key: 'principals', label: "Principals' Offices", accounts: ['2400'], tip: 'Principals, assistant principals and school office staff.' },
  // Together: many districts, in an SAU that does this work for several, report all of it as the superintendent's office
  { key: 'district', label: 'District Offices and Technology', accounts: ['2300', '2500', '2800'], tip: "The superintendent's office (often shared with other districts in an SAU), the school board, payroll, purchasing, hiring, legal costs and computer systems." },
  { key: 'libraries', label: 'Libraries and Teacher Training', accounts: ['2200'], tip: 'Libraries, classroom technology support, curriculum work and training for teachers.' },
  { key: 'loans', label: 'Loan Payments', accounts: ['5110', '5120'], tip: 'Principal and interest on money borrowed, mostly for school buildings.' },
  { key: 'construction', label: 'Construction', accounts: ['4000'], tip: 'Building projects and land paid for from the yearly budget rather than a loan.' },
];
const OTHER: SpendingGroup = { key: 'other', label: 'Other', tip: 'Adult education, community programs and payments to charter schools.' };
const GROUP_OF = new Map(SPENDING_GROUPS.flatMap(group => group.accounts.map(account => [account, group.key] as const)));

/** A DOE-25 report's spending lines, as /finance/report gives them */
export interface ReportSpending {
  doe_form: { year: number };
  expenditures: { value: number; entry_type_id: number }[] | null;
}

/**
 * Each group's share (0 to 1) of what a district spent from its general fund. School lunches and federal grants
 * have their own funds, which property taxes don't pay into. Money moved between the district's own funds isn't
 * spending. Null without any.
 */
export const generalFundShares = (report: ReportSpending, entryTypes: EntryType[]): Record<string, number> | null => {
  const types = new Map(entryTypes.map(type => [type.id, type]));
  const amounts: Record<string, number> = {};
  let total = 0;
  (report.expenditures ?? []).forEach(line => {
    const type = types.get(line.entry_type_id);
    if (!type || !line.value || isTransfer(type) || !type.category?.super_category?.name.startsWith('General Fund')) return;
    const key = GROUP_OF.get(type.account_no) ?? OTHER.key;
    amounts[key] = (amounts[key] ?? 0) + line.value;
    total += line.value;
  });
  if (total <= 0) return null;
  return Object.fromEntries(Object.entries(amounts).map(([key, amount]) => [key, amount / total]));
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

/** What the statewide averages need of each town (a State Share model town) */
export interface RatedTown {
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
  /** The same school taxes spent as the state's districts spend theirs together; null without the state's figures */
  stateDollars: number | null;
  /** Its share of the schools' part, 0 to 100 */
  percent: number;
}

/**
 * What the schools' part of a home's tax pays for, largest first: each district's part spent as the district
 * spends its general fund. The statewide tax is divided between two districts as the local tax is. With the state's
 * shares, each beside what the same money would pay for spent as they are, and a kind of spending the town's
 * districts have none of when it's at least 1% of the state's.
 */
export const schoolDollars = (
  schools: number, districts: { share: number; spending: Record<string, number> }[], state: Record<string, number> | null = null,
): SchoolDollar[] => {
  const groups: SpendingGroup[] = [...SPENDING_GROUPS, OTHER];
  const percents = groups.map(group => 100 * districts.reduce((sum, district) => sum + district.share * (district.spending[group.key] ?? 0), 0));
  const dollars = roundToTotal(percents.map(percent => (schools * percent) / 100), schools);
  return groups
    .map(({ key, label, tip }, index) => ({
      key, label, tip, dollars: dollars[index], percent: percents[index], stateDollars: state && Math.round(schools * (state[key] ?? 0)),
    }))
    .filter(row => row.percent > 0 || (state?.[row.key] ?? 0) >= 0.01)
    .sort((a, b) => b.percent - a.percent);
};
