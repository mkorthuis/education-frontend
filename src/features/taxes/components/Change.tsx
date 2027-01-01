import React from 'react';
import { Box } from '@mui/material';
import { visuallyHidden } from '@/components/ds';

/** "↑ 34%", read aloud as "up 34%"; a dash where there's nothing fair to compare. `by` is a share (0.34) or, with `points`, percentage points. */
const Change: React.FC<{ by: number | null; points?: boolean }> = ({ by, points = false }) => {
  if (by === null || !Number.isFinite(by)) return <><span aria-hidden>–</span><Box component="span" sx={visuallyHidden}>No comparison</Box></>;
  const size = Math.round(Math.abs(points ? by : 100 * by));
  const unit = points ? (size === 1 ? ' pt' : ' pts') : '%';
  if (size === 0) return <>0{unit}</>;
  return <><span aria-hidden>{by > 0 ? '↑' : '↓'} </span><Box component="span" sx={visuallyHidden}>{by > 0 ? 'up ' : 'down '}</Box>{size}{unit}</>;
};

export default Change;
