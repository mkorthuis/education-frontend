import { useCallback, useEffect, useState } from 'react';
import { financeApi } from '@/services/api/endpoints/finances';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { ShareModelData } from '../utils/stateShareModel';

/** What the state share page's model starts from, loaded once; retry asks again after a failure. */
export const useStateShareModel = (): { status: PageLoadStatus; data: ShareModelData | null; retry: () => void } => {
  const [data, setData] = useState<ShareModelData | null>(null);
  const [status, setStatus] = useState<PageLoadStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setStatus('loading');
    (financeApi.getStateShareModel(attempt > 0) as Promise<ShareModelData>)
      .then(model => {
        if (!current) return;
        // The DOE's valuations report taxes Penacook, the part of Concord in the Merrimack Valley district, on its own
        setData({ ...model, towns: model.towns.map(town => (town.name === 'Penacook' ? { ...town, part_of: 'Concord' } : town)) });
        setStatus('ready');
      })
      .catch(() => {
        if (current) setStatus('failed');
      });
    return () => { current = false; };
  }, [attempt]);

  const retry = useCallback(() => setAttempt(count => count + 1), []);
  return { status, data, retry };
};
