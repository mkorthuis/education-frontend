import React from 'react';
import { Box, Divider, Typography } from '@mui/material';
import { SafetyCardModel } from '@/features/entity/safetyCards';

/** A card's count, its note and how it compares with the state, as the cards draw them */
const SafetyCardLines: React.FC<{ card: SafetyCardModel }> = ({ card }) => (
  <>
    <Box sx={{ my: 1 }}>
      <Typography variant="body2" fontWeight={card.comparison ? 'bold' : undefined}>
        {card.headline}
      </Typography>
      {card.note && (
        <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
          {card.note}
        </Typography>
      )}
    </Box>
    {card.comparison && (
      <>
        <Divider sx={{ my: 1 }} />
        <Box>
          <Typography variant="body2">{card.comparison}</Typography>
        </Box>
      </>
    )}
  </>
);

export default SafetyCardLines;
