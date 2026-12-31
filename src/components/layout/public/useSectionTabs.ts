import { useMediaQuery, useTheme } from '@mui/material';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import { hasTownTabs, isGeneralPath, isHomePath } from '@/routes/pageRegistry';
import { selectDistrict, selectSchool } from '@/store/store';

/**
 * Whether the page has the section tabs under the app bar (SecondaryNav), and so the room for them:
 * from tablets' landscape width up, on a district's, a school's or the state's pages, and on the property
 * tax page, for its town's district. A school with
 * no pages of its own, a private school, has none once it has loaded.
 */
export const useHasSectionTabs = (): boolean => {
  const theme = useTheme();
  const isMediumOrLarger = useMediaQuery(theme.breakpoints.up('md'));
  const { pathname } = useLocation();
  const school = useSelector(selectSchool);
  if (!isMediumOrLarger) return false;
  if (hasTownTabs(pathname)) return true;
  if (isHomePath(pathname) || isGeneralPath(pathname)) return false;
  const [, kind, id] = pathname.split('/');
  const onePageSchool = kind === 'school' && school.id !== null && String(school.id) === id && school.availablePages.length === 0;
  return !onePageSchool;
};

/**
 * The property tax page's links to the pages of its town's district, in the tabs and the menu. Before a town is picked, and
 * while its district loads, they're `waiting`: the menu leaves them out, and the tabs are there but lead nowhere yet.
 * `needsTown` is the first of those, when pressing a tab asks for a town.
 */
export const useTownLinks = (): { here: boolean; waiting: boolean; needsTown: boolean } => {
  const { pathname, search } = useLocation();
  const district = useSelector(selectDistrict);
  const here = hasTownTabs(pathname);
  const picked = here && new URLSearchParams(search).has('town');
  return { here, waiting: here && !(picked && district.id), needsTown: here && !picked };
};
