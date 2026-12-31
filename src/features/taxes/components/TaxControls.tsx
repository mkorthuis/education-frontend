import React from 'react';
import { Autocomplete, Box, InputAdornment, TextField, Typography } from '@mui/material';
import { color, radius } from '@/theme/tokens';
import { formatAmount, parseAmount } from '@/features/state/components/share/ShareControls';
import { ShareTown, typicalHome } from '@/features/state/utils/stateShareModel';
import { formatDollars } from '@/features/state/utils/stateMetrics';
import { DatedTown } from '../utils/taxDollars';

interface TaxControlsProps {
  towns: DatedTown<ShareTown>[];
  town: DatedTown<ShareTown> | null;
  onTown: (town: DatedTown<ShareTown> | null) => void;
  /** The home's assessed value as typed, with commas */
  homeValue: string;
  onHomeValue: (value: string) => void;
  /** The tax year of the state's newest assessment ratios */
  taxYear: number;
}

/** The page's two choices: the town, and the home's assessed value, which starts at the town's typical home */
const TaxControls: React.FC<TaxControlsProps> = ({ towns, town, onTown, homeValue, onHomeValue, taxYear }) => {
  const typical = town && typicalHome(town);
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
      renderInput={params => <TextField {...params} label="Town" placeholder="Type a town or city" size="small" />}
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
    {town && (
      <Typography variant="body2" color="text.secondary">
        Your assessed value is on your tax bill.
        {typical !== null && ` A typical home in ${town.name} is assessed at about ${formatDollars(typical)}.`}
        {town.revalued && ` Assessed values in ${town.name} changed in ${town.tax_year}, so use your newest bill.`}
        {!town.revalued && town.equalization_ratio !== null && ` Homes there were assessed at about ${Math.round(town.equalization_ratio)}% of market value in ${taxYear}.`}
      </Typography>
    )}
  </Box>
  );
};

export default TaxControls;
