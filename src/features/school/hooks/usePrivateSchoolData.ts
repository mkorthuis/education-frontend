import { useCallback, useEffect, useState } from 'react';
import { privateSchoolApi, PrivateSchoolData } from '@/services/api/endpoints/privateSchools';

export interface PrivateSchoolDataState {
  /** Null while loading or after a failure */
  data: PrivateSchoolData | null;
  status: 'loading' | 'loaded' | 'failed';
  retry: () => void;
}

/** A private school's figures from each of its sources, loaded together: the page shows them all or none */
export const usePrivateSchoolData = (schoolId: number): PrivateSchoolDataState => {
  const [data, setData] = useState<PrivateSchoolData | null>(null);
  const [status, setStatus] = useState<PrivateSchoolDataState['status']>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const options = { school_id: schoolId };
    const refresh = attempt > 0;
    setStatus('loading');
    setData(null);
    Promise.all([
      privateSchoolApi.getReports(options, refresh),
      privateSchoolApi.getEnrollment(options, refresh),
      privateSchoolApi.getSurvey(options, refresh),
      privateSchoolApi.getForm990(options, refresh),
      privateSchoolApi.getTuition(options, refresh),
      privateSchoolApi.getEfa(options, refresh),
    ])
      .then(([reports, enrollment, survey, form990, tuition, efa]) => {
        if (!current) return;
        setData({ reports, enrollment, survey, form990: form990[0] ?? null, tuition, efa: efa[0] ?? null });
        setStatus('loaded');
      })
      .catch(() => { if (current) setStatus('failed'); });
    return () => { current = false; };
  }, [schoolId, attempt]);

  return { data, status, retry: useCallback(() => setAttempt(n => n + 1), []) };
};
