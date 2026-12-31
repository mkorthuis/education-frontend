import React from 'react';
import { Box, Typography } from '@mui/material';
import { color, type } from '@/theme/tokens';
import { TAX_COLORS } from '../utils/taxColors';
import Tip from './Tip';

export interface Fact {
  label: string;
  tip?: string | null;
  cells: React.ReactNode[];
  /** The line to notice: tinted the schools' green, and in bold */
  highlight?: boolean;
}

interface FactTableProps {
  title: string;
  /** A sentence between the title and the table */
  intro?: React.ReactNode;
  /** The columns after the rows' names, each with its width in percent on a wide screen and on a phone */
  columns: { label: string; wide: number; phone: number }[];
  /** Which column is the one to read first: today's, or the town's */
  lead: number;
  /** Which column is beside it for comparison, in grey */
  beside: number;
  facts: Fact[];
  /** Tablets and up: the title sits in the table's heading row, unless there's an intro */
  wide: boolean;
}

const line = `1px solid ${color.rule}`;
// The tint runs a little past the table's edges, so the line's words and figures stay lined up with the rest
const tint = (side?: 'left' | 'right') => ({ backgroundColor: TAX_COLORS.schoolsTint, ...(side && { boxShadow: `${side === 'left' ? -8 : 8}px 0 0 ${TAX_COLORS.schoolsTint}` }) });

/** A few figures side by side, two years' or the town's and the state's, with how they differ */
const FactTable: React.FC<FactTableProps> = ({ title, intro, columns, lead, beside, facts, wide }) => {
  const left = 100 - columns.reduce((sum, column) => sum + (wide ? column.wide : column.phone), 0);
  const cell = { p: 0, pl: wide ? 1.5 : 0.75, textAlign: 'right' } as const;
  return (
    <Box>
      {(!wide || intro) && <Typography component="h3" sx={{ ...type.chartTitle, ...(!wide && { fontSize: '1rem' }), lineHeight: '24px', mb: intro ? 0.5 : 1 }}>{title}</Typography>}
      {intro && <Typography sx={{ mb: 1.5, ...(!wide && { fontSize: '0.875rem', lineHeight: '20px' }) }}>{intro}</Typography>}
      <Box
        component="table"
        aria-label={title}
        sx={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: 0, fontSize: wide ? '1rem' : '0.875rem', lineHeight: wide ? '24px' : '20px' }}
      >
        <thead>
          <tr>
            <Box component="th" scope="col" sx={{ width: `${left}%`, p: 0, pb: wide ? 1 : 0.5, borderBottom: line, textAlign: 'left', verticalAlign: 'bottom', ...type.chartTitle, lineHeight: '24px' }}>
              {wide && !intro ? title : null}
            </Box>
            {columns.map(column => (
              <Box component="th" scope="col" key={column.label} sx={{ ...cell, width: `${wide ? column.wide : column.phone}%`, pb: wide ? 1 : 0.5, borderBottom: line, verticalAlign: 'bottom', fontSize: '0.875rem', lineHeight: '20px', fontWeight: 600 }}>
                {/* A town's name wider than its column runs left, over the empty heading of the rows' names */}
                <Box component="span" sx={{ display: 'flex', justifyContent: 'flex-end' }}><span>{column.label}</span></Box>
              </Box>
            ))}
          </tr>
        </thead>
        <tbody>
          {facts.map(fact => (
            <tr key={fact.label}>
              <Box component="th" scope="row" sx={{ p: 0, py: 1.25, borderBottom: line, textAlign: 'left', fontWeight: fact.highlight ? 600 : 400, ...(fact.highlight && tint('left')) }}><Tip tip={fact.tip}>{fact.label}</Tip></Box>
              {fact.cells.map((value, index) => (
                <Box component="td" key={columns[index].label} sx={{ ...cell, py: 1.25, borderBottom: line, fontWeight: index === lead || (fact.highlight && index !== beside) ? 600 : 400, color: index === beside ? 'text.secondary' : fact.highlight && index === lead ? TAX_COLORS.schools : 'text.primary', ...(fact.highlight && tint(index === fact.cells.length - 1 ? 'right' : undefined)) }}>{value}</Box>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  );
};

export default FactTable;
