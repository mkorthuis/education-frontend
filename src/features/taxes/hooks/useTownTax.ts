import { useCallback, useEffect, useState } from 'react';
import { enrollmentApi } from '@/services/api/endpoints/enrollments';
import { financeApi } from '@/services/api/endpoints/finances';
import { EntryType } from '@/store/slices/financeSlice';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { NoteFacts, WrittenNote } from '../utils/spendingNotes';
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

/** The DOE-25's account numbers for what's bought from others, tuition among it */
const PURCHASED_SERVICES = '300,400,500';

/** How many years back the page's earlier year is */
export const YEARS_BACK = 10;

/** A year's school money by who paid it, in dollars, from the DOE-25s */
export interface RevenueSources {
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

/** A district's DOE-25 for a fiscal year, with what the form itself works out */
interface Report extends ReportSpending, FormFigures {}

/** What a form works out, or every district's together (/finance/report/state) */
interface FormFigures {
  revenue_sources?: RevenueSources | null;
  tuition_paid?: ReportSpending['tuition_paid'];
  /** Only for years the state hasn't published */
  cost_per_pupil?: FormCost | null;
}
type StateReport = FormFigures & { year: number };

interface FormCost {
  total: number;
  /** The students it's divided by */
  adm_total?: number;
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

/** Each district's report for a fiscal year, asked for once; null without one */
type ReportOf = (districtId: number, year: number) => Promise<Report | null>;
const reportReader = (): ReportOf => {
  const asked = new Map<string, Promise<Report | null>>();
  const ask = async (district_id: number, year: number) => {
    try {
      return ((await financeApi.getFinanceData({ district_id, year: String(year) })) as Report[])?.[0] ?? null;
    } catch (error) {
      // The API answers 404 for a year without a report
      if ((error as { response?: { status?: number } })?.response?.status !== 404) throw error;
      return null;
    }
  };
  return (districtId, year) => {
    const key = `${districtId} ${year}`;
    if (!asked.has(key)) asked.set(key, ask(districtId, year));
    return asked.get(key)!;
  };
};

/** A district's report for a fiscal year, or the year before when it isn't in yet */
const latestReport = async (reportOf: ReportOf, districtId: number, year: number): Promise<Report | null> => {
  for (const asked of [year, year - 1]) {
    const report = await reportOf(districtId, asked);
    if (report?.expenditures?.length) return report;
  }
  return null;
};

type StateLines = { entry_type_id: number; value: number }[];

/** The state's districts' spending together for the school year, or the year before: statewide totals can be a year behind */
const stateShares = async (year: number, types: Promise<EntryType[]>, reports: Promise<StateReport[] | null>): Promise<TownTax['stateSpending']> => {
  const years = [year, year - 1];
  const [together, entryTypes, ...lines] = await Promise.all([
    reports, types, ...years.map(asked => optional<StateLines>(financeApi.getStateExpenditure({ year: String(asked) }))),
  ]);
  const newest = lines.findIndex(entry => entry?.length);
  if (newest < 0) return null;
  const { tuition_paid } = together?.find(entry => entry.year === years[newest]) ?? {};
  return sharesOf(generalFund({ doe_form: { year: years[newest] }, expenditures: lines[newest], tuition_paid }, entryTypes));
};

const spendingBefore = async (town: TownTaxYear | undefined, types: EntryType[], purchased: number | undefined, reportOf: ReportOf): Promise<TownTax['earlierSpending']> => {
  if (!town?.dra) return null;
  const districts = await Promise.all(taxDistricts(town).map(async ({ district_id, share }) => {
    // A district may have no report that far back
    const report = await optional<Report>(reportOf(district_id, town.tax_year + 1));
    const spending = report && sharesOf(generalFund(report, types, purchased));
    return spending && { share, spending };
  }));
  return districts.length && districts.every(district => district !== null) ? combinedSpending(districts) : null;
};

interface PerPupilRow { year: number; total: number | null }

/** A year's cost per student: the state's own figure, or the one from the DOE-25 forms until it's out */
const costPerStudent = (published: PerPupilRow[] | null, form: FormCost | null | undefined, year: number): CostPerStudent | null => {
  const total = published?.find(row => row.year === year)?.total;
  if (total) return { dollars: total, fromForm: false, students: null };
  // The state drops the cents
  return form ? { dollars: Math.floor(form.total), fromForm: true, students: form.adm_total ?? null } : null;
};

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
      const fundTypes = optional<{ expenditure_fund_types: { id: number; state_id: string }[] }>(financeApi.getFundTypes());
      const stateReports = optional<StateReport[]>(financeApi.getStateFinanceData());
      const stateSpending = stateShares(reportYear, entryTypes, stateReports).catch(() => null);
      const stateCosts = optional<PerPupilRow[]>(financeApi.getPerPupilExpendituresForState());
      const stateHomeValues = optional<HomeValue[]>(financeApi.getStateHomeValues());
      const residents = optional<{ year: number; enrollment: number }[]>(enrollmentApi.getTownEnrollment({ town_id: townId }));
      const reportOf = reportReader();

