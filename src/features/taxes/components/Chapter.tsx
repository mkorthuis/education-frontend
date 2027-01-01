import React from 'react';
import { Box } from '@mui/material';
import { color } from '@/theme/tokens';
import PinnedTitle, { TITLE } from './PinnedTitle';

/**
 * One of the page's big parts. A thick bar closes the part before it, then it starts the way a page of the site does. Its title
 * takes the place of the last one under the site's header. Links and tips reached by keyboard are kept clear of it.
 */
const Chapter: React.FC<{ id: string; title: string; wide: boolean; children: React.ReactNode }> = ({ id, title, wide, children }) => (
  <Box component="section" aria-labelledby={id} sx={{ pt: wide ? 5 : 3.5, borderTop: `4px solid ${color.border}`, '& a, & [tabindex]': { scrollMarginTop: `${TITLE + 5}px` } }}>
    <PinnedTitle id={id} component="h2" wide={wide}>{title}</PinnedTitle>
    {children}
  </Box>
);

export default Chapter;
