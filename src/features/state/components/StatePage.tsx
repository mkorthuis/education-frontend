import React from 'react';
import { Box, CircularProgress, GlobalStyles, Typography } from '@mui/material';
import SectionTitle from '@/components/ui/SectionTitle';
import LoadErrorAlert from '@/components/ui/LoadErrorAlert';
import { PageLoadStatus } from '@/store/utils/loadingState';
import { keepYearsTogether, READING_WIDTH } from './chartText';

export const STATE_NAME = 'New Hampshire';

interface StatePageProps {
  /** The page's title; a node for a page with a shorter title on phones */
  displayName: React.ReactNode;
  /** The page shows its title itself, among its children */
  ownTitle?: boolean;
  /** Shown after the title ("for New Hampshire"); the overview's title already says it */
  entityName?: string;
  status: PageLoadStatus;
  onRetry: () => void;
  errorMessage: string;
  /** One or two plain-language sentences on what the page shows */
  intro?: React.ReactNode;
  /** Sentences built from the key figures, shown as the intro's second paragraph */
  takeaway?: string[];
  /** Headline numbers, shown once the data has loaded */
  keyFigures?: React.ReactNode;
  /** On wide screens, show the key figures to the right of the intro instead of under it */
  keyFiguresBesideIntro?: boolean;
  /** Saves everything on the page as one Excel file, from a button beside the title (tablets and up) */
  onDownload?: () => Promise<void> | void;
  /** The download button's words; "Download Excel" when left out */
  downloadLabel?: string;
  children: React.ReactNode;
}

/** Title, intro, key figures and loading/error handling shared by every State page. */
const StatePage: React.FC<StatePageProps> = ({
  displayName,
  ownTitle = false,
  entityName = STATE_NAME,
  status,
  onRetry,
  errorMessage,
  intro,
  takeaway = [],
  keyFigures,
  keyFiguresBesideIntro = false,
  onDownload,
  downloadLabel,
  children,
}) => {
  const loaded = status !== 'failed' && status !== 'loading';
  const besideIntro = keyFiguresBesideIntro && Boolean(intro) && loaded;
  return (
    <>
      {/* Keeps keyboard focus and in-page jumps clear of the fixed header and section tabs */}
      <GlobalStyles styles={{ html: { scrollPaddingTop: 128 } }} />
      {!ownTitle && (
        <SectionTitle
          displayName={displayName}
          entityName={entityName}
          pageTitle
          showEntityOnPhone={false}
          onDownload={onDownload}
          downloadReady={status === 'ready'}
          downloadLabel={downloadLabel}
        />
      )}
      <Box
        sx={besideIntro
          ? {
              display: { lg: 'grid' },
              gridTemplateColumns: { lg: 'minmax(0, 5fr) minmax(0, 7fr)' },
              columnGap: 4,
              alignItems: 'start',
              mb: { lg: 4 },
              // Side by side, the row as a whole keeps the space below, not the text and tiles each
              '& > *': { mb: { lg: 0 } },
            }
          : undefined}
      >
        {intro && (
          <Typography variant="body1" sx={{ mb: 3, maxWidth: READING_WIDTH }}>
            {intro}
            {/* A second paragraph within the intro, so the tiles sit beside both on wide screens */}
            {takeaway.length > 0 && (
              <Box component="span" sx={{ display: 'block', mt: 2 }}>{keepYearsTogether(takeaway.join(' '))}</Box>
            )}
          </Typography>
        )}
        {besideIntro && keyFigures}
      </Box>

      {status === 'failed' ? (
        <LoadErrorAlert message={errorMessage} onRetry={onRetry} />
      ) : status === 'loading' ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
          <CircularProgress aria-label="Loading" />
        </Box>
      ) : (
        <>
          {!besideIntro && keyFigures}
          {children}
        </>
      )}
    </>
  );
};

export default StatePage;
