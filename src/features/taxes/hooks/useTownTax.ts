import { useCallback, useEffect, useState } from 'react';
import { enrollmentApi } from '@/services/api/endpoints/enrollments';
import { financeApi } from '@/services/api/endpoints/finances';
import { EntryType } from '@/store/slices/financeSlice';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { NoteFacts, TuitionPaid, WrittenNote } from '../utils/spendingNotes';
import { combinedSpending, generalFund, HomeValue, levelYear, ReportSpending, sharesOf, TaxDistrict, taxDistricts, TownTaxYear } from '../utils/taxDollars';
import { ThenNow } from '../utils/tenYears';

interface DistrictSpending extends TaxDistrict {
  /** Each kind of spending's share of its general fund; null when the site has no report for it */
  spending: Record<string, number> | null;
  /** The report's fiscal year (2026: 2025-26); null without one */
  year: number | null;
  /** What the notes about its spending are written from; null without a report */
  noteFacts: NoteFacts | null;
}

/** How many years back the page's earlier year is */
export const YEARS_BACK = 10;

/** A year's school money by who paid it, in dollars, from the DOE-25s */
export interface RevenueSources {
  year: number;
  /** With SWEPT, which stays in the town */
  property_tax: number;
  state_federal: number;
  /** Of the state's, its aid toward school building loans */
  building_aid: number;
  /** Everything else: tuition, meals, interest, gifts, fees */
  other: number;
  tuition: number;
  /** Of tuition, what other districts pay for the students they send */
  tuition_from_districts: number;
  meal_sales: number;
  interest: number;
  gifts: number;
  total: number;
}

interface CostPerStudent {
  dollars: number;
  /** From the district's own form (or, for the state, all of theirs): the state hasn't published the year's yet */
  fromForm: boolean;
  /** The students it's divided by, everyone in the district's schools; only a form says */
  students: number | null;
}

/** Two years' figures, either of which can be missing */
export interface Years<T> {
  then: T | null;
  now: T | null;
}

/** What a district's students cost and where its money comes from, in the page's school year and ten years before */
export interface DistrictYears extends TaxDistrict {
  cost: Years<CostPerStudent>;
  sources: Years<RevenueSources>;
}

/** The school figures beside the bill: the newest school year the town's districts all have a report for */
interface SchoolYears {
  /** The fiscal year (2026: 2025-26) */
  year: number;
  /** Public school students living in the town */
  students: ThenNow | null;
  districts: DistrictYears[];
  state: { cost: CostPerStudent | null; sources: RevenueSources | null };
}

export interface TownTax {
  /** The town's newest rates, with the districts its school taxes went to in the last year the DOE has */
  town: TownTaxYear;
  /** Every year on file, the page's among them */
  years: TownTaxYear[];
  /** The newest fiscal year of spending reports (2026: 2025-26), which can be a year behind the taxes */
  reportYear: number;
  /** How the town's districts spent their general funds ten years earlier, together; null without every report */
  earlierSpending: Record<string, number> | null;
  districts: DistrictSpending[];
  /** Each kind of spending's share of all the state's school districts' general funds; null if it can't be had */
  stateSpending: Record<string, number> | null;
  schools: SchoolYears;
  /** The town's typical home value, from Zillow, for the year its assessments were last measured; empty for a few of the smallest */
  homeValues: HomeValue[];
  /** The state's, for the months the site has: the newest, and the April the assessment levels are measured at */
  stateHomeValues: HomeValue[];
}

/** The page works without what `request` asks for: null when it fails */
const optional = async <T,>(request: Promise<unknown>): Promise<T | null> => {
  try {
    return (await request) as T;
  } catch {
    return null;
  }
};

/** A district's report for a fiscal year, or the year before when it isn't in yet */
const latestReport = async (districtId: number, year: number): Promise<ReportSpending | null> => {
  for (const asked of [year, year - 1]) {
    try {
      const reports = await financeApi.getFinanceData({ district_id: districtId, year: String(asked) }) as ReportSpending[];
      if (reports?.[0]?.expenditures?.length) return reports[0];
    } catch (error) {
      // The API answers 404 for a year without a report
      if ((error as { response?: { status?: number } })?.response?.status !== 404) throw error;
    }
  }
  return null;
};

