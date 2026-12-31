import React, { useState } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { color, type } from '@/theme/tokens';
import { formatDollars } from '@/features/state/utils/stateMetrics';
import { SchoolDollar, SpendingSection, spendingSections } from '../utils/taxDollars';
import { TAX_COLORS } from '../utils/taxColors';
import { change } from '../utils/tenYears';
import Change from './Change';
import Tip from './Tip';

/** What the schools' part of the bill is set beside: the earlier year's, or the state average's */
export interface SpendingCompare {
  title: string;
  subtitle: React.ReactNode;
  /** The column headings: this home's, and the other side's, shorter on phones */
  own: string;
  other: string;
  otherOnPhones?: string;
  /** Which comes first. An earlier year does, and a change is counted from it; a state average comes second. */
  otherFirst: boolean;
  changeLabel: string;
  changeOnPhones?: string;
  total: { other: number; tip?: string };
  /** Said of a kind of spending's name; the main list has said what each covers */
  tips?: Record<string, string>;
}

interface SpendingListProps {
  rows: SchoolDollar[];
  total: number;
  compare?: SpendingCompare;
  /** Tablets and up: in sections with subtotals */
  wide: boolean;
}

const line = `1px solid ${color.rule}`;
const amount = (dollars: number, percent: number) => (dollars === 0 && percent > 0 ? 'Under $1' : formatDollars(dollars));

const Bar: React.FC<{ dollars: number; most: number; other?: boolean; height: number }> = ({ dollars, most, other = false, height }) => (
  <Box sx={{ height, width: dollars > 0 ? `max(${(100 * dollars) / most}%, 2px)` : 0, borderRadius: other ? '2px' : '3px', backgroundColor: other ? TAX_COLORS.compare : TAX_COLORS.schools }} />
);

const Swatch: React.FC<{ other?: boolean }> = ({ other = false }) => (
  <Box component="span" aria-hidden sx={{ display: 'inline-block', width: 12, height: other ? 4 : 10, mr: 0.75, borderRadius: '2px', backgroundColor: other ? TAX_COLORS.compare : TAX_COLORS.schools, verticalAlign: other ? '3px' : '1px' }} />
);

/** How this home's differs from the other side's; null without anything to compare */
const difference = (own: number, other: number | null) => (other === null ? null : change({ then: other, now: own }));

/** The bars for one kind of spending or a group of them, the earlier year's above and the state's below */
const Bars: React.FC<{ row: Pick<SchoolDollar, 'dollars' | 'compareDollars'>; most: number; compare?: SpendingCompare; height: number }> = ({ row, most, compare, height }) => {
  const own = <Bar key="own" dollars={row.dollars} most={most} height={height} />;
  if (!compare || row.compareDollars === null) return own;
  const other = <Bar key="other" dollars={row.compareDollars} most={most} height={4} other />;
  return <Box sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>{compare.otherFirst ? [other, own] : [own, other]}</Box>;
};

/**
 * What the schools' part of a bill pays for, with a bar for each kind of spending; beside another year's or the state's, if given.
 * Those comparisons, on tablets and up, show a line for each group that opens to the spending in it.
 */
