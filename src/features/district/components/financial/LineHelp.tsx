import React from 'react';
import { Box, Tooltip } from '@mui/material';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';

/**
 * A ? beside a line's name that explains it, as the Staff pages explain staff types: on hover or keyboard
 * focus, and on phones with a tap
 */
const LineHelp: React.FC<{ text: string }> = ({ text }) => (
  <Tooltip title={text} arrow placement="right" enterTouchDelay={0} leaveTouchDelay={6000}>
    <Box component="span" role="img" tabIndex={0} sx={{ display: 'inline-flex', verticalAlign: 'middle', ml: 0.5, cursor: 'help', borderRadius: '50%' }}>
      <HelpOutlineIcon fontSize="small" sx={{ width: 16, height: 16, color: 'text.secondary' }} />
    </Box>
  </Tooltip>
);

export default LineHelp;
