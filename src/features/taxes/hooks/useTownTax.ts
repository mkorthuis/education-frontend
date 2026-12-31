import { useCallback, useEffect, useState } from 'react';
import { financeApi } from '@/services/api/endpoints/finances';
import { EntryType } from '@/store/slices/financeSlice';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { generalFundShares, ReportSpending, TaxDistrict, taxDistricts, TownTaxYear } from '../utils/taxDollars';

export interface DistrictSpending extends TaxDistrict {
  /** Each kind of spending's share of its general fund; null when the site has no report for it */
  spending: Record<string, number> | null;
  /** The report's fiscal year (2026: 2025-26); null without one */
  year: number | null;
}

export interface TownTax {
  town: TownTaxYear;
  districts: DistrictSpending[];
  /** Each kind of spending's share of all the state's school districts' general funds; null if it can't be had */
  stateSpending: Record<string, number> | null;
}

/** A district's report for the school year the taxes paid for, or the year before when it isn't in yet */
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

/** A town's tax rates for a year, and how the districts its school taxes go to spend them */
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
      const [towns, types] = await Promise.all([
        financeApi.getTownPropertyTax({ town_id: townId, year: String(taxYear) }) as Promise<TownTaxYear[]>,
        financeApi.getEntryTypes() as Promise<{ expenditure_entry_types: EntryType[] }>,
      ]);
      const town = towns[0];
      if (!town?.dra) throw new Error(`No tax rates for town ${townId} in ${taxYear}`);
      const stateSpending = stateShares(taxYear + 1, types.expenditure_entry_types);
      const districts = await Promise.all(taxDistricts(town).map(async (district): Promise<DistrictSpending> => {
        const report = await latestReport(district.district_id, taxYear + 1);
        return { ...district, spending: report && generalFundShares(report, types.expenditure_entry_types), year: report?.doe_form.year ?? null };
      }));
      return { town, districts, stateSpending: await stateSpending };
    })()
      .then(result => { if (current) { setData(result); setStatus('ready'); } })
      .catch(() => { if (current) { setData(null); setStatus('failed'); } });
    return () => { current = false; };
  }, [townId, taxYear, attempt]);

  const retry = useCallback(() => setAttempt(count => count + 1), []);
  return { status, data, retry };
};
