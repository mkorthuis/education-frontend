import { useCallback, useEffect, useState } from 'react';
import { enrollmentApi } from '@/services/api/endpoints/enrollments';
import { financeApi } from '@/services/api/endpoints/finances';
import { EntryType } from '@/store/slices/financeSlice';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { NoteFacts, TuitionPaid, WrittenNote } from '../utils/spendingNotes';
import { combinedSpending, generalFund, generalFundShares, HomeValue, ReportSpending, TaxDistrict, taxDistricts, TownTaxYear } from '../utils/taxDollars';
import { ThenNow } from '../utils/tenYears';

export interface DistrictSpending extends TaxDistrict {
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

export interface CostPerStudent {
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
export interface SchoolYears {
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
  /** Ten years earlier, and how the town's districts then spent their general funds; null without either */
  earlier: { town: TownTaxYear; spending: Record<string, number> } | null;
  districts: DistrictSpending[];
  /** Each kind of spending's share of all the state's school districts' general funds, and the year's; null if it can't be had */
  stateSpending: { spending: Record<string, number>; year: number } | null;
  schools: SchoolYears;
  /** The town's typical home value by month, from Zillow, oldest first; empty for a few of the smallest towns */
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

/** A district's tuition for regular and vocational programs at other schools, by fiscal year; a year it can't be had for is null */
const tuitionPaid = async (request: Promise<unknown>): Promise<(year: number) => number | null> => {
  const rows = await optional<TuitionPaid[]>(request);
  return year => {
    const paid = rows?.find(row => row.year === year);
    return paid ? paid.regular + paid.vocational : null;
  };
};

/** The state's districts' spending together for the school year, or the year before: statewide totals can be a year behind */
const stateShares = async (year: number, types: EntryType[]): Promise<TownTax['stateSpending']> => {
  try {
    for (const asked of [year, year - 1]) {
      const lines = await financeApi.getStateExpenditure({ year: String(asked) }) as { entry_type_id: number; value: number }[];
      const paid = lines?.length ? await tuitionPaid(financeApi.getStateTuitionPaid({ year: String(asked) })) : null;
      const spending = paid && generalFundShares({ doe_form: { year: asked }, expenditures: lines }, types, paid(asked));
      if (spending) return { spending, year: asked };
    }
  } catch {
    // The page works without the comparison
  }
  return null;
};

const earlierSpending = async (town: TownTaxYear | undefined, types: EntryType[]): Promise<TownTax['earlier']> => {
  if (!town?.dra) return null;
  try {
    const districts = await Promise.all(taxDistricts(town).map(async district => {
      const [reports, paid] = await Promise.all([
        financeApi.getFinanceData({ district_id: district.district_id, year: String(town.tax_year + 1) }) as Promise<ReportSpending[]>,
        tuitionPaid(financeApi.getDistrictTuitionPaid({ district_id: district.district_id })),
      ]);
      return { share: district.share, spending: generalFundShares(reports[0], types, paid(town.tax_year + 1))! };
    }));
    return districts.length && districts.every(district => district.spending) ? { town, spending: combinedSpending(districts) } : null;
  } catch {
    // The page works without the comparison: a district may have no report that far back
    return null;
  }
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

/** The students living in the town, what each costs its districts, and where the districts' money comes from, beside the state's */
const schoolYears = async (townId: number, districts: TaxDistrict[], year: number): Promise<SchoolYears> => {
  const earlier = year - YEARS_BACK;
  const residents = async (asked: number) =>
    (await optional<{ enrollment: number }[]>(enrollmentApi.getTownEnrollment({ town_id: townId, year: asked })))?.reduce((sum, row) => sum + row.enrollment, 0) ?? 0;
  const [then, now, stateCosts, stateFormCosts, stateSources, ofDistricts] = await Promise.all([
    residents(earlier), residents(year),
    optional<PerPupilRow[]>(financeApi.getPerPupilExpendituresForState({ year: String(year) })),
    optional<FormCostRow[]>(financeApi.getFormCostPerPupilForState({ year: String(year) })),
    optional<RevenueSources[]>(financeApi.getStateRevenueSources({ year: String(year) })),
    Promise.all(districts.map(async (district): Promise<DistrictYears> => {
      const [published, forms, sources] = await Promise.all([
        optional<PerPupilRow[]>(financeApi.getPerPupilExpendituresForDistrict({ district_id: district.district_id })),
        optional<FormCostRow[]>(financeApi.getFormCostPerPupilForDistrict({ district_id: district.district_id, year: String(year) })),
        optional<RevenueSources[]>(financeApi.getDistrictRevenueSources({ district_id: district.district_id })),
      ]);
      return {
        ...district,
        cost: { then: costPerStudent(published, null, earlier), now: costPerStudent(published, forms, year) },
        sources: { then: sources?.find(row => row.year === earlier) ?? null, now: sources?.find(row => row.year === year) ?? null },
      };
    })),
  ]);
  return {
    year, districts: ofDistricts,
    students: then > 0 && now > 0 ? { then, now } : null,
    state: { cost: costPerStudent(stateCosts, stateFormCosts, year), sources: stateSources?.[0] ?? null },
  };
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
      const [years, types] = await Promise.all([
        financeApi.getTownPropertyTax({ town_id: townId }) as Promise<TownTaxYear[]>,
        financeApi.getEntryTypes() as Promise<{ expenditure_entry_types: EntryType[] }>,
      ]);
      const newest = (has: 'dra' | 'doe') => years.filter(entry => entry[has] && entry.tax_year <= taxYear + 1).sort((a, b) => b.tax_year - a.tax_year)[0];
      const rates = newest('dra');
      const split = newest('doe');
      if (!rates || !split) throw new Error(`No tax rates for town ${townId}`);
      const town: TownTaxYear = { ...rates, district_id: split.district_id, district_name: split.district_name, doe: split.doe };
      const stateSpending = stateShares(taxYear + 1, types.expenditure_entry_types);
      const earlier = earlierSpending(years.find(entry => entry.tax_year === town.tax_year - YEARS_BACK), types.expenditure_entry_types);
      const districts = await Promise.all(taxDistricts(town).map(async (district): Promise<DistrictSpending> => {
        const [report, paid, written] = await Promise.all([
          latestReport(district.district_id, taxYear + 1), tuitionPaid(financeApi.getDistrictTuitionPaid({ district_id: district.district_id })),
          optional<WrittenNote[]>(financeApi.getSpendingNotes({ district_id: district.district_id })),
        ]);
        const tuition = report && paid(report.doe_form.year);
        return {
          ...district, spending: report && generalFundShares(report, types.expenditure_entry_types, tuition), year: report?.doe_form.year ?? null,
          noteFacts: report && { name: district.name, year: report.doe_form.year, ...generalFund(report, types.expenditure_entry_types, tuition), written: written ?? [] },
        };
      }));
      const [schools, homeValues, stateHomeValues] = await Promise.all([
        // A district with no report at all (Hill) still has the state's cost per student for the year before
        schoolYears(townId, districts, Math.min(taxYear + 1, ...districts.map(district => district.year ?? taxYear))),
        optional<HomeValue[]>(financeApi.getTownHomeValues({ town_id: townId })),
        optional<HomeValue[]>(financeApi.getStateHomeValues()),
      ]);
      return {
        town, years, reportYear: taxYear + 1, districts, stateSpending: await stateSpending, earlier: await earlier,
        schools, homeValues: homeValues ?? [], stateHomeValues: stateHomeValues ?? [],
      };
    })()
      .then(result => { if (current) { setData(result); setStatus('ready'); } })
      .catch(() => { if (current) { setData(null); setStatus('failed'); } });
    return () => { current = false; };
  }, [townId, taxYear, attempt]);

  const retry = useCallback(() => setAttempt(count => count + 1), []);
  return { status, data, retry };
};
