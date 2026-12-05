import React from 'react';
import { Box, Typography, Divider, CircularProgress } from '@mui/material';
import { useAppSelector } from '@/store/hooks';
import { principalName } from '../utils/labels';
import { schoolAddressLines } from '@/features/entity/contactDetails';
import SauContact from '@/features/entity/components/SauContact';
import { 
  isCharterSchool,
  selectCurrentSchool, 
  selectSchoolLoading, 
  selectLocationError,
  selectCurrentSau
} from '@/store/slices/locationSlice';
import SectionTitle from '@/components/ui/SectionTitle';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';

const ContactInformation: React.FC = () => {
  const sau = useAppSelector(selectCurrentSau);
  const school = useAppSelector(selectCurrentSchool);
  const schoolLoading = useAppSelector(selectSchoolLoading);
  const error = useAppSelector(selectLocationError);

  const getSchoolAddress = () => {
    const lines = school ? schoolAddressLines(school) : [];
    if (lines.length === 0) return 'School address information not available';
    return lines.map((line, i) => <span key={i}>{line}{i < lines.length - 1 && <br />}</span>);
  };

  if (schoolLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Error loading contact information: {error}</Typography>
      </Box>
    );
  }

  if (!school) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>No school contact information found.</Typography>
      </Box>
    );
  }

  return (
    <>
      <SectionTitle
        pageTitle
        displayName={PAGE_REGISTRY.school.contact.displayName}
        schoolName={school?.name}
      />
      
      <Box sx={{ mt: 3 }}>
        <Typography variant="body1" sx={{fontWeight: 'bold'}}>Contact Information</Typography>
        <Typography variant="body1" >{getSchoolAddress()}</Typography>
        <Typography variant="body1" gutterBottom>{school.phone}</Typography>
        <Typography variant="body1" sx={{fontWeight: 'bold'}} >Principal</Typography>
        <Typography variant="body1" >{principalName(school)}</Typography>
        <Typography variant="body1" gutterBottom><a href={`mailto:${school.email}`}>{school.email}</a></Typography>
        <Typography variant="body1" sx={{fontWeight: 'bold'}}>School Website</Typography>
        <Typography variant='body1'>{school.webpage ? (
              <a href={school.webpage} target="_blank" rel="noopener noreferrer">
                {school.webpage}
              </a>
            ) : (
              'Coming Soon'
            )}
        </Typography>
        {/* A charter school has no SAU: the state lists only its name, which the school's own details above cover */}
        {sau && !isCharterSchool(school) && (
        <>
          <Divider sx={{ my: 2 }} />
          <Typography variant="h5" gutterBottom>
            Administration
          </Typography>
          <SauContact sau={sau} />
        </>
      )}
      </Box>
    </>
  );
};

export default ContactInformation; 