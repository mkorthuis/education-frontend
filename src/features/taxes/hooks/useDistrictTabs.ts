import { useEffect } from 'react';
import { locationApi } from '@/services/api/endpoints/locations';
import { useAppDispatch } from '@/store/hooks';
import { District, School } from '@/store/slices/locationSlice';
import { districtPages, setDistrict, townPicked } from '@/store/slices/pageSlice';

/**
 * Gives the tabs under the site's header (SecondaryNav) the pages of a town's district. None until the district is known and
 * its schools are in, which decide what pages it has: a tab never leads to the district of the town before.
 */
export const useDistrictTabs = (townId: number | null, districtId: number | null): void => {
  const dispatch = useAppDispatch();
  // A town picked or cleared answers any tab pressed without one
  useEffect(() => {
    dispatch(townPicked());
    return () => { dispatch(townPicked()); };
  }, [dispatch, townId]);
  useEffect(() => {
    dispatch(setDistrict({ id: null, name: '', availablePages: [] }));
    if (districtId === null) return undefined;
    let current = true;
    Promise.all([locationApi.getDistrictById(districtId) as Promise<District>, locationApi.getSchoolsByDistrictId(districtId) as Promise<School[]>])
      .then(([district, schools]) => {
        if (current) dispatch(setDistrict({ id: district.id, name: district.name, availablePages: districtPages(district, schools) }));
      })
      // The tabs stay as they were before a town was picked; the page itself doesn't need them
      .catch(() => {});
    return () => { current = false; };
  }, [dispatch, districtId]);
};
