import React from 'react';
import { Link as MuiLink, Typography } from '@mui/material';
import type { Sau } from '@/store/slices/locationSlice';
import { sortStaffByTypeAndName } from '@/utils/formatting';
import { sauAddress, sauPhone } from '@/features/entity/contactDetails';

/**
 * An SAU's office and key staff, for the district's and the school's contact pages. Spaced as the
 * school's own details are: a gap after each group, and after each staff member.
 */
const SauContact: React.FC<{ sau: Sau }> = ({ sau }) => {
  const staff = sortStaffByTypeAndName(sau.staff ?? []);
  return (
    <>
      <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
        {sau.name ? `${sau.name}` : ''} (SAU #{sau.id})
      </Typography>
      <Typography variant="body1">{sauAddress(sau)}</Typography>
      <Typography variant="body1" gutterBottom={!sau.webpage}>{sauPhone(sau.phone)}</Typography>
      {sau.webpage && (
        <Typography variant="body1" gutterBottom>
          <MuiLink href={sau.webpage} target="_blank" rel="noopener noreferrer">{sau.webpage}</MuiLink>
        </Typography>
      )}

      <Typography variant="body1" sx={{ fontWeight: 'bold' }}>Key Staff</Typography>
      {staff.length > 0 ? (
        staff.map(staffMember => (
          <React.Fragment key={staffMember.id}>
            <Typography variant="body1">{`${staffMember.first_name} ${staffMember.last_name} - ${staffMember.title}`}</Typography>
            <Typography variant="body1" gutterBottom>
              <MuiLink href={`mailto:${staffMember.email}`}>{staffMember.email}</MuiLink>
            </Typography>
          </React.Fragment>
        ))
      ) : (
        <Typography variant="body2">SAU staff information not available.</Typography>
      )}
    </>
  );
};

export default SauContact;
