import { useCallback, useEffect, useState } from 'react';
import { financeApi } from '@/services/api/endpoints/finances';
import { EntryType } from '@/store/slices/financeSlice';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { combinedSpending, generalFundShares, ReportSpending, TaxDistrict, taxDistricts, TownTaxYear } from '../utils/taxDollars';

export interface DistrictSpending extends TaxDistrict {
  /** Each kind of spending's share of its general fund; null when the site has no report for it */
  spending: Record<string, number> | null;
  /** The report's fiscal year (2026: 2025-26); null without one */
  year: number | null;
}

/** How many years back the page's earlier year is */
export const YEARS_BACK = 10;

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
  /** Each kind of spending's share of all the state's school districts' general funds; null if it can't be had */
  stateSpending: Record<string, number> | null;
}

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

/** The state's districts' spending together for the school year, or the year before: statewide totals can be a year behind */
const stateShares = async (year: number, types: EntryType[]): Promise<Record<string, number> | null> => {
  try {
    for (const asked of [year, year - 1]) {
      const lines = await financeApi.getStateExpenditure({ year: String(asked) }) as { entry_type_id: number; value: number }[];
      if (lines?.length) return generalFundShares({ doe_form: { year: asked }, expenditures: lines }, types);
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
      const reports = await financeApi.getFinanceData({ district_id: district.district_id, year: String(town.tax_year + 1) }) as ReportSpending[];
      return { share: district.share, spending: generalFundShares(reports[0], types)! };
    }));
    return districts.length && districts.every(district => district.spending) ? { town, spending: combinedSpending(districts) } : null;
  } catch {
    // The page works without the comparison: a district may have no report that far back
    return null;
  }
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
        const report = await latestReport(district.district_id, taxYear + 1);
        return { ...district, spending: report && generalFundShares(report, types.expenditure_entry_types), year: report?.doe_form.year ?? null };
      }));
      return { town, years, reportYear: taxYear + 1, districts, stateSpending: await stateSpending, earlier: await earlier };
    })()
      .then(result => { if (current) { setData(result); setStatus('ready'); } })
      .catch(() => { if (current) { setData(null); setStatus('failed'); } });
    return () => { current = false; };
  }, [townId, taxYear, attempt]);

  const retry = useCallback(() => setAttempt(count => count + 1), []);
  return { status, data, retry };
};
