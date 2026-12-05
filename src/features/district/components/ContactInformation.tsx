import React from 'react';
import { Link } from 'react-router-dom';
import { Box, Typography, Divider, CircularProgress } from '@mui/material';
import { useAppSelector } from '@/store/hooks';
import {
  selectCurrentSau,
  selectCurrentSchools,
  selectCurrentDistrict,
  selectLocationLoading,
  selectLocationError
} from '@/store/slices/locationSlice';
import { formatGradesDisplay } from '@/utils/formatting';
import SauContact from '@/features/entity/components/SauContact';
import SectionTitle from '@/components/ui/SectionTitle';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';

const ContactInformation: React.FC = () => {
  const sau = useAppSelector(selectCurrentSau);
  const schools = useAppSelector(selectCurrentSchools);
  const district = useAppSelector(selectCurrentDistrict);
  const loading = useAppSelector(selectLocationLoading);
  const error = useAppSelector(selectLocationError);

  // Show loading state
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  // Show error state
  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Error loading contact information: {error}</Typography>
      </Box>
    );
  }

  return (
    <>
      <SectionTitle
        pageTitle
        displayName={PAGE_REGISTRY.district?.contactInformation?.displayName || "Contact Information"}
        districtName={district?.name}
      />

      <Box sx={{ mt: 3 }}>
        {sau && (
          <>
            <SauContact sau={sau} />
            <Divider sx={{ my: 2 }} />
          </>
        )}

        <Typography variant="h5" gutterBottom>School Board</Typography>
        <Typography variant="body1" >Information regarding the School Board is not currently available. Please refer to your SAU or District website for details.</Typography>

        <Divider sx={{ my: 2}} />
        <Typography variant="h5" gutterBottom>Schools</Typography>
        <Typography variant="body1" gutterBottom>Click a school below to view contact information.</Typography>
        <Box sx={{ mb: 4 }}>
          {schools.map((school) => {
            const gradesDisplay = formatGradesDisplay(school);
            
            return (
              <Typography key={school.id} variant="body1">
                <Link to={`/school/${school.id}/contact`} translate="no" style={{ textDecoration: 'none', color: 'primary.main' }}>
                  {school.name}
                </Link>
                {gradesDisplay && ` (${gradesDisplay})`}
              </Typography>
            );
          })}
        </Box>
      </Box>
    </>
  );
};

export default ContactInformation; 