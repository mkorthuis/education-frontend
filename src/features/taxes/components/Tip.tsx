import React from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import { color } from '@/theme/tokens';

/** Words with a dotted underline that explain themselves on hover, focus or a tap; plain words without an explanation */
const Tip: React.FC<{ tip?: string | null; children: React.ReactNode }> = ({ tip, children }) => (tip ? (
  <Tooltip title={<Typography variant="body2" sx={{ p: 0.5 }}>{tip}</Typography>} arrow enterTouchDelay={0} leaveTouchDelay={6000} slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}>
    <Box component="span" tabIndex={0} sx={{ borderBottom: `1px dotted ${color.textMuted}`, cursor: 'help' }}>{children}</Box>
  </Tooltip>
) : <>{children}</>);

export default Tip;
