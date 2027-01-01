import React from 'react';
import { Typography } from '@mui/material';
import { APP_BAR, SECTION_TABS } from '@/components/layout/public/headerHeight';
import { color, type } from '@/theme/tokens';

// What the titles stop under: the site's fixed header, with the section tabs below it where there's room for them
export const HEADER = { xs: APP_BAR, md: APP_BAR + SECTION_TABS };
// A title's height on a wide screen: a 42px line with 8px above and below, and its rule
export const TITLE = 59;

/** A title in the page title's type and rule that stays under the site's header while its part of the page is on the screen */
const PinnedTitle: React.FC<{ id?: string; component: 'h1' | 'h2'; wide: boolean; children: React.ReactNode }> = ({ id, component, wide, children }) => (
  <Typography
    id={id}
    component={component}
    sx={{
      ...type.pageTitle, lineHeight: wide ? 1.5 : 1.25, mb: 2, pt: 1, pb: 1, borderBottom: `1px solid ${color.rule}`,
      position: 'sticky', top: HEADER, zIndex: 1, backgroundColor: color.surface,
      // Covers what scrolls under it past the column's edges: a highlighted line runs 8px beyond them
      boxShadow: `-8px 0 0 ${color.surface}, 8px 0 0 ${color.surface}`,
    }}
  >
    {children}
  </Typography>
);

export default PinnedTitle;
