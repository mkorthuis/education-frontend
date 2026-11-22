import { useEffect, useMemo, useState } from 'react';
import { locationApi } from '@/services/api/endpoints/locations';
import { School, Town } from '@/store/slices/locationSlice';

const LISTS = {
  charter: locationApi.getCharterSchools,
  private: locationApi.getPrivateSchools,
};

/**
 * The public charter schools or the private schools located in the given towns (by the town in
 * their address), from the state's list of them. None while it loads, or if it can't be loaded: the
 * lists are asides on the district's page, not its content.
 */
export const useSchoolsIn = (kind: keyof typeof LISTS, towns: Town[]): School[] => {
  const [schools, setSchools] = useState<School[]>([]);

  useEffect(() => {
    let current = true;
    LISTS[kind]()
      .then((rows: School[]) => { if (current) setSchools(rows); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [kind]);

  return useMemo(() => {
    const townIds = new Set(towns.map(town => town.id));
    return schools.filter(school => school.town_id != null && townIds.has(school.town_id));
  }, [schools, towns]);
};
