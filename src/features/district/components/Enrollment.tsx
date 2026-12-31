import React, { useEffect, useMemo } from 'react';
import { Box, Typography, Divider, CircularProgress, useMediaQuery, useTheme } from '@mui/material';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { 
  selectCurrentDistrict, 
  selectCurrentSchools,
  selectCurrentTowns,
  selectLocationLoading
} from '@/store/slices/locationSlice';
import {
  fetchTownEnrollment,
  fetchStateTownEnrollment,
  LoadingState,
  selectTownEnrollment,
  selectTownEnrollmentLoadingStatus,
  selectStateTownEnrollment,
  selectStateTownEnrollmentLoadingStatus
} from '@/store/slices/enrollmentSlice';
import {
  fetchAllMeasurements,
  selectAllMeasurements,
  selectAllMeasurementsLoadingState
} from '@/store/slices/measurementSlice';
import TownEnrollmentDetails from './enrollment/TownEnrollmentDetails';
import TownEnrollmentChart from './enrollment/TownEnrollmentChart';
import SchoolEnrollmentDetails from './enrollment/SchoolEnrollmentDetails';
import SchoolEnrollmentChart from './enrollment/SchoolEnrollmentChart';
import EnrollmentSummary from './enrollment/EnrollmentSummary';
import EnrollmentProjectionChart from '@/components/ui/enrollment/EnrollmentProjectionChart';
import { EnrollmentProjectionSnapshot } from '@/utils/enrollmentProjection';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { aggregateStatus } from '@/store/utils/loadingState';
import SectionTitle from '@/components/ui/SectionTitle';
import { downloadWorkbook } from '@/features/state/utils/excel';
import { entityFileName } from '@/features/entity/excel';
import { districtEnrollmentWorkbook } from '@/features/entity/workbooks/enrollmentWorkbook';
import { studentCountNote } from '../utils/studentCount';

/**
 * Represents the District Enrollment page/feature.
 * Layout is responsive:
 * - On desktop: Details and charts display in two columns
 * - On mobile: Components stack in a single column
 */
