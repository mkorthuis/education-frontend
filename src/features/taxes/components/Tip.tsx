import React from 'react';
import { Box, Tooltip, Typography } from '@mui/material';
import { color } from '@/theme/tokens';

/**
 * Words with a dotted underline that explain themselves on hover, focus or a tap; plain words without an explanation. A list
 * stays up longer after a tap than a sentence or two does.
 */
const Tip: React.FC<{ tip?: React.ReactNode; children: React.ReactNode }> = ({ tip, children }) => (tip ? (
  <Tooltip title={<Typography variant="body2" component="div" sx={{ p: 0.5 }}>{tip}</Typography>} arrow enterTouchDelay={0} leaveTouchDelay={typeof tip === 'string' ? 6000 : 15000} slotProps={{ tooltip: { sx: { maxWidth: 340 } } }}>
    <Box component="span" tabIndex={0} sx={{ borderBottom: `1px dotted ${color.textMuted}`, cursor: 'help' }}>{children}</Box>
  </Tooltip>
) : <>{children}</>);

export default Tip;