/** Tuition for regular and vocational programs at other schools in a fiscal year, a district's or the state's; null if it can't be had */
const tuitionIn = (paid: TuitionPaid[] | null, year: number): number | null => {
  const row = paid?.find(entry => entry.year === year);
  return row ? row.regular + row.vocational : null;
};

type StateLines = { entry_type_id: number; value: number }[];

/** The state's districts' spending together for the school year, or the year before: statewide totals can be a year behind */
const stateShares = async (year: number, types: Promise<EntryType[]>): Promise<TownTax['stateSpending']> => {
  const years = [year, year - 1];
  const [paid, entryTypes, ...lines] = await Promise.all([
    optional<TuitionPaid[]>(financeApi.getStateTuitionPaid()), types,
    ...years.map(asked => optional<StateLines>(financeApi.getStateExpenditure({ year: String(asked) }))),
  ]);
  const newest = lines.findIndex(entry => entry?.length);
  if (newest < 0) return null;
  return sharesOf(generalFund({ doe_form: { year: years[newest] }, expenditures: lines[newest] }, entryTypes, tuitionIn(paid, years[newest])));
};

const spendingBefore = async (town: TownTaxYear | undefined, types: EntryType[], tuitionPaid: (districtId: number) => Promise<TuitionPaid[] | null>): Promise<TownTax['earlierSpending']> => {
  if (!town?.dra) return null;
  const year = town.tax_year + 1;
  const districts = await Promise.all(taxDistricts(town).map(async ({ district_id, share }) => {
    // A district may have no report that far back
    const [reports, paid] = await Promise.all([optional<ReportSpending[]>(financeApi.getFinanceData({ district_id, year: String(year) })), tuitionPaid(district_id)]);
    const spending = reports?.[0] ? sharesOf(generalFund(reports[0], types, tuitionIn(paid, year))) : null;
    return spending && { share, spending };
  }));
  return districts.length && districts.every(district => district !== null) ? combinedSpending(districts) : null;
};

interface PerPupilRow { year: number; total: number | null }
interface FormCostRow { year: number; total: number; adm_total?: number }

/** A year's cost per student: the state's own figure, or the one from the DOE-25 forms until it's out */
const costPerStudent = (published: PerPupilRow[] | null, forms: FormCostRow[] | null, year: number): CostPerStudent | null => {
  const total = published?.find(row => row.year === year)?.total;
  if (total) return { dollars: total, fromForm: false, students: null };
  const form = forms?.find(row => row.year === year);
  // The state drops the cents
  return form ? { dollars: Math.floor(form.total), fromForm: true, students: form.adm_total ?? null } : null;
};

/** Costs per student and revenue for every year on file, a district's or the state's */
const schoolMoney = (costs: Promise<unknown>, formCosts: Promise<unknown>, sources: Promise<unknown>) =>
  Promise.all([optional<PerPupilRow[]>(costs), optional<FormCostRow[]>(formCosts), optional<RevenueSources[]>(sources)]);
type SchoolMoney = Awaited<ReturnType<typeof schoolMoney>>;

const moneyIn = ([costs, formCosts, sources]: SchoolMoney, year: number) => ({
  cost: costPerStudent(costs, formCosts, year), sources: sources?.find(row => row.year === year) ?? null,
});

/**
 * A town's newest tax rates, and how the districts its school taxes go to spend them. `taxYear` is the last with every
 * publisher's figures, whose school year has spending reports; a town's rates can be from the year after.
 */
