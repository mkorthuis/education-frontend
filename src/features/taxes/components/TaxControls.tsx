import React, { useEffect, useRef } from 'react';
import { Autocomplete, Box, InputAdornment, TextField } from '@mui/material';
import { color, radius } from '@/theme/tokens';
import { formatAmount, parseAmount } from '@/features/state/components/share/ShareControls';
import { ShareTown } from '@/features/state/utils/stateShareModel';
import { DatedTown } from '../utils/taxDollars';

interface TaxControlsProps {
  towns: DatedTown<ShareTown>[];
  town: DatedTown<ShareTown> | null;
  onTown: (town: DatedTown<ShareTown> | null) => void;
  /** The home's assessed value as typed, with commas */
  homeValue: string;
  onHomeValue: (value: string) => void;
  /** How many times something that needs a town was pressed without one */
  townWanted: number;
}

/** The page's two choices: the town, and the home's assessed value, which starts at the town's typical home */
const TaxControls: React.FC<TaxControlsProps> = ({ towns, town, onTown, homeValue, onHomeValue, townWanted }) => {
  const townField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (townWanted > 0) townField.current?.focus(); }, [townWanted]);
  return (
    <Box
      component="section"
      aria-label="Your home"
      sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: radius.card, border: `1px solid ${color.border}`, backgroundColor: color.surface, display: 'grid', rowGap: 2 }}
    >
      <Autocomplete
        options={towns}
        value={town}
        onChange={(_, next) => onTown(next)}
        getOptionLabel={option => option.name}
        isOptionEqualToValue={(option, value) => option.town_id === value.town_id}
        renderOption={(props, option) => <li {...props} key={option.town_id}>{option.name}</li>}
        renderInput={params => <TextField {...params} label="Town" placeholder="Type a town or city" size="small" inputRef={townField} error={townWanted > 0} helperText={townWanted > 0 ? "Pick a town first to open its school district's pages." : undefined} />}
      />
      <TextField
        label="Home Value (Assessed)"
        value={homeValue}
        onChange={event => onHomeValue(formatAmount(parseAmount(event.target.value)))}
        disabled={!town}
        size="small"
        fullWidth
        inputProps={{ inputMode: 'numeric' }}
        InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
      />
    </Box>
  );
};

export default TaxControls;