      const [years, types, funds] = await Promise.all([financeApi.getTownPropertyTax({ town_id: townId }) as Promise<TownTaxYear[]>, entryTypes, fundTypes]);
      const purchased = funds?.expenditure_fund_types.find(fund => fund.state_id === PURCHASED_SERVICES)?.id;
      const newest = (has: 'dra' | 'doe') => years.filter(entry => entry[has] && entry.tax_year <= taxYear + 1).sort((a, b) => b.tax_year - a.tax_year)[0];
      const rates = newest('dra');
      const split = newest('doe');
      if (!rates || !split) throw new Error(`No tax rates for town ${townId}`);
      const town: TownTaxYear = { ...rates, district_id: split.district_id, district_name: split.district_name, doe: split.doe };
      const earlierSpending = spendingBefore(years.find(entry => entry.tax_year === town.tax_year - YEARS_BACK), types, purchased, reportOf);
      // Only the April the assessments were last measured at is needed; a town without a measure has no use for one
      const measured = levelYear(years, town.tax_year);
      const homeValues = measured ? optional<HomeValue[]>(financeApi.getTownHomeValues({ town_id: townId, year: String(measured) })) : null;
      const loaded = await Promise.all(taxDistricts(town).map(async (district): Promise<{ spending: DistrictSpending; costs: PerPupilRow[] | null }> => {
        const { district_id } = district;
        const [report, written, costs] = await Promise.all([
          latestReport(reportOf, district_id, reportYear), optional<WrittenNote[]>(financeApi.getSpendingNotes({ district_id })),
          optional<PerPupilRow[]>(financeApi.getPerPupilExpendituresForDistrict({ district_id })),
        ]);
        const fund = report && { year: report.doe_form.year, ...generalFund(report, types, purchased) };
        return { costs, spending: { ...district, year: fund?.year ?? null, spending: fund && sharesOf(fund), noteFacts: fund && { name: district.name, ...fund, written: written ?? [] } } };
      }));
      const districts = loaded.map(entry => entry.spending);

      // The school figures' year: the newest the districts all have a report for. One with none at all (Hill) still has the
      // state's cost per student for the year before.
      const schoolYear = Math.min(reportYear, ...districts.map(district => district.year ?? taxYear));
      const counted = await residents;
      const students = (year: number) => counted?.filter(row => row.year === year).reduce((sum, row) => sum + row.enrollment, 0) ?? 0;
      const living = { then: students(schoolYear - YEARS_BACK), now: students(schoolYear) };
      const state = (await stateReports)?.find(row => row.year === schoolYear);
      const schools: SchoolYears = {
        year: schoolYear,
        students: living.then > 0 && living.now > 0 ? living : null,
        districts: await Promise.all(loaded.map(async ({ spending: { district_id, name, share }, costs }) => {
          const [then, now] = await Promise.all([schoolYear - YEARS_BACK, schoolYear].map(async year => {
            const report = await optional<Report>(reportOf(district_id, year));
            return { cost: costPerStudent(costs, report?.cost_per_pupil, year), sources: report?.revenue_sources ?? null };
          }));
          return { district_id, name, share, cost: { then: then.cost, now: now.cost }, sources: { then: then.sources, now: now.sources } };
        })),
        state: { cost: costPerStudent(await stateCosts, state?.cost_per_pupil, schoolYear), sources: state?.revenue_sources ?? null },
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