export const useTownTax = (townId: number | null, taxYear: number | null): { status: PageLoadStatus | 'idle'; data: TownTax | null; retry: () => void } => {
  const [data, setData] = useState<TownTax | null>(null);
  const [status, setStatus] = useState<PageLoadStatus | 'idle'>('idle');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (townId === null || taxYear === null) {
      setData(null);
      setStatus('idle');
      return undefined;
    }
    let current = true;
    setStatus('loading');
    (async () => {
      const reportYear = taxYear + 1;
      // Everything that depends on neither the town's districts nor their reports is asked for at once
      const entryTypes = (financeApi.getEntryTypes() as Promise<{ expenditure_entry_types: EntryType[] }>).then(all => all.expenditure_entry_types);
      const stateSpending = stateShares(reportYear, entryTypes).catch(() => null);
      const stateMoney = schoolMoney(financeApi.getPerPupilExpendituresForState(), financeApi.getFormCostPerPupilForState(), financeApi.getStateRevenueSources());
      const stateHomeValues = optional<HomeValue[]>(financeApi.getStateHomeValues());
      const residents = optional<{ year: number; enrollment: number }[]>(enrollmentApi.getTownEnrollment({ town_id: townId }));
      // The districts of ten years ago can be the same ones: each is asked about once
      const asked = new Map<number, Promise<TuitionPaid[] | null>>();
      const tuitionPaid = (districtId: number) => {
        if (!asked.has(districtId)) asked.set(districtId, optional<TuitionPaid[]>(financeApi.getDistrictTuitionPaid({ district_id: districtId })));
        return asked.get(districtId)!;
      };

      const [years, types] = await Promise.all([financeApi.getTownPropertyTax({ town_id: townId }) as Promise<TownTaxYear[]>, entryTypes]);
      const newest = (has: 'dra' | 'doe') => years.filter(entry => entry[has] && entry.tax_year <= taxYear + 1).sort((a, b) => b.tax_year - a.tax_year)[0];
      const rates = newest('dra');
      const split = newest('doe');
      if (!rates || !split) throw new Error(`No tax rates for town ${townId}`);
      const town: TownTaxYear = { ...rates, district_id: split.district_id, district_name: split.district_name, doe: split.doe };
      const earlierSpending = spendingBefore(years.find(entry => entry.tax_year === town.tax_year - YEARS_BACK), types, tuitionPaid);
      // Only the April the assessments were last measured at is needed; a town without a measure has no use for one
      const measured = levelYear(years, town.tax_year);
      const homeValues = measured ? optional<HomeValue[]>(financeApi.getTownHomeValues({ town_id: townId, year: String(measured) })) : null;
      const loaded = await Promise.all(taxDistricts(town).map(async (district): Promise<{ spending: DistrictSpending; money: SchoolMoney }> => {
        const { district_id } = district;
        const [report, paid, written, money] = await Promise.all([
          latestReport(district_id, reportYear), tuitionPaid(district_id), optional<WrittenNote[]>(financeApi.getSpendingNotes({ district_id })),
          schoolMoney(financeApi.getPerPupilExpendituresForDistrict({ district_id }), financeApi.getFormCostPerPupilForDistrict({ district_id }), financeApi.getDistrictRevenueSources({ district_id })),
        ]);
        const year = report?.doe_form.year ?? null;
        const fund = report && year ? { year, ...generalFund(report, types, tuitionIn(paid, year)) } : null;
        return { money, spending: { ...district, year, spending: fund && sharesOf(fund), noteFacts: fund && { name: district.name, ...fund, written: written ?? [] } } };
      }));
      const districts = loaded.map(entry => entry.spending);

      // The school figures' year: the newest the districts all have a report for. One with none at all (Hill) still has the
      // state's cost per student for the year before.
      const schoolYear = Math.min(reportYear, ...districts.map(district => district.year ?? taxYear));
      const counted = await residents;
      const students = (year: number) => counted?.filter(row => row.year === year).reduce((sum, row) => sum + row.enrollment, 0) ?? 0;
      const living = { then: students(schoolYear - YEARS_BACK), now: students(schoolYear) };
      const schools: SchoolYears = {
        year: schoolYear,
        students: living.then > 0 && living.now > 0 ? living : null,
        districts: loaded.map(({ spending: { district_id, name, share }, money }) => {
          const [then, now] = [moneyIn(money, schoolYear - YEARS_BACK), moneyIn(money, schoolYear)];
          return { district_id, name, share, cost: { then: then.cost, now: now.cost }, sources: { then: then.sources, now: now.sources } };
        }),
        state: moneyIn(await stateMoney, schoolYear),
      };
      return {
        town, years, reportYear, districts, schools, stateSpending: await stateSpending, earlierSpending: await earlierSpending,
        homeValues: (await homeValues) ?? [], stateHomeValues: (await stateHomeValues) ?? [],
      };
    })()
      .then(result => { if (current) { setData(result); setStatus('ready'); } })
      .catch(() => { if (current) { setData(null); setStatus('failed'); } });
    return () => { current = false; };
  }, [townId, taxYear, attempt]);

  const retry = useCallback(() => setAttempt(count => count + 1), []);
  return { status, data, retry };
};
