import React, { useEffect, useState } from 'react';
import {
  Autocomplete, Box, Chip, ClickAwayListener, FormControlLabel, InputAdornment, Link, Radio, RadioGroup, Slider, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { color, radius } from '@/theme/tokens';
import { ShareTown } from '../../utils/stateShareModel';
import { Scenario, SCENARIOS, SharePreset } from '../../utils/stateShareDefaults';

export type Housing = 'own' | 'rent';

/** The visitor's household: whether they own or rent, the home's assessed value or the monthly rent, and the
household's income, as typed (with commas) */
export interface HousingChoice {
  housing: Housing;
  homeValue: string;
  rent: string;
  income: string;
}

interface ShareControlsProps {
  share: number;
  onShare: (share: number) => void;
  min: number;
  max: number;
  presets: SharePreset[];
  scenario: Scenario;
  onScenario: (scenario: Scenario) => void;
  /** The statewide property tax's share of the state's school money today, in percent */
  sweptPct: number;
  /** What SWEPT and the general fund are, for the explanations behind their names in step 2 */
  terms: { swept: string; generalFund: string };
  towns: ShareTown[];
  town: ShareTown | null;
  onTown: (town: ShareTown | null) => void;
  home: HousingChoice;
  onHome: (home: HousingChoice) => void;
}

const townLabel = (town: ShareTown) => town.name;
const districtsOf = (town: ShareTown) => town.districts.filter(name => name !== town.name).join(', ');
/** A typed dollar amount as a number: "158,000" is 158000; null when there's none */
export const parseAmount = (text: string): number | null => Number(text.replace(/[^0-9]/g, '')) || null;
/** A dollar amount with commas, as the fields show it; blank for none */
export const formatAmount = (amount: number | null | undefined): string => (amount ? Math.round(amount).toLocaleString('en-US') : '');
const withCommas = (text: string) => formatAmount(parseAmount(text));

/** A term that reads as a link and, when clicked, explains itself in a tooltip; a click anywhere else closes it */
const Term: React.FC<{ term: string; explanation: string }> = ({ term, explanation }) => {
  const [open, setOpen] = useState(false);
  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Tooltip
        open={open}
        onClose={() => setOpen(false)}
        title={<Typography variant="body2" sx={{ p: 0.5 }}>{explanation}</Typography>}
        arrow
        disableFocusListener
        disableHoverListener
        disableTouchListener
        slotProps={{ tooltip: { sx: { maxWidth: 360 } } }}
      >
        <Link component="button" type="button" onClick={() => setOpen(current => !current)} aria-expanded={open} sx={{ verticalAlign: 'baseline', fontSize: 'inherit' }}>
          {term}
        </Link>
      </Tooltip>
    </ClickAwayListener>
  );
};

/** A dollar amount, shown with commas as it's typed */
export const AmountField: React.FC<{ label: string; value: string; onChange: (value: string) => void; disabled?: boolean }> = ({ label, value, onChange, disabled }) => (
  <TextField
    label={label}
    value={value}
    onChange={event => onChange(withCommas(event.target.value))}
    disabled={disabled}
    size="small"
    fullWidth
    inputProps={{ inputMode: 'numeric' }}
    InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
  />
);

const Step: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({ id, title, children }) => (
  <Box>
    <Typography id={id} component="h3" sx={{ fontWeight: 600, fontSize: '1.0625rem', mb: 1 }}>
      {title}
    </Typography>
    {children}
  </Box>
);

