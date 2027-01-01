import React from 'react';
import { Box, Typography } from '@mui/material';
import { radius } from '@/theme/tokens';
import { formatDollars } from '@/features/state/utils/stateMetrics';
import { StateTaxAverage, TaxBill } from '../utils/taxDollars';
import { TAX_COLORS } from '../utils/taxColors';
import Tip from '@/components/ui/Tip';

const Square: React.FC<{ fill: string }> = ({ fill }) => (
  <Box component="span" aria-hidden sx={{ flex: 'none', width: 12, height: 12, borderRadius: '2px', backgroundColor: fill }} />
);

/** The bill as one bar, split by who gets it, then each part's dollars. The schools' part leads: larger, and the page's green. */
const BillSplit: React.FC<{ bill: TaxBill; stateTax: StateTaxAverage | null; wide: boolean }> = ({ bill, stateTax, wide }) => {
  const share = (dollars: number, state: number | undefined) =>
    `${Math.round((100 * dollars) / bill.total)}%${state === undefined ? '' : ` (${wide ? 'state avg' : 'avg'} ${Math.round(state)}%)`}`;
  const others = [
    { key: 'town', label: 'Town Tax', dollars: bill.town, fill: TAX_COLORS.town, state: stateTax?.town },
    { key: 'county', label: 'County Tax', dollars: bill.county, fill: TAX_COLORS.county, state: stateTax?.county },
  ].filter(part => part.dollars > 0);
  const small = { fontSize: '0.875rem', lineHeight: '20px', color: 'text.secondary' } as const;
  const swept = bill.stateSchools > 0 && (
    <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: wide ? 0.75 : 0.5, ...small }}>
      <Square fill={TAX_COLORS.swept} />
      <Tip tip={`${wide ? 'SWEPT is' : `${formatDollars(bill.stateSchools)} of this is SWEPT,`} the Statewide Education Property Tax. The state sets it, but it all stays local.`}>
        {wide ? `Incl. ${formatDollars(bill.stateSchools)} of SWEPT` : 'Incl. SWEPT'}
      </Tip>
    </Box>
  );
  return (
    <Box>
      <Box aria-hidden sx={{ display: 'flex', gap: '2px', height: wide ? 36 : 28, borderRadius: 1, overflow: 'hidden', mb: wide ? 2 : 1.5 }}>
        {[
          { key: 'local', dollars: bill.schools - bill.stateSchools, fill: TAX_COLORS.schools },
          { key: 'swept', dollars: bill.stateSchools, fill: TAX_COLORS.swept },
          ...others,
        ].filter(part => part.dollars > 0).map(part => <Box key={part.key} sx={{ flex: `${part.dollars} 1 0`, backgroundColor: part.fill }} />)}
      </Box>
      {wide ? (
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'flex', flexWrap: 'wrap', columnGap: 4, rowGap: 2 }}>
          <Box component="li" sx={{ flex: '2 1 280px', boxSizing: 'border-box', px: 2, pt: 1.5, pb: 1.75, borderRadius: radius.card, backgroundColor: TAX_COLORS.schoolsTint }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: '1.125rem', lineHeight: '24px', fontWeight: 600 }}><Square fill={TAX_COLORS.schools} />School Tax</Box>
            <Typography component="div" sx={{ fontSize: '2.75rem', lineHeight: '54px', fontWeight: 700, letterSpacing: '-0.5px', color: TAX_COLORS.schools }}>{formatDollars(bill.schools)}</Typography>
            <Box sx={small}>{share(bill.schools, stateTax?.schools)}</Box>
            {swept}
          </Box>
          {others.map(part => (
            <Box component="li" key={part.key} sx={{ flex: '1 1 140px', pt: 1.5, color: 'text.secondary' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><Square fill={part.fill} />{part.label}</Box>
              <Box sx={{ fontSize: '1.25rem', lineHeight: '28px' }}>{formatDollars(part.dollars)}</Box>
              <Box sx={small}>{share(part.dollars, part.state)}</Box>
            </Box>
          ))}
        </Box>
      ) : (
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', rowGap: 1 }}>
          {/* "Schools", not "School Tax" as on wider screens, to keep to one line at 390px; the statewide tax drops to a second on narrower phones */}
          <Box component="li" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: '5px', p: 0.75, borderRadius: radius.card, backgroundColor: TAX_COLORS.schoolsTint }}>
            <Square fill={TAX_COLORS.schools} />
            <Box component="b" sx={{ fontWeight: 600 }}>Schools</Box>
            <Box component="b" sx={{ fontSize: '1.0625rem', lineHeight: '26px', fontWeight: 700, color: TAX_COLORS.schools }}>{formatDollars(bill.schools)}</Box>
            <Box component="span" sx={small}>{share(bill.schools, stateTax?.schools)}</Box>
            {swept}
          </Box>
          {others.map(part => (
            <Box component="li" key={part.key} sx={{ display: 'flex', alignItems: 'center', gap: '5px', px: 0.75, color: 'text.secondary' }}>
              <Square fill={part.fill} /><span>{part.label}</span><span>{formatDollars(part.dollars)}</span><Box component="span" sx={small}>{share(part.dollars, part.state)}</Box>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
};

export default BillSplit;
