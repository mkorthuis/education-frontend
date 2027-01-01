import { Suspense } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { Outlet } from 'react-router-dom';

/**
 * The page at this address, or a spinner in its place while its code downloads (each page's is downloaded when it's first
 * opened). Only the page waits: the header and footer around it are there from the start.
 */
const PageOutlet = () => (
  <Suspense fallback={<Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}><CircularProgress aria-label="Loading" /></Box>}>
    <Outlet />
  </Suspense>
);

export default PageOutlet;
