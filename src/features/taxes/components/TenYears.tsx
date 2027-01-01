import React from 'react';
import { Box, Typography } from '@mui/material';
import { formatFiscalYear } from '@/features/district/utils/financialDataProcessing';
import { countSentence, studentCountNote } from '@/features/district/utils/studentCount';
import { formatCount, formatDollars } from '@/features/state/utils/stateMetrics';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { DistrictYears, TownTax, Years, YEARS_BACK } from '../hooks/useTownTax';
import { addedProperty, earlierBill, schoolDollarsBeside, schoolTaxesRaised, TaxBill } from '../utils/taxDollars';
import { change, compactDollars, realChange, schoolStory, schoolTaxStory, ThenNow } from '../utils/tenYears';
import Change from './Change';
import Chapter from './Chapter';
import { AID, noteSx, percentOf, SCHOOL_TAXES_LINE } from './common';
import FactTable, { Fact } from './FactTable';
import SpendingList from './SpendingList';

/** Both years of a figure, or null if either is missing */
const both = <T,>(years: Years<T>, figure: (year: T) => number): ThenNow | null =>
  (years.then !== null && years.now !== null ? { then: figure(years.then), now: figure(years.now) } : null);

/** A line of a table with an earlier year beside a later one, the change, and the change after inflation */
const thenAndNow = (from: number, to: number) => (
  label: string, figures: ThenNow, format: (value: number) => string,
  { tip, changed = true, adjusted = true }: { tip?: string; changed?: boolean; adjusted?: boolean } = {},
): Fact => ({
  label, tip, cells: [
    format(figures.then), format(figures.now),
    <Change key="change" by={changed ? change(figures) : null} />, <Change key="real" by={adjusted ? realChange(figures, from, to) : null} />,
  ],
});

const columns = (then: string, now: string) => [
  { label: then, wide: 14, phone: 17 }, { label: now, wide: 14, phone: 17 }, { label: 'Change', wide: 14, phone: 17 }, { label: 'After Inflation', wide: 18, phone: 20 },
];

// The state's building aid ends as the loans it helps pay off do, which can be much of a drop in state money
const aidTip = ({ sources: { then, now } }: DistrictYears): string => {
  const drop = then && now ? then.state_federal - now.state_federal : 0;
  const building = then && now ? then.building_aid - now.building_aid : 0;
  return `${AID}${drop > 0 && building > 0.25 * drop ? ` About ${compactDollars(Math.min(building, drop))} of the drop here is building aid, which goes toward paying off school building loans.` : ''}`;
};

interface TenYearsProps {
  data: TownTax;
  bill: TaxBill;
  assessed: number;
  /** Each kind of spending's share of the districts' general funds together; null without every report */
  spending: Record<string, number> | null;
  /** The district that reports staff benefits on their own line, if one does */
  apart?: string;
  wide: boolean;
}

