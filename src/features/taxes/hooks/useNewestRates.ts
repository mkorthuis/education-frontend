import { useEffect, useState } from 'react';
import { financeApi } from '@/services/api/endpoints/finances';
import { ShareTown } from '@/features/state/utils/stateShareModel';
import { DatedTown, TownTaxYear, withNewestRates } from '../utils/taxDollars';

/** The State Share model's towns with the newest tax rates set, a year after the model's for most; null until loaded */
export const useNewestRates = (towns: ShareTown[] | null, taxYear: number | null): DatedTown<ShareTown>[] | null => {
  const [dated, setDated] = useState<DatedTown<ShareTown>[] | null>(null);
  useEffect(() => {
    if (!towns || taxYear === null) return undefined;
    let current = true;
    Promise.all([taxYear, taxYear + 1].map(year => financeApi.getTownPropertyTax({ year: String(year) }) as Promise<TownTaxYear[]>))
      // The page works with the model's own rates
      .catch(() => [])
      .then(years => { if (current) setDated(withNewestRates(towns, taxYear, years.flat())); });
    return () => { current = false; };
  }, [towns, taxYear]);
  return dated;
};