const SpendingList: React.FC<SpendingListProps> = ({ rows, total, compare, wide }) => {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (group: string) => setOpen(current => new Set(current.has(group) ? [...current].filter(other => other !== group) : [...current, group]));
  const sections: SpendingSection[] = wide ? spendingSections(rows) : [];
  const folds = wide && compare !== undefined;
  // One scale for a group's bars and its spending's, so they add up by eye
  const most = Math.max(...(folds ? sections : rows).flatMap(row => [row.dollars, row.compareDollars ?? 0]), 1);
  const heading = compare && (
    <>
      <Typography component="h3" sx={{ ...type.chartTitle, fontSize: wide ? type.chartTitle.fontSize : '1rem', lineHeight: '24px' }}>{compare.title}</Typography>
      <Typography sx={{ fontSize: '0.875rem', lineHeight: '20px', color: 'text.secondary', mb: wide ? 0 : 1 }}>{compare.subtitle}</Typography>
    </>
  );
  const tipFor = (row: SchoolDollar) => (compare ? compare.tips?.[row.key] : row.tip);
  // This home's figure and the other side's, in the comparison's order
  const pair = <T,>(own: T, other: T): T[] => (compare?.otherFirst ? [other, own] : [own, other]);
  const isOwn = (index: number) => !compare || (index === 0) !== compare.otherFirst;

  if (!wide) {
    const columns = compare ? 'minmax(0, 1fr) 50px 52px 52px' : 'minmax(0, 1fr) 72px';
    const grid = { display: 'grid', gridTemplateColumns: columns, columnGap: 0.75, rowGap: 0.5, alignItems: 'center' } as const;
    return (
      <Box sx={compare ? { fontSize: '0.875rem', lineHeight: '20px' } : { lineHeight: '24px' }}>
        {heading}
        {compare && (
          <Box aria-hidden sx={{ ...grid, pb: 0.5, borderBottom: line, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>
            {/* The first figure's heading can be wider than its column (a town's name) */}
            <Box component="span" sx={{ gridColumn: '1 / 3', fontWeight: isOwn(0) ? 600 : 400, color: isOwn(0) ? 'inherit' : 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <Swatch other={!isOwn(0)} />{pair(compare.own, compare.otherOnPhones ?? compare.other)[0]}
            </Box>
            <Box component="span" sx={{ fontWeight: isOwn(1) ? 600 : 400, color: isOwn(1) ? 'inherit' : 'text.secondary' }}>
              <Swatch other={!isOwn(1)} />{pair(compare.own, compare.otherOnPhones ?? compare.other)[1]}
            </Box>
            <span>{compare.changeOnPhones ?? compare.changeLabel}</span>
          </Box>
        )}
        <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {rows.map(row => (
            <Box component="li" key={row.key} sx={{ ...grid, py: 0.75 }}>
              <span><Tip tip={tipFor(row)}>{row.short ?? row.label}</Tip></span>
              {(compare ? pair<number | null>(row.dollars, row.compareDollars) : [row.dollars]).map((dollars, index) => (
                <Box component="span" key={index} sx={{ textAlign: 'right', fontWeight: isOwn(index) ? 600 : 400, color: isOwn(index) ? 'inherit' : 'text.secondary' }}>
                  {dollars === null ? '–' : amount(dollars, isOwn(index) ? row.percent : 0)}
                </Box>
              ))}
              {compare && <Box component="span" sx={{ textAlign: 'right', whiteSpace: 'nowrap' }}><Change by={difference(row.exact, row.compareExact)} /></Box>}
              <Box aria-hidden sx={{ gridColumn: '1 / -1' }}><Bars row={row} most={most} compare={compare} height={8} /></Box>
            </Box>
          ))}
          <Box component="li" sx={{ ...grid, mt: 0.75, pt: 1.25, borderTop: line, fontWeight: 600 }}>
            <span><Tip tip={compare?.total.tip}>Total</Tip></span>
            {(compare ? pair(total, compare.total.other) : [total]).map((dollars, index) => (
              <Box component="span" key={index} sx={{ textAlign: 'right', fontWeight: isOwn(index) ? 600 : 400, color: isOwn(index) ? 'inherit' : 'text.secondary' }}>{formatDollars(dollars)}</Box>
            ))}
            {compare && <Box component="span" sx={{ textAlign: 'right' }}><Change by={difference(total, compare.total.other)} /></Box>}
          </Box>
        </Box>
      </Box>
    );
  }

  const widths = compare ? [32, 23, 14, 15, 16] : [28, 58, 14];
  // In line with the groups' names, after their arrows
  const indent = folds ? { pl: 3 } : {};
  const right = { p: 0, pl: 1.5, textAlign: 'right' } as const;
  return (
    <Box>
      {heading}
      <Box component="table" aria-label={compare?.title ?? 'What your school taxes pay for'} sx={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'separate', borderSpacing: 0 }}>
        <colgroup>{widths.map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
        {compare && (
          <thead>
            <tr>
              <td colSpan={2} />
              {pair(compare.own, compare.other).map((label, index) => (
                <Box component="th" scope="col" key={label} sx={{ ...right, pb: 1, fontSize: '0.875rem', lineHeight: '20px', fontWeight: 600, verticalAlign: 'bottom' }}><Swatch other={!isOwn(index)} />{label}</Box>
              ))}
              <Box component="th" scope="col" sx={{ ...right, pb: 1, fontSize: '0.875rem', lineHeight: '20px', fontWeight: 600, verticalAlign: 'bottom' }}>{compare.changeLabel}</Box>
            </tr>
          </thead>
        )}
        {sections.map((section, place) => {
          const shown = !folds || open.has(section.title);
          const cell = folds ? { pt: 1.25, pb: 1.25, borderTop: line } : { pt: place === 0 ? 0 : 2.5, pb: 0.75, borderBottom: line };
          return (
            <tbody key={section.title}>
              <Box component="tr" onClick={folds ? () => toggle(section.title) : undefined} sx={folds ? { cursor: 'pointer', '&:hover': { backgroundColor: 'action.hover' } } : undefined}>
                <Box component="th" scope="rowgroup" sx={{ p: 0, ...cell, textAlign: 'left', fontWeight: 600 }}>
                  {folds ? (
                    <ButtonBase
                      aria-expanded={shown} onClick={event => { event.stopPropagation(); toggle(section.title); }}
                      sx={{ font: 'inherit', textAlign: 'left', gap: 0.5, borderRadius: 0.5 }}
                    >
                      <ExpandMoreIcon fontSize="small" sx={{ transition: 'transform 150ms', transform: shown ? 'none' : 'rotate(-90deg)', color: 'text.secondary' }} />
                      {section.title}
                    </ButtonBase>
                  ) : section.title}
                </Box>
                <Box component="td" aria-hidden={folds || undefined} sx={{ p: 0, pl: 2, ...cell, fontWeight: 600 }}>
                  {folds ? <Bars row={section} most={most} compare={compare} height={8} /> : `${Math.round((100 * section.dollars) / total)}%`}
                </Box>
                {(compare ? pair(section.dollars, section.compareDollars ?? 0) : [section.dollars]).map((dollars, index) => (
                  <Box component="td" key={index} sx={{ ...right, ...cell, fontWeight: isOwn(index) ? 600 : 400, color: isOwn(index) ? 'inherit' : 'text.secondary' }}>{formatDollars(dollars)}</Box>
                ))}
                {compare && <Box component="td" sx={{ ...right, ...cell, fontWeight: 600 }}><Change by={difference(section.exact, section.compareExact)} /></Box>}
              </Box>
              {shown && section.rows.map((row, index) => {
                const space = folds ? { pt: index === 0 ? 0 : 0.5, pb: index === section.rows.length - 1 ? 1.5 : 0.5 } : { pt: index === 0 ? 1 : 0.5, pb: 0.5 };
                return (
                  <tr key={row.key}>
                    <Box component="th" scope="row" sx={{ p: 0, ...space, ...indent, textAlign: 'left', fontWeight: 400 }}><Tip tip={tipFor(row)}>{row.label}</Tip></Box>
                    <Box component="td" aria-hidden sx={{ p: 0, pl: 2, ...space }}><Bars row={row} most={most} compare={compare} height={8} /></Box>
                    {(compare ? pair<number | null>(row.dollars, row.compareDollars) : [row.dollars]).map((dollars, side) => (
                      <Box component="td" key={side} sx={{ ...right, ...space, color: compare && isOwn(side) ? 'inherit' : 'text.secondary' }}>{dollars === null ? '–' : amount(dollars, isOwn(side) ? row.percent : 0)}</Box>
                    ))}
                    {compare && <Box component="td" sx={{ ...right, ...space }}><Change by={difference(row.exact, row.compareExact)} /></Box>}
                  </tr>
                );
              })}
            </tbody>
          );
        })}
        <tfoot>
          <tr>
            {['Total', null].map((label, index) => (
              <Box component={label ? 'th' : 'td'} scope={label ? 'row' : undefined} key={index} sx={{ p: 0, pt: 1.25, borderTop: line, textAlign: 'left', fontWeight: 600, ...(label && indent) }}>{label && <Tip tip={compare?.total.tip}>{label}</Tip>}</Box>
            ))}
            {(compare ? pair(total, compare.total.other) : [total]).map((dollars, index) => (
              <Box component="td" key={index} sx={{ ...right, pt: 1.25, borderTop: line, fontWeight: isOwn(index) ? 600 : 400, color: isOwn(index) ? 'inherit' : 'text.secondary' }}>{formatDollars(dollars)}</Box>
            ))}
            {compare && <Box component="td" sx={{ ...right, pt: 1.25, borderTop: line, fontWeight: 600 }}><Change by={difference(total, compare.total.other)} /></Box>}
          </tr>
        </tfoot>
      </Box>
    </Box>
  );
};

export default SpendingList;
