import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Link } from '@mui/material';
import { districtTitle } from '@/features/district/utils/labels';
import { keepNames, PlaceName } from '@/components/ui/Untranslated';
import type { District, School } from '@/store/slices/locationSlice';
import { isOnlineSchool } from '../utils/hostDistricts';

/**
 * Where a charter or private school is, with links to the school districts serving its town (see
 * hostDistricts): the town is the link when its one district is named for it ("Located in Conway"),
 * and otherwise the districts are named ("Located in Peterborough (Contoocook Valley School
 * District)"). Phones show one district as the back link above the title instead. An online school
 * says so.
 */
export const hostedLocation = (school: School, town: string | undefined, hosts: NonNullable<District>[], phone: boolean): React.ReactNode => {
  if (isOnlineSchool(school)) return town ? <>Online school, based in <PlaceName>{town}</PlaceName></> : 'Online school';
  if (!town) return undefined;
  if (hosts.length === 0 || (phone && hosts.length === 1)) return <>Located in <PlaceName>{town}</PlaceName></>;
  if (hosts.length === 1 && hosts[0].name === town) {
    return <>Located in <Link component={RouterLink} to={`/district/${hosts[0].id}`} aria-label={districtTitle(town)}><PlaceName>{town}</PlaceName></Link></>;
  }
  return (
    <>
      Located in <PlaceName>{town}</PlaceName> (
      {hosts.map((host, index) => (
        <React.Fragment key={host.id}>
          {index > 0 && ' and '}
          <Link component={RouterLink} to={`/district/${host.id}`}>{keepNames(districtTitle(host.name), [host.name])}</Link>
        </React.Fragment>
      ))}
      )
    </>
  );
};
