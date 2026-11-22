import { useMediaQuery, useTheme } from '@mui/material';
import { useSelector } from 'react-redux';
import { useLocation } from 'react-router-dom';
import { isGeneralPath, isHomePath } from '@/routes/pageRegistry';
import { selectSchool } from '@/store/store';

/**
 * Whether the page has the section tabs under the app bar (SecondaryNav), and so the room for them:
 * from tablets' landscape width up, on a district's, a school's or the state's pages. A school with
 * no pages of its own, a private school, has none once it has loaded.
 */
export const useHasSectionTabs = (): boolean => {
  const theme = useTheme();
  const isMediumOrLarger = useMediaQuery(theme.breakpoints.up('md'));
  const { pathname } = useLocation();
  const school = useSelector(selectSchool);
  if (!isMediumOrLarger || isHomePath(pathname) || isGeneralPath(pathname)) return false;
  const [, kind, id] = pathname.split('/');
  const onePageSchool = kind === 'school' && school.id !== null && String(school.id) === id && school.availablePages.length === 0;
  return !onePageSchool;
};