const Enrollment: React.FC = () => {
  const dispatch = useAppDispatch();
  
  // Get district and schools data from Redux store
  const district = useAppSelector(selectCurrentDistrict);
  const schools = useAppSelector(selectCurrentSchools);
  const towns = useAppSelector(selectCurrentTowns);
  const districtLoading = useAppSelector(selectLocationLoading);
  
  // Get district ID for API calls
  const districtId = district?.id;
  const countNote = studentCountNote(districtId);
  
  // Get school IDs
  const schoolIds = schools.map(school => school.id);
  
  // Town enrollment data (district level)
  const townEnrollmentLoading = useAppSelector(state => 
    selectTownEnrollmentLoadingStatus(state, { district_id: districtId }));
  const townEnrollmentData = useAppSelector(state => 
    selectTownEnrollment(state, { district_id: districtId }));
  
  // State-level town enrollment data
  const stateTownEnrollmentLoading = useAppSelector(state => 
    selectStateTownEnrollmentLoadingStatus(state, {}));
  const stateTownEnrollmentData = useAppSelector(state => 
    selectStateTownEnrollment(state, {}));

  // Create memoized measurement params
  // Phones get a shorter introduction
  const isMobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  const measurementParams = useMemo(() => ({
    entityId: districtId?.toString() || '',
    entityType: 'district' as const
  }), [districtId]);

  // Measurement data
  const measurementsLoading = useAppSelector(state => 
    selectAllMeasurementsLoadingState(state, measurementParams));
  const measurements = useAppSelector(state => 
    selectAllMeasurements(state, measurementParams));
    
  // State for enrollment summary data
  const [enrollmentData, setEnrollmentData] = React.useState<EnrollmentProjectionSnapshot | null>(null);

  // Helper to determine if we should fetch data
  const shouldFetchData = (loadingState: LoadingState, data: any[]) => {
    return loadingState === LoadingState.IDLE && data.length === 0;
  };

  // Load data if it's not already loaded
  useEffect(() => {
    if (!districtId) return;

    // Only fetch data if we have the district data
    if (district) {
      // Fetch town enrollment data for district if needed
      if (shouldFetchData(townEnrollmentLoading, townEnrollmentData)) {
        dispatch(fetchTownEnrollment({ district_id: districtId }));
      }
      
      // Fetch state-level town enrollment data if needed
      if (shouldFetchData(stateTownEnrollmentLoading, stateTownEnrollmentData)) {
        dispatch(fetchStateTownEnrollment({}));
      }

      // Fetch measurement data if needed
      if (shouldFetchData(measurementsLoading, measurements)) {
        dispatch(fetchAllMeasurements(measurementParams));
      }
    }

  }, [
    districtId, 
    district, 
    dispatch, 
    townEnrollmentLoading,
    townEnrollmentData,
    stateTownEnrollmentLoading,
    stateTownEnrollmentData,
    measurementsLoading,
    measurements,
    measurementParams
  ]);
  
  // Loading until every request has finished (a request not dispatched yet counts as loading);
  // a failed request shows the page's empty states
  const isLoading = districtLoading || (!!district && aggregateStatus([
                    townEnrollmentLoading,
                    stateTownEnrollmentLoading,
                    measurementsLoading
                  ]) === 'loading');

  // Everything on the page as one workbook, once the district's own data has loaded
  const downloadReady = !!district && aggregateStatus([townEnrollmentLoading, measurementsLoading]) === 'ready';
  const downloadExcel = () => {
    if (!district) return;
    return downloadWorkbook(entityFileName('district', district.name, 'enrollment'), districtEnrollmentWorkbook({
      name: district.name,
      displayName: PAGE_REGISTRY.district.enrollment.displayName,
      towns,
      townEnrollment: townEnrollmentData,
      measurements,
      countNote: countNote?.note,
    }));
  };

  // Show loading state
  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>

      <SectionTitle
        pageTitle
        displayName={PAGE_REGISTRY.district.enrollment.displayName}
        districtName={district?.name}
        onDownload={downloadExcel}
        downloadReady={downloadReady}
      />

      <Typography variant="body2" sx={{ mt: 2, mb: 2 }}>
        {isMobile
          ? <>The <i>first graphs</i> show public school students <i>living in the district&apos;s towns</i>. The <i>second</i> show students <i>enrolled in its schools</i>.</>
          : <>The <i>first graphs</i> show public school students who <i>live in the district&apos;s towns</i>. The <i>second graphs</i> show students <i>enrolled in the district&apos;s schools</i>.</>}
      </Typography>

      <Typography variant="body2" sx={{ mb: 2 }}>
        {isMobile
          ? 'These often differ, as many districts send students to, or receive them from, other districts.'
          : 'These numbers often differ. Many districts send students to, or receive them from, other districts, especially in rural areas and higher grades.'}
      </Typography>

      {/* Both counts are of public schools in New Hampshire: the town report's total is the state's count of
          public school students (within 0.1% in most years), though its footnote says it includes students
          at out-of-state schools */}
      <Typography variant="body2" sx={{ mb: 2 }}>
        {isMobile
          ? 'Not included: home-schooled students, and students at private or out-of-state schools.'
          : "Home-schooled students are not included in any of these numbers. Neither are students at private or out-of-state schools, even when the district pays their tuition. NH DOE's enrollment reports leave them out."}
      </Typography>


      {countNote && (
        <Typography variant="body2" sx={{ mb: 2 }}>
          <b>NOTE:</b> {countNote.note}
        </Typography>
      )}

      <Divider sx={{ my: 3 }} />

      {/* Two columns on desktop, one column on mobile using flexbox */}
      <Box 
        sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', md: 'row' }, 
          gap: 2 
        }}
      >
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          <TownEnrollmentChart enrollmentData={townEnrollmentData} towns={towns} />
        </Box>
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          <TownEnrollmentDetails 
            districtId={district?.id} 
            enrollmentData={townEnrollmentData} 
            stateEnrollmentData={stateTownEnrollmentData}
            towns={towns}
          />
        </Box>
      </Box>
      <Divider sx={{ my: 3 }} />

      <Typography variant="h6" >
        {towns.length === 1 
          ? `Enrollment Projection For ${towns[0].name}`
          : 'Enrollment Projection For All Towns '
        }
      </Typography>
      <Box 
        sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', md: 'row' }, 
          gap: 2,
          mt:2 
        }}
      >
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          <EnrollmentSummary onDataChange={setEnrollmentData} />
        </Box>
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          {enrollmentData && (
            <EnrollmentProjectionChart
              currentEnrollment={enrollmentData.currentClassSizes}
              projectedEnrollment={enrollmentData.projectedClassSizes}
              endYear={enrollmentData.endYear}
              futureYear={enrollmentData.futureYear}
            />
          )}
        </Box>
      </Box>

      <Divider sx={{ my: 3, borderWidth: 2 }} />

<Typography variant="h6" gutterBottom sx={{ mb: 2 }}>
  District Schools Enrollment
</Typography>
      
      {/* Two columns on desktop, one column on mobile using flexbox */}
      <Box 
        sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', md: 'row' }, 
          gap: 2 
        }}
      >
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          <SchoolEnrollmentChart 
            measurements={measurements}
          />
        </Box>
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          <SchoolEnrollmentDetails 
            measurements={measurements}
          />
        </Box>
      </Box>

    </Box>
  );
};

export default Enrollment; 