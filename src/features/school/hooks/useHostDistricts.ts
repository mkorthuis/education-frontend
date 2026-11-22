import { useEffect, useMemo, useState } from 'react';
import { locationApi } from '@/services/api/endpoints/locations';
import { District, School } from '@/store/slices/locationSlice';
import { hostDistricts, isOnlineSchool, isOutsideDistricts } from '../utils/hostDistricts';

/**
 * The school districts serving a charter or private school's town (see hostDistricts), from the
 * list of districts, loaded only for such a school. None while it loads, or if it can't be loaded:
 * the page then says where the school is without the links.
 */
export const useHostDistricts = (school: School | null): District[] => {
  const needed = isOutsideDistricts(school) && !isOnlineSchool(school);
  const [districts, setDistricts] = useState<District[]>([]);

  useEffect(() => {
    if (!needed) return undefined;
    let current = true;
    locationApi.getDistricts()
      .then((rows: District[]) => { if (current) setDistricts(rows); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [needed]);

  return useMemo(() => (school ? hostDistricts(school, districts) : []), [school, districts]);
};