/** The choices the page's results follow: the state's share, how it's raised, and the visitor's town and household. */
const ShareControls: React.FC<ShareControlsProps> = ({
  share, onShare, min, max, presets, scenario, onScenario, sweptPct, terms, towns, town, onTown, home, onHome,
}) => {
  // The slider moves freely; the page's results follow when it's let go, so dragging stays smooth
  const [dragging, setDragging] = useState(share);
  useEffect(() => setDragging(share), [share]);

  return (
    <Box
      component="section"
      aria-label="Your choices"
      sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: radius.card, border: `1px solid ${color.border}`, backgroundColor: color.surface }}
    >
      {/* One column: a phone's width, or the narrow box beside the results on wide screens */}
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr', rowGap: 3 }}>
        <Step id="share-slider-label" title="What Should the State Contribute?">
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
            <Typography sx={{ fontSize: { xs: '2rem', sm: '2.25rem' }, fontWeight: 600, lineHeight: 1.2, color: color.primaryDark }}>
              {dragging.toFixed(0)}%
            </Typography>
            <Typography variant="body2" color="text.secondary">of all school revenue</Typography>
          </Box>
          <Box sx={{ px: 1 }}>
            <Slider
              value={dragging}
              min={min}
              max={max}
              step={1}
              onChange={(_, value) => setDragging(value as number)}
              onChangeCommitted={(_, value) => onShare(value as number)}
              marks={presets.map(preset => ({ value: preset.value }))}
              aria-labelledby="share-slider-label"
              getAriaValueText={value => `${value} percent`}
            />
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {presets.map(preset => (
              <Chip
                key={preset.key}
                label={`${preset.shortLabel} ${preset.value}%`}
                title={preset.detail}
                onClick={() => onShare(preset.value)}
                color={preset.value === share ? 'primary' : 'default'}
                variant={preset.value === share ? 'filled' : 'outlined'}
                sx={{ minHeight: 36 }}
              />
            ))}
          </Box>
        </Step>

        <Step id="scenario-label" title="Where Should the State Raise the Money?">
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Today, <Term term="SWEPT" explanation={terms.swept} /> pays {sweptPct}% and the <Term term="general fund" explanation={terms.generalFund} /> pays the rest.
          </Typography>
          <ToggleButtonGroup
            exclusive
            orientation="vertical"
            fullWidth
            value={scenario}
            onChange={(_, next) => next && onScenario(next)}
            aria-labelledby="scenario-label"
          >
            {SCENARIOS.map(option => (
              <ToggleButton key={option.value} value={option.value} sx={{ textTransform: 'none', justifyContent: 'flex-start', alignItems: 'flex-start', gap: 1, textAlign: 'left', py: 1 }}>
                {option.value === scenario
                  ? <CheckCircleIcon fontSize="small" color="primary" sx={{ mt: 0.25 }} />
                  : <RadioButtonUncheckedIcon fontSize="small" sx={{ mt: 0.25, color: 'text.secondary' }} />}
                <Box>
                  <Typography component="span" sx={{ display: 'block', fontWeight: 600, fontSize: '0.9375rem', color: 'text.primary' }}>{option.label}</Typography>
                </Box>
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Step>

        <Box>
          <Step id="about-label" title="A Little About You">
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr', rowGap: 2 }}>
              <Autocomplete
                options={towns}
                value={town}
                onChange={(_, next) => onTown(next)}
                getOptionLabel={townLabel}
                isOptionEqualToValue={(option, value) => option.town_id === value.town_id}
                renderOption={(props, option) => (
                  <li {...props} key={option.town_id}>
                    <Box>
                      <Typography component="span" sx={{ display: 'block' }}>{option.name}</Typography>
                      {districtsOf(option) && <Typography component="span" variant="body2" color="text.secondary">{districtsOf(option)}</Typography>}
                    </Box>
                  </li>
                )}
                renderInput={params => <TextField {...params} label="Town" placeholder="Type a town or city" size="small" />}
              />
              <RadioGroup row value={home.housing} onChange={event => onHome({ ...home, housing: event.target.value as Housing })} aria-label="Own or rent" sx={{ flexWrap: 'nowrap' }}>
                <FormControlLabel value="own" control={<Radio size="small" />} label="Own" />
                <FormControlLabel value="rent" control={<Radio size="small" />} label="Rent" />
              </RadioGroup>
              <AmountField
                label={home.housing === 'own' ? 'Home Value (Assessed)' : 'Monthly Rent'}
                value={home.housing === 'own' ? home.homeValue : home.rent}
                onChange={value => onHome(home.housing === 'own' ? { ...home, homeValue: value } : { ...home, rent: value })}
                disabled={!town}
              />
              <AmountField label="Household Income" value={home.income} onChange={value => onHome({ ...home, income: value })} disabled={!town} />
            </Box>
          </Step>
        </Box>
      </Box>
    </Box>
  );
};

export default ShareControls;
