import { useEffect, useState } from 'react';
import { locationApi } from '@/services/api/endpoints/locations';

/** A school a district's students attend: the grades of the arrangement it teaches (0 is kindergarten) */
export interface ReceivingSchool {
  id: number;
  name: string;
  grade_low: number;
  grade_high: number;
}

/**
 * Where a district sends its students for grades it doesn't run: another New Hampshire district, with its schools
 * that teach those grades, or a school outside the state. In effect or already signed (`upcoming` if it hasn't
 * started); one with no end date is taken to be in effect.
 */
export interface ReceivingArrangement {
  grade_low: number;
  grade_high: number;
  arrangement: string;
  starts: string | null;
  ends: string | null;
  upcoming: boolean;
  source_url: string;
  receiving_district_id: number | null;
  receiving_district_name: string | null;
  outside_school_name: string | null;
  outside_school_state: string | null;
  outside_school_url: string | null;
  schools: ReceivingSchool[];
}

/** The district's arrangements: none while they load, or if they can't be, as they're an aside on its page */
export const useReceivingSchools = (districtId: number): ReceivingArrangement[] => {
  const [arrangements, setArrangements] = useState<ReceivingArrangement[]>([]);

  useEffect(() => {
    let current = true;
    setArrangements([]);
    locationApi.getDistrictReceiving(districtId)
      .then((rows: ReceivingArrangement[]) => { if (current) setArrangements(rows); })
      .catch(() => undefined);
    return () => { current = false; };
  }, [districtId]);

  return arrangements;
};