/** How the town's schools, the home's tax and what it pays for have changed in ten years */
const TenYears: React.FC<TenYearsProps> = ({ data, bill, assessed, spending, apart, wide }) => {
  const { town, years, earlierSpending, schools } = data;
  const name = town.town_name;

  // The town's districts, in the school year they all have and ten before
  const [thenYear, nowYear] = [schools.year - YEARS_BACK, schools.year];
  const [thenLabel, nowLabel] = [formatFiscalYear(thenYear)!, formatFiscalYear(nowYear)!];
  const schoolLine = thenAndNow(thenYear, nowYear);
  const only = schools.districts.length === 1 ? schools.districts[0] : null;
  const named = (district: DistrictYears, label: string) => (only ? label : `${label}, ${district.name}`);

  // Who the count is of. The state's report is by where students live: its 2025-26 total fits public schools, public
  // academies and charter schools together, and leaves some towns' students at schools in other states out.
  const outOfState = schools.districts.map(district => studentCountNote(district.district_id)).find(Boolean);
  const pupils = only?.cost.now?.students;
  const studentsTip = [
    `Public school students in kindergarten through grade 12 who live in ${name}, including those at charter schools and at schools in other towns.`,
    'It leaves out preschool, private school and home-schooled students, and students from other towns.',
    outOfState && countSentence(outOfState),
    // A district that takes in other towns' students spreads its costs over them too
    schools.students && pupils && pupils > 1.05 * schools.students.now && `Cost per Student is based on all ${formatCount(pupils)} students in ${only!.name}'s schools, including those from other towns.`,
  ].filter(Boolean).join(' ');
  // The state's formula takes out all tuition, and doesn't count the students it's for: nearly every district pays some
  const costTip = (district: DistrictYears) =>
    `${district.cost.now?.fromForm ? `${nowLabel} Cost per Student calculated from the DOE-25. Not yet published by the state. ` : ''}Doesn't include any tuition the district pays for students at other schools.`;
  const population: Fact[] = [
    ...(schools.students ? [schoolLine(`Students Living in ${name}`, schools.students, formatCount, { tip: studentsTip, changed: !outOfState?.hideChange, adjusted: false })] : []),
    ...schools.districts.flatMap(district => {
      const cost = both(district.cost, year => year.dollars);
      return cost ? [schoolLine(named(district, 'Cost per Student'), cost, formatDollars, { tip: costTip(district) })] : [];
    }),
  ];
  const funding: Fact[] = schools.districts.flatMap(district => {
    const aid = both(district.sources, year => year.state_federal);
    const tax = both(district.sources, year => year.property_tax);
    return [
      ...(aid ? [schoolLine(named(district, 'State/Federal (Excl. SWEPT)'), aid, compactDollars, { tip: aidTip(district) })] : []),
      ...(tax ? [schoolLine(named(district, 'Property Taxes'), tax, compactDollars)] : []),
    ];
  });

  // This home ten years earlier
  const since = town.tax_year - YEARS_BACK;
  const before = earlierBill(years, town.tax_year, assessed, since);
  const inflate = (dollars: number) => calculateInflationAdjustedAmount(dollars, since, town.tax_year);
  const taxLine = thenAndNow(since, town.tax_year);
  const taxFacts: Fact[] = before ? [
    taxLine('Property Value', { then: before.assessed, now: assessed }, compactDollars, { tip: `The ${since} value is our estimate. It assumes your home's value changed as much as the town's did.` }),
    taxLine('Tax Rate per $1,000', { then: (1000 * before.total) / before.assessed, now: town.dra!.total_rate }, value => `$${value.toFixed(2)}`, { adjusted: false }),
    taxLine('Your Bill', { then: before.total, now: bill.total }, formatDollars),
    { ...taxLine(SCHOOL_TAXES_LINE, { then: before.schools, now: bill.schools }, formatDollars), highlight: true },
  ] : [];
  const schoolsThen = before && inflate(before.schools);
  const rows = spending && earlierSpending && schoolsThen !== null ? schoolDollarsBeside(bill.schools, spending, { dollars: schoolsThen, spending: earlierSpending }) : [];
  if (!population.length && !funding.length && !taxFacts.length) return null;

  const cost = only && both(only.cost, year => year.dollars);
  const taxShare = only && both(only.sources, year => percentOf(year.property_tax, year.total));
  const story = schoolStory({
    town: name, since: thenLabel, taxShare,
    // Where students moving to or from schools in another state made the count rise or fall, it isn't said to have
    students: outOfState?.hideChange ? null : schools.students,
    cost: cost && { then: calculateInflationAdjustedAmount(cost.then, thenYear, nowYear), now: cost.now },
    aid: only && both(only.sources, year => year.state_federal),
  });
  const raised = both({ then: schoolTaxesRaised(years.find(entry => entry.tax_year === since)?.dra), now: schoolTaxesRaised(town.dra) }, value => value);
  const taxStory = schoolsThen !== null && schoolTaxStory({
    town: name, since, taxes: { then: schoolsThen, now: bill.schools },
    raised: raised && { then: inflate(raised.then), now: raised.now }, added: addedProperty(years, since, town.tax_year),
    schoolsRelyMore: taxShare !== null && Math.round(taxShare.now) - Math.round(taxShare.then) >= 2,
  });

  return (
    <Chapter id="ten-years-title" title="What's Changed Over 10 Years?" wide={wide}>
      {story && <Typography sx={{ mb: 1.5 }}>{story}</Typography>}
      {taxStory && (
        <Typography>
          {taxStory}
          {wide && ` In actual dollars, your school taxes ${bill.schools >= before!.schools ? 'rose' : 'fell'} from ${formatDollars(before!.schools)} to ${formatDollars(bill.schools)}.`}
        </Typography>
      )}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: wide ? 4 : 3, mt: 3 }}>
        {population.length > 0 && <FactTable title="Student Population Changes" columns={columns(thenLabel, nowLabel)} lead={1} facts={population} wide={wide} />}
        {funding.length > 0 && <FactTable title="Education Funding Changes" columns={columns(thenLabel, nowLabel)} lead={1} facts={funding} wide={wide} />}
        {taxFacts.length > 0 && <FactTable title="Your Property Tax Changes" columns={columns(String(since), String(town.tax_year))} lead={1} facts={taxFacts} wide={wide} />}
        {rows.length > 0 && (
          <Box>
            <SpendingList
              rows={rows} total={bill.schools} wide={wide}
              compare={{
                title: 'How School Spending Has Changed', subtitle: 'What your taxes paid for then vs. now, after inflation', own: String(town.tax_year), other: String(since),
                otherFirst: true, changeLabel: 'Change', total: { other: Math.round(schoolsThen!) },
                benefitsTip: `In ${since}, ${apart ?? name} counted these in teaching and other lines.`, explained: ['tuition'],
              }}
            />
            {apart && earlierSpending!.benefits === undefined && (
              <Typography sx={{ ...noteSx, mt: 1.5 }}>
                {apart} now reports some staff benefits on a line of their own. In {since} they were counted in teaching and other lines, so those look smaller now than they are.
              </Typography>
            )}
          </Box>
        )}
      </Box>
    </Chapter>
  );
};

export default TenYears;
