import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Link, Typography } from '@mui/material';
import Tip from '@/components/ui/Tip';
import { districtTitle, listNames } from '@/features/district/utils/labels';
import { formatFiscalYear } from '@/features/district/utils/financialDataProcessing';
import { formatDollars, formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { type } from '@/theme/tokens';
import { TownTax } from '../hooks/useTownTax';
import { spendingNotes, tuitionTip } from '../utils/spendingNotes';
import { combinedSpending, schoolDollars, StateTaxAverage, taxBill, villageTaxes } from '../utils/taxDollars';
import BillSplit from './BillSplit';
import { noteSx } from './common';
import SpendingList from './SpendingList';
import StateComparison from './StateComparison';
import TenYears from './TenYears';

const budgetPath = (districtId: number) => PAGE_REGISTRY.district.financials.urlPatterns[0].replace(':id', String(districtId)).replace(':tab?', 'expenditures');

const headingSx = { ...type.sectionTitle, lineHeight: 1.5 };

interface TaxResultsProps {
  /** The page's title, where it sits over the results: it stays in view through the bill and what it pays for */
  title?: React.ReactNode;
  data: TownTax;
  assessed: number;
  /** The newest tax year any town has rates for */
  newestYear: number;
  stateTax: StateTaxAverage | null;
  /** The town's assessments as a percent of market value */
  assessmentRatio: number | null;
  /** The town's property value (market) per public school student living there */
  propertyPerStudent: number | null;
  /** The town's typical home's assessed value; null if it can't be figured */
  typical: number | null;
  /** Tablets and up: spending in sections, and more explanation than a phone has room for */
  wide: boolean;
}

/** Where one home's property tax goes, what the schools' part pays for, how both have changed in ten years, and the state's */
const TaxResults: React.FC<TaxResultsProps> = ({ title, data, assessed, newestYear, stateTax, assessmentRatio, propertyPerStudent, typical, wide }) => {
  const { town, reportYear, districts } = data;
  const name = town.town_name;
  const bill = taxBill(town.dra!, assessed);
  const missing = districts.filter(district => district.spending === null);
  // The districts' spending together, which takes every one's report
  const spending = districts.length > 0 && missing.length === 0
    ? combinedSpending(districts.map(({ share, spending: own }) => ({ share, spending: own! }))) : null;
  // The districts that pay tuition: the line can only say where one's students go
  const payers = districts.filter(district => district.spending?.tuition);
  const rows = (spending ? schoolDollars(bill.schools, spending) : [])
    .map(row => (row.key === 'tuition' && payers.length === 1 ? { ...row, tip: tuitionTip(payers[0].noteFacts!) } : row));
  // Districts whose report for the year isn't in: their spending is the year before's
  const behind = districts.filter(district => district.year !== null && district.year < reportYear);
  const spentIn = Math.min(reportYear, ...districts.map(district => district.year ?? reportYear));
  // The year this tax pays for, which can be after the newest reports'
  const paysFor = town.tax_year + 1;
  // A district that reports some staff benefits on their own line, which nearly every other counts in teaching and the rest
  const apart = districts.find(district => district.spending?.benefits)?.name;

  // What the numbers don't show by themselves
  const notes = spending ? districts.flatMap(district => spendingNotes(district.noteFacts!, districts.length === 1)) : [];
  const assumptions = [
    paysFor === spentIn
      ? `Spending in each category is from the ${formatFiscalYear(spentIn)} school year, as reported to the state (DOE-25).`
      : `${formatFiscalYear(paysFor)} spending will be split the same way as ${formatFiscalYear(spentIn)}, the latest year reported to the state (DOE-25).`,
    'Property taxes pay for the same share of every category.',
    'School lunches, federal grants and money put into savings are not included.',
  ];
  // The last of the notes, or by itself in a town without any
  const keyAssumptions = (
    <Tip tip={<Box component="ol" sx={{ m: 0, pl: 2.25, '& li + li': { mt: 0.75 } }}>{assumptions.map(assumption => <li key={assumption}>{assumption}</li>)}</Box>}>Key Assumptions</Tip>
  );

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: wide ? 2.5 : 2, pb: wide ? 4 : 3 }}>
      <Box>
        {title}
        <Box component="section" aria-labelledby="tax-bill-title">
          <Typography id="tax-bill-title" component="h2" sx={{ ...headingSx, mb: 1.5 }}>Your {town.tax_year} <Tip tip={villageTaxes(name, town.village_rates)}>Property Tax Bill</Tip>: {formatDollars(bill.total)}</Typography>
          {town.tax_year < newestYear && (
            <Typography sx={{ mb: 1.5 }}>{name}&apos;s {newestYear} tax rate isn&apos;t in yet, so this is its {town.tax_year} bill.</Typography>
          )}
          <BillSplit bill={bill} stateTax={stateTax} wide={wide} />
        </Box>

        <Box component="section" aria-labelledby="school-spending-title" sx={{ mt: wide ? 3 : 2.5 }}>
          <Typography id="school-spending-title" component="h2" sx={{ ...headingSx, mb: wide ? 1.5 : 1 }}>Your {formatDollars(bill.schools)} of School Taxes Pay For</Typography>
          {districts.length > 1 && (
            <Typography sx={{ mb: 1.5 }}>
              {name}&apos;s school taxes go to two districts: {listNames(districts.map(district => `${district.name} (${Math.round(100 * district.share)}%)`))}.
            </Typography>
          )}
          {behind.map(district => (
            <Typography key={district.district_id} sx={{ mb: 1.5 }}>{district.name}&apos;s {formatSchoolYear(reportYear)} report isn&apos;t in yet, so its spending is from {formatSchoolYear(district.year!)}.</Typography>
          ))}
          {spending ? <SpendingList rows={rows} total={bill.schools} wide={wide} /> : (
            <Typography>
              The site has no spending report for {listNames(missing.map(district => districtTitle(district.name)))}, so it can&apos;t show what the schools&apos; part pays for.
            </Typography>
          )}
          {spending && notes.length === 0 && <Box sx={{ ...noteSx, mt: 2 }}>{keyAssumptions}</Box>}
          {notes.length > 0 && (
            <Box sx={{ ...noteSx, mt: 2.5 }}>
              <Typography component="h3" sx={{ fontSize: '0.875rem', lineHeight: '20px', fontWeight: 600, color: 'text.primary', mb: 0.5 }}>Notes</Typography>
              <Box component="ul" sx={{ m: 0, pl: 2.5, '& li': { py: 0.25 } }}>
                {notes.map(note => <li key={note}>{note}</li>)}
                <li>{keyAssumptions}</li>
              </Box>
            </Box>
          )}
          {districts.some(district => district.spending) && (
            <Box component="ul" sx={{ listStyle: 'none', p: 0, mt: 2, mb: 0 }}>
              {districts.filter(district => district.spending).map(district => (
                <li key={district.district_id}><Link component={RouterLink} to={budgetPath(district.district_id)}>See {district.name}&apos;s Full School Budget</Link></li>
              ))}
            </Box>
          )}
        </Box>
      </Box>

      <TenYears data={data} bill={bill} assessed={assessed} spending={spending} apart={apart} wide={wide} />
      <StateComparison
        data={data} bill={bill} assessed={assessed} spending={spending} apart={apart} stateTax={stateTax} assessmentRatio={assessmentRatio}
        propertyPerStudent={propertyPerStudent} typical={typical} wide={wide}
      />
    </Box>
  );
};

export default TaxResults;
