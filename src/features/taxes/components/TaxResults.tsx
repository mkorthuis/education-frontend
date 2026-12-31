import React, { useMemo } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Link, Typography } from '@mui/material';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { type } from '@/theme/tokens';
import { districtTitle, listNames } from '@/features/district/utils/labels';
import { formatFiscalYear } from '@/features/district/utils/financialDataProcessing';
import { studentCountNote } from '@/features/district/utils/studentCount';
import { formatDollars, formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { DistrictYears, RevenueSources, TownTax, YEARS_BACK } from '../hooks/useTownTax';
import { addedProperty, aprilValue, billHistory, BillYear, bothAlike, combinedSpending, levelYear, schoolDollars, StateTaxAverage, taxBill, schoolTaxesRaised, villageTaxes } from '../utils/taxDollars';
import { schoolTaxReason, schoolTaxStory, change, compactDollars, otherMoney, realChange, schoolStory, ThenNow } from '../utils/tenYears';
import BillSplit from './BillSplit';
import Change from './Change';
import Chapter from './Chapter';
import FactTable, { Fact } from './FactTable';
import SpendingList from './SpendingList';
import { spendingNotes, tuitionTip } from '../utils/spendingNotes';
import Tip from './Tip';

const budgetPath = (districtId: number) => PAGE_REGISTRY.district.financials.urlPatterns[0].replace(':id', String(districtId)).replace(':tab?', 'expenditures');

/** "$4.0 million" */
const inMillions = (dollars: number) => `$${(dollars / 1e6).toFixed(1)} million`;
const shareOf = (part: number, whole: number) => (100 * part) / whole;
/** Both of a district's years, or null if either is missing */
const both = <T,>(years: { then: T | null; now: T | null }, figure: (year: T) => number): ThenNow | null =>
  (years.then && years.now ? { then: figure(years.then), now: figure(years.now) } : null);

// Text here runs as wide as the tables, past the site's usual reading width
// What state and federal money is, largest first: of the $970 million in 2025-26's reports, adequacy aid is $697 million,
// federal special education grants $51 million, the state's special education aid $49 million, Title I $44 million,
// federal school meals money $31 million and building aid $22 million
const AID = 'State money is mostly adequacy aid, a grant toward the cost of each student\'s education, plus special education and school building aid. '
  + 'Federal money is mostly special education grants, Title I for schools with many low-income students, and school meals. SWEPT is counted with property taxes.';

const headingSx = { ...type.sectionTitle, lineHeight: 1.5 };
const noteSx = { fontSize: '0.875rem', lineHeight: '20px', color: 'text.secondary' } as const;

/** An amount that stands out from the grey sentence around it */
const Dollars: React.FC<{ children: React.ReactNode }> = ({ children }) => <Box component="b" sx={{ fontWeight: 600, color: 'text.primary' }}>{children}</Box>;

/** Where one home's property tax goes, what the schools' part pays for, how both have changed in ten years, and the state's */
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

const TaxResults: React.FC<TaxResultsProps> = ({ title, data, assessed, newestYear, stateTax, assessmentRatio, propertyPerStudent, typical, wide }) => {
  const { town, years, reportYear, districts, stateSpending, earlier, schools, homeValues, stateHomeValues } = data;
  const name = town.town_name;
  const bill = taxBill(town.dra!, assessed);
  const paysFor = formatSchoolYear(town.tax_year + 1);
  const known = districts.length > 0 && districts.every(district => district.spending !== null);
  const spending = known ? districts.map(district => ({ share: district.share, spending: district.spending! })) : [];
  // The districts that pay tuition: the line can only say where one's students go
  const payers = districts.filter(district => district.spending?.tuition && district.noteFacts);
  const rows = (known ? schoolDollars(bill.schools, spending) : [])
    .map(row => (row.key === 'tuition' && payers.length === 1 ? { ...row, tip: tuitionTip(payers[0].noteFacts!) } : row));
  // Beside another year's or the state's, with tuition apart on both sides or neither
  const besides = (dollars: number, other: Record<string, number>) => {
    const [own, theirs] = bothAlike(combinedSpending(spending), other);
    return schoolDollars(bill.schools, [{ share: 1, spending: own }], { dollars, spending: theirs });
  };
  // Districts whose report for the year isn't in: their spending is the year before's
  const behind = districts.filter(district => district.year !== null && district.year < reportYear);
  const spentIn = Math.min(reportYear, ...districts.map(district => district.year ?? reportYear));
  const schoolYear = formatSchoolYear(spentIn);
  const missing = districts.filter(district => district.spending === null);
  // A district that reports some staff benefits on their own line, which nearly every other counts in teaching and the rest
  const apart = districts.find(district => district.spending?.benefits);

  // This home ten years earlier
  const since = town.tax_year - YEARS_BACK;
  const history = useMemo(() => billHistory(years, town.tax_year, assessed), [years, town.tax_year, assessed]);
  const before: BillYear | null = history.find(entry => entry.year === since) ?? null;
  const inflate = (dollars: number) => calculateInflationAdjustedAmount(dollars, since, town.tax_year);
  const schoolsThen = before && earlier ? { dollars: inflate(before.schools), spending: earlier.spending } : null;
  const rowsThen = known && schoolsThen ? besides(schoolsThen.dollars, schoolsThen.spending) : [];

  // The town's districts, in the school year they all have and ten before
  const [thenLabel, nowLabel] = [formatFiscalYear(schools.year - YEARS_BACK)!, formatFiscalYear(schools.year)!];
  const only = schools.districts.length === 1 ? schools.districts[0] : null;
  const named = (district: DistrictYears, label: string) => (only ? label : `${label}, ${district.name}`);
  const after = (years_: ThenNow) => realChange(years_, schools.year - YEARS_BACK, schools.year);
  const thenNow = (label: string, figures: ThenNow, format: (value: number) => string, adjust = true, tip?: string | null, changed = true): Fact => ({
    label, tip, cells: [format(figures.then), format(figures.now), <Change key="change" by={changed ? change(figures) : null} />, <Change key="real" by={adjust ? after(figures) : null} />],
  });

  // The state's formula takes out all tuition, and doesn't count the students it's for: nearly every district pays some
  const costTip = (district: DistrictYears) =>
    `${district.cost.now?.fromForm ? `${nowLabel} Cost per Student calculated from the DOE-25. Not yet published by the state. ` : ''}Doesn't include any tuition the district pays for students at other schools.`;
  const pupils = only?.cost.now?.students;
  // Who the count is of. The state's report is by where students live: its 2025-26 total fits public schools, public
  // academies and charter schools together, and leaves some towns' students at schools in other states out.
  const outOfState = schools.districts.map(district => studentCountNote(district.district_id)).find(Boolean);
  const studentsTip = [
    `Public school students in kindergarten through grade 12 who live in ${name}, including those at charter schools and at schools in other towns.`,
    'It leaves out preschool, private school and home-schooled students, and students from other towns.',
    outOfState && `${outOfState.note.replace(' not included', " aren't included")}.`,
    // A district that takes in other towns' students spreads its costs over them too
    schools.students && pupils && pupils > 1.05 * schools.students.now && `Cost per Student is based on all ${Math.round(pupils).toLocaleString('en-US')} students in ${only!.name}'s schools, including those from other towns.`,
  ].filter(Boolean).join(' ');
  const population: Fact[] = [
    ...(schools.students ? [thenNow(`Students Living in ${name}`, schools.students, value => value.toLocaleString('en-US'), false, studentsTip, !outOfState?.hideChange)] : []),
    ...schools.districts.flatMap(district => {
      const cost = both(district.cost, year => year.dollars);
      return cost ? [thenNow(named(district, 'Cost per Student'), cost, formatDollars, true, costTip(district))] : [];
    }),
  ];
  // The state's building aid ends as the loans it helps pay off do, which can be much of a drop in state money
  const aidTip = ({ sources: { then, now } }: DistrictYears) => {
    const drop = then && now ? then.state_federal - now.state_federal : 0;
    const building = then && now ? then.building_aid - now.building_aid : 0;
    return `${AID}${drop > 0 && building > 0.25 * drop ? ` About ${compactDollars(Math.min(building, drop))} of the drop here is building aid, which goes toward paying off school building loans.` : ''}`;
  };
  const funding: Fact[] = schools.districts.flatMap(district => {
    const aid = both(district.sources, year => year.state_federal);
    const tax = both(district.sources, year => year.property_tax);
    return [
      ...(aid ? [thenNow(named(district, 'State/Federal (Excl. SWEPT)'), aid, compactDollars, true, aidTip(district))] : []),
      ...(tax ? [thenNow(named(district, 'Property Taxes'), tax, compactDollars)] : []),
    ];
  });
  const billFact = (label: string, figures: ThenNow, format: (value: number) => string, adjust = true, tip?: string): Fact => ({
    label, tip, cells: [format(figures.then), format(figures.now), <Change key="change" by={change(figures)} />, <Change key="real" by={adjust ? realChange(figures, since, town.tax_year) : null} />],
  });
  const schoolsLine = 'Your School Taxes';
  const taxFacts: Fact[] = before ? [
    billFact('Property Value', { then: before.assessed, now: assessed }, compactDollars, true, `The ${since} value is our estimate. It assumes your home's value changed as much as the town's did.`),
    billFact('Tax Rate per $1,000', { then: (1000 * before.total) / before.assessed, now: town.dra!.total_rate }, value => `$${value.toFixed(2)}`, false),
    billFact('Your Bill', { then: before.total, now: bill.total }, formatDollars),
    { ...billFact(schoolsLine, { then: before.schools, now: bill.schools }, formatDollars), highlight: true },
  ] : [];
  const tenYearColumns = (then: string, now: string) => [
    { label: then, wide: 14, phone: 17 }, { label: now, wide: 14, phone: 17 }, { label: 'Change', wide: 14, phone: 17 }, { label: 'After Inflation', wide: 18, phone: 20 },
  ];

  const taxShare = only && both(only.sources, year => shareOf(year.property_tax, year.total));
  const story = schoolStory({
    town: name, since: thenLabel, taxShare,
    // Where students moving to or from schools in another state made the count rise or fall, it isn't said to have
    students: outOfState?.hideChange ? null : schools.students,
    cost: (() => {
      const cost = only && both(only.cost, year => year.dollars);
      return cost && { then: calculateInflationAdjustedAmount(cost.then, schools.year - YEARS_BACK, schools.year), now: cost.now };
    })(),
    aid: only && both(only.sources, year => year.state_federal),
  });
  const raised = both({ then: schoolTaxesRaised(earlier?.town.dra ?? years.find(entry => entry.tax_year === since)?.dra), now: schoolTaxesRaised(town.dra) }, value => value);
  const taxChange = before && schoolTaxStory({
    town: name, since, taxes: { then: inflate(before.schools), now: bill.schools },
    raised: raised && { then: inflate(raised.then), now: raised.now }, added: addedProperty(years, since, town.tax_year),
    schoolsRelyMore: taxShare !== null && Math.round(taxShare.now) - Math.round(taxShare.then) >= 2,
  });

  // Beside the state
  const { state } = schools;
  const market = assessmentRatio ? assessed / (assessmentRatio / 100) : null;
  const stateColumns = [{ label: name, wide: 19, phone: 20 }, { label: 'State Avg', wide: 19, phone: 22 }, { label: 'Difference', wide: 19, phone: 24 }];
  const versus = (label: string, own: number, other: number, format: (value: number) => string, tip?: string | null): Fact => ({
    label, tip, cells: [format(own), format(other), <Change key="difference" by={change({ then: other, now: own })} />],
  });
  const portion = (label: string, own: RevenueSources, part: (sources: RevenueSources) => number, tip: string): Fact => {
    const [mine, theirs] = [shareOf(part(own), own.total), shareOf(part(state.sources!), state.sources!.total)];
    return { label, tip, cells: [`${mine.toFixed(1)}%`, `${theirs.toFixed(1)}%`, <Change key="difference" by={mine - theirs} points />] };
  };
  const stateCostTip = `${state.cost?.fromForm ? "Calculated from districts' DOE-25 reports. Not yet published by the state. " : ''}Neither includes tuition paid for students at other schools.`;
  const fundingFacts = (district: DistrictYears): Fact[] => {
    const own = district.sources.now;
    return [
      ...(district.cost.now && state.cost ? [versus('Cost per Student', district.cost.now.dollars, state.cost.dollars, formatDollars, stateCostTip)] : []),
      ...(own && state.sources ? [
        portion('Funded by Property Taxes', own, sources => sources.property_tax, 'Includes SWEPT.'),
        portion('Funded by State/Federal', own, sources => sources.state_federal, AID),
        portion('Funded by Tuition and Other', own, sources => sources.other, otherMoney(own, district.name)),
      ] : []),
    ];
  };
  // The state's side is a similar home, not the same one: as far above or below New Hampshire's typical home as this is from
  // the town's, both as of the April the assessment levels are measured at. The same home, where there's no typical one.
  const stateTypical = typical && aprilValue(stateHomeValues, levelYear(years, town.tax_year));
  const similar = typical && stateTypical ? (assessed / typical) * stateTypical : null;
  const stateBill = stateTax && market !== null ? ((similar ?? market) * stateTax.marketRate) / 1000 : null;
  const stateSchools = stateBill !== null ? (stateBill * stateTax!.schools) / 100 : null;
  const apartFrom = typical ? Math.round(100 * (assessed / typical - 1)) : 0;
  const worth = `${Math.abs(apartFrom)}% ${apartFrom > 0 ? 'more' : 'less'}`;
  const similarTip = similar === null ? 'The same home, at the state\'s average tax rate.'
    : `${apartFrom === 0 ? `Your home is about ${name}'s typical home, so the similar one is New Hampshire's typical home`
      : `Your home is worth ${worth} than ${name}'s typical home, so the similar one is worth ${worth} than New Hampshire's`}, taxed at the state's average rate.`;
  const marketRate = assessmentRatio ? (town.dra!.total_rate * assessmentRatio) / 100 : null;
  const schoolRate = assessmentRatio ? ((town.dra!.local_education_rate + town.dra!.state_education_rate) * assessmentRatio) / 100 : null;
  // Why the town's rate differs, where the property behind it does the other way
  const richer = propertyPerStudent !== null && stateTax && stateTax.valuePerStudent > 0 && marketRate !== null
    ? (marketRate < stateTax.marketRate && propertyPerStudent > stateTax.valuePerStudent ? 'more'
      : marketRate > stateTax.marketRate && propertyPerStudent < stateTax.valuePerStudent ? 'less' : null) : null;
  const rateTip = `At market value, so towns can be compared.${richer ? ` One reason ${name}'s is ${richer === 'more' ? 'lower' : 'higher'} is that it has ${richer} property to tax: about ${inMillions(propertyPerStudent!)} for each public school student, and the state has ${inMillions(stateTax!.valuePerStudent)}.` : ''}`;
  // Each line leads to the next: a home's value times the tax rate is its bill, and the schools' part comes out of that
  const stateTaxFacts: Fact[] = stateTax && market !== null && marketRate !== null ? [
    versus('Home Value (Market)', market, similar ?? market, formatDollars, `${name} assesses homes at about ${Math.round(assessmentRatio!)}% of what they'd sell for. ${similarTip}`),
    versus('× Tax Rate per $1,000', marketRate, stateTax.marketRate, value => `$${value.toFixed(2)}`, rateTip),
    versus('= Your Bill', bill.total, stateBill!, formatDollars),
    { ...versus(schoolsLine, bill.schools, stateSchools!, formatDollars), highlight: true },
  ] : [];
  const otherHome = similar === null ? 'same home' : 'similar home';
  const homeColumns = [
    { label: 'Your Home', wide: 17, phone: 20 },
    { label: wide ? `${similar === null ? 'Same' : 'Similar'} Home, State Avg` : `${similar === null ? 'Same' : 'Similar'} Home`, wide: 22, phone: 22 }, { label: 'Difference', wide: 17, phone: 24 },
  ];
  const zillow = <Link href="https://www.zillow.com/research/data/" target="_blank" rel="noopener">Zillow</Link>;
  // Zillow asks to be credited where its figures are used; phones leave the line out
  const homeSources = similar === null || !wide ? null : aprilValue(homeValues, levelYear(years, town.tax_year)) ? <>Market home values from {zillow}</>
    : <>Market home values from {zillow} for the state and the Census for {name}</>;
  // In real dollars: the state's side is that home's school taxes, spent as all its districts spend theirs
  const rowsState = known && stateSpending && stateSchools !== null ? besides(stateSchools, stateSpending.spending) : [];
  const hasState = stateTaxFacts.length > 0 || rowsState.length > 0 || schools.districts.some(district => fundingFacts(district).length > 0);
  const listed = (key: string) => rowsState.find(row => row.key === key)?.tip ?? '';

  // What the numbers don't show by themselves
  const notes = known ? districts.flatMap(district => (district.noteFacts ? spendingNotes(district.noteFacts, districts.length === 1) : [])) : [];
  const assumptions = [
    paysFor === schoolYear
      ? `Spending in each category is from the ${formatFiscalYear(spentIn)} school year, as reported to the state (DOE-25).`
      : `${formatFiscalYear(town.tax_year + 1)} spending will be split the same way as ${formatFiscalYear(spentIn)}, the latest year reported to the state (DOE-25).`,
    'Property taxes pay for the same share of every category.',
    'School lunches, federal grants and money put into savings are not included.',
  ];
  // The last of the notes, or by itself in a town without any
  const keyAssumptions = (
    <Tip tip={<Box component="ol" sx={{ m: 0, pl: 2.25, '& li + li': { mt: 0.75 } }}>{assumptions.map(assumption => <li key={assumption}>{assumption}</li>)}</Box>}>Key Assumptions</Tip>
  );

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: wide ? 2.5 : 2 }}>
      <Box>
        {title}
        <Box component="section" aria-labelledby="tax-bill-title">
          <Typography id="tax-bill-title" component="h2" sx={{ ...headingSx, mb: 1.5 }}>Your {town.tax_year} <Tip tip={villageTaxes(name, town.village_rates)}>Property Tax Bill</Tip>: {formatDollars(bill.total)}</Typography>
          {town.tax_year < newestYear && (
            <Typography sx={{ mb: 1.5 }}>{name}&apos;s {newestYear} tax rate isn&apos;t in yet, so this is its {town.tax_year} bill.</Typography>
          )}
          <BillSplit bill={bill} stateTax={stateTax} wide={wide} />
        </Box>

        <Box component="section" aria-labelledby="school-spending-title" sx={{ mt: wide ? 6 : 5 }}>
          <Typography id="school-spending-title" component="h2" sx={{ ...headingSx, mb: wide ? 1.5 : 1 }}>Your {formatDollars(bill.schools)} of School Taxes Pay For</Typography>
          {districts.length > 1 && (
            <Typography sx={{ mb: 1.5 }}>
              {name}&apos;s school taxes go to two districts: {listNames(districts.map(district => `${district.name} (${Math.round(100 * district.share)}%)`))}.
            </Typography>
          )}
          {behind.map(district => (
            <Typography key={district.district_id} sx={{ mb: 1.5 }}>{district.name}&apos;s {formatSchoolYear(reportYear)} report isn&apos;t in yet, so its spending is from {formatSchoolYear(district.year!)}.</Typography>
          ))}
          {known ? <SpendingList rows={rows} total={bill.schools} wide={wide} /> : (
            <Typography>
              The site has no spending report for {listNames(missing.map(district => districtTitle(district.name)))}, so it can&apos;t show what the schools&apos; part pays for.
            </Typography>
          )}
          {known && notes.length === 0 && <Box sx={{ ...noteSx, mt: 2 }}>{keyAssumptions}</Box>}
          {known && notes.length > 0 && (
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

      {(population.length > 0 || taxFacts.length > 0) && (
        <Chapter id="ten-years-title" title="What's Changed Over 10 Years?" wide={wide}>
          {story && <Typography sx={{ mb: 1.5 }}>{story}</Typography>}
          {taxChange && (
            <Typography>
              {taxChange}
              {wide && ` In actual dollars, your school taxes ${bill.schools >= before!.schools ? 'rose' : 'fell'} from ${formatDollars(before!.schools)} to ${formatDollars(bill.schools)}.`}
            </Typography>
          )}
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: wide ? 4 : 3, mt: 3 }}>
            {population.length > 0 && <FactTable title="Student Population Changes" columns={tenYearColumns(thenLabel, nowLabel)} lead={1} beside={0} facts={population} wide={wide} />}
            {funding.length > 0 && <FactTable title="Education Funding Changes" columns={tenYearColumns(thenLabel, nowLabel)} lead={1} beside={0} facts={funding} wide={wide} />}
            {taxFacts.length > 0 && <FactTable title="Your Property Tax Changes" columns={tenYearColumns(String(since), String(town.tax_year))} lead={1} beside={0} facts={taxFacts} wide={wide} />}
            {rowsThen.length > 0 && (
              <Box>
                <SpendingList
                  rows={rowsThen} total={bill.schools} wide={wide}
                  compare={{
                    title: 'How School Spending Has Changed', subtitle: 'What your taxes paid for then vs. now, after inflation', own: String(town.tax_year), other: String(since),
                    otherFirst: true, changeLabel: 'Change', total: { other: Math.round(schoolsThen!.dollars) },
                    tips: { benefits: `In ${since}, ${apart?.name ?? name} counted these in teaching and other lines.`, tuition: rowsThen.find(row => row.key === 'tuition')?.tip ?? '' },
                  }}
                />
                {apart && schoolsThen!.spending.benefits === undefined && (
                  <Typography sx={{ ...noteSx, mt: 1.5 }}>
                    {apart.name} now reports some staff benefits on a line of their own. In {since} they were counted in teaching and other lines, so those look smaller now than they are.
                  </Typography>
                )}
              </Box>
            )}
          </Box>
        </Chapter>
      )}

      {hasState && (
        <Chapter id="state-title" title={`${name} Compared With State${wide ? ' Averages' : ''}`} wide={wide}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: wide ? 4 : 3 }}>
            {schools.districts.map(district => {
              const facts = fundingFacts(district);
              return facts.length > 0 && (
                <FactTable
                  key={district.district_id} title={`Education Funding${only ? '' : `, ${district.name}`}`}
                  columns={only ? stateColumns : [{ ...stateColumns[0], label: 'District' }, ...stateColumns.slice(1)]} lead={0} beside={1} facts={facts} wide={wide}
                />
              );
            })}
            {stateTaxFacts.length > 0 && (
              <Box>
                <FactTable
                  title="Your Property Tax vs. State Averages" columns={homeColumns} lead={0} beside={1} facts={stateTaxFacts} wide={wide}
                  intro={<>
                    {schoolTaxReason(name, { value: similar === null ? null : market! / similar - 1, rate: schoolRate! / ((stateTax!.marketRate * stateTax!.schools) / 100) - 1, taxes: bill.schools / stateSchools! - 1 })}
                    {' '}for {similar === null ? 'the' : 'a'} <Tip tip={similarTip}>{otherHome}</Tip> at the state average.
                  </>}
                />
                {homeSources && <Typography sx={{ ...noteSx, mt: 1 }}>{homeSources}</Typography>}
              </Box>
            )}
            {rowsState.length > 0 && (
              <Box>
                <SpendingList
                  rows={rowsState} total={bill.schools} wide={wide}
                  compare={{
                    title: 'Your School Taxes vs. State', subtitle: <>What your <Dollars>{formatDollars(bill.schools)}</Dollars> in school taxes pays for vs. <Dollars>{formatDollars(stateSchools)}</Dollars> for {similar === null ? <>the same home at the state&apos;s average tax rate</> : <>a <Tip tip={similarTip}>similar home</Tip> at the state average</>}</>, own: name, other: 'State Avg', otherOnPhones: 'State',
                    otherFirst: false, changeLabel: 'Difference', changeOnPhones: 'Diff.',
                    total: { other: Math.round(stateSchools!), tip: similarTip },
                    tips: { benefits: 'Most districts count these in teaching and the other lines.', tuition: listed('tuition'), construction: listed('construction'), other: listed('other') },
                  }}
                />
                {apart && (
                  <Typography sx={{ ...noteSx, mt: 1.5 }}>{apart.name} reports some staff benefits on a line of their own, so its other lines look smaller here than they are.</Typography>
                )}
              </Box>
            )}
          </Box>
        </Chapter>
      )}
    </Box>
  );
};

export default TaxResults;
