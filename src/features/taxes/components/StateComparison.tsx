import React from 'react';
import { Box, Link, Typography } from '@mui/material';
import Tip from '@/components/ui/Tip';
import { formatDollars, formatPercent } from '@/features/state/utils/stateMetrics';
import { DistrictYears, RevenueSources, TownTax } from '../hooks/useTownTax';
import { aprilValue, levelYear, schoolDollarsBeside, StateTaxAverage, TaxBill } from '../utils/taxDollars';
import { change, otherMoney, schoolsVsState, schoolTaxReason } from '../utils/tenYears';
import Change from './Change';
import Chapter from './Chapter';
import { AID, noteSx, percentOf, SCHOOL_TAXES_LINE } from './common';
import FactTable, { Fact } from './FactTable';
import SpendingList from './SpendingList';

/** "$4.0 million" */
const inMillions = (dollars: number) => `$${(dollars / 1e6).toFixed(1)} million`;

/** An amount that stands out from the grey sentence around it */
const Dollars: React.FC<{ children: React.ReactNode }> = ({ children }) => <Box component="b" sx={{ fontWeight: 600, color: 'text.primary' }}>{children}</Box>;

/** A line of a table with this home's or district's figure, the state's and how far apart they are */
const versus = (label: string, own: number, other: number, format: (value: number) => string, tip?: string): Fact => ({
  label, tip, cells: [format(own), format(other), <Change key="difference" by={change({ then: other, now: own })} />],
});

/** A district's cost per student and where its money comes from, beside the state's */
const fundingFacts = (district: DistrictYears, state: TownTax['schools']['state']): Fact[] => {
  const { cost: { now: cost }, sources: { now: own } } = district;
  const portion = (label: string, part: (sources: RevenueSources) => number, tip: string): Fact => {
    const [mine, theirs] = [own!, state.sources!].map(sources => percentOf(part(sources), sources.total));
    return { label, tip, cells: [formatPercent(mine, 1), formatPercent(theirs, 1), <Change key="difference" by={mine - theirs} points />] };
  };
  return [
    ...(cost && state.cost ? [versus('Cost per Student', cost.dollars, state.cost.dollars, formatDollars,
      `${state.cost.fromForm ? "Calculated from districts' DOE-25 reports. Not yet published by the state. " : ''}Neither includes tuition paid for students at other schools.`)] : []),
    ...(own && state.sources ? [
      portion('Funded by Property Taxes', sources => sources.property_tax, 'Includes SWEPT.'),
      portion('Funded by State/Federal', sources => sources.state_federal, AID),
      portion('Funded by Tuition and Other', sources => sources.other, otherMoney(own, district.name)),
    ] : []),
  ];
};

interface StateComparisonProps {
  data: TownTax;
  bill: TaxBill;
  assessed: number;
  /** Each kind of spending's share of the districts' general funds together; null without every report */
  spending: Record<string, number> | null;
  /** The district that reports staff benefits on their own line, if one does */
  apart?: string;
  stateTax: StateTaxAverage | null;
  /** The town's assessments as a percent of market value */
  assessmentRatio: number | null;
  /** The town's property value (market) per public school student living there */
  propertyPerStudent: number | null;
  /** The town's typical home's assessed value; null if it can't be figured */
  typical: number | null;
  wide: boolean;
}

/**
 * The home beside a similar one at the state's average tax rate: one as far above or below New Hampshire's typical home as this is
 * from the town's, both as of the April the assessment levels are measured at. The same home, where there's no typical one.
 */
const similarHome = (
  { data: { town, years, stateHomeValues }, bill, assessed, typical }: StateComparisonProps, stateTax: StateTaxAverage, assessmentRatio: number,
) => {
  const name = town.town_name;
  const market = assessed / (assessmentRatio / 100);
  const stateTypical = typical && aprilValue(stateHomeValues, levelYear(years, town.tax_year));
  const similar = typical && stateTypical ? (assessed / typical) * stateTypical : null;
  const otherMarket = similar ?? market;
  const stateBill = (otherMarket * stateTax.marketRate) / 1000;
  const stateSchools = (stateBill * stateTax.schools) / 100;
  // At market value, as the state's is
  const schoolRate = ((town.dra!.local_education_rate + town.dra!.state_education_rate) * assessmentRatio) / 100;

  const apartFrom = typical ? Math.round(100 * (assessed / typical - 1)) : 0;
  const worth = `${Math.abs(apartFrom)}% ${apartFrom > 0 ? 'more' : 'less'}`;
  const tip = similar === null ? 'The same home, at the state\'s average tax rate.'
    : `${apartFrom === 0 ? `Your home is about ${name}'s typical home, so the similar one is New Hampshire's typical home`
      : `Your home is worth ${worth} than ${name}'s typical home, so the similar one is worth ${worth} than New Hampshire's`}, taxed at the state's average rate.`;

  return {
    market, otherMarket, stateBill, stateSchools, tip, same: similar === null,
    reason: schoolTaxReason(name, {
      value: similar === null ? null : market / similar - 1, rate: schoolRate / ((stateTax.marketRate * stateTax.schools) / 100) - 1, taxes: bill.schools / stateSchools - 1,
    }),
  };
};

/** The home's tax, and what its schools' part pays for, beside that home's */
const TaxVsState: React.FC<StateComparisonProps & { stateTax: StateTaxAverage; assessmentRatio: number; home: ReturnType<typeof similarHome> }> = ({
  data, bill, spending, apart, stateTax, assessmentRatio, propertyPerStudent, home, wide,
}) => {
  const { town, years, stateSpending, homeValues } = data;
  const { market, otherMarket, stateBill, stateSchools, tip: similarTip, same } = home;
  const name = town.town_name;
  // At market value, as the state's is
  const marketRate = (town.dra!.total_rate * assessmentRatio) / 100;
  // Why the town's rate differs, where the property behind it does the other way
  const richer = propertyPerStudent !== null && stateTax.valuePerStudent > 0
    ? (marketRate < stateTax.marketRate && propertyPerStudent > stateTax.valuePerStudent ? 'more'
      : marketRate > stateTax.marketRate && propertyPerStudent < stateTax.valuePerStudent ? 'less' : null) : null;
  const rateTip = `At market value, so towns can be compared.${richer ? ` One reason ${name}'s is ${richer === 'more' ? 'lower' : 'higher'} is that it has ${richer} property to tax: about ${inMillions(propertyPerStudent!)} for each public school student, and the state has ${inMillions(stateTax.valuePerStudent)}.` : ''}`;
  // Each line leads to the next: a home's value times the tax rate is its bill, and the schools' part comes out of that
  const facts: Fact[] = [
    versus('Home Value (Market)', market, otherMarket, formatDollars, `${name} assesses homes at about ${Math.round(assessmentRatio)}% of what they'd sell for. ${similarTip}`),
    versus('× Tax Rate per $1,000', marketRate, stateTax.marketRate, value => `$${value.toFixed(2)}`, rateTip),
    versus('= Your Bill', bill.total, stateBill, formatDollars),
    { ...versus(SCHOOL_TAXES_LINE, bill.schools, stateSchools, formatDollars), highlight: true },
  ];
  const zillow = <Link href="https://www.zillow.com/research/data/" target="_blank" rel="noopener">Zillow</Link>;
  // In real dollars: the state's side is that home's school taxes, spent as all its districts spend theirs
  const rows = spending && stateSpending ? schoolDollarsBeside(bill.schools, spending, { dollars: stateSchools, spending: stateSpending }) : [];

  return (
    <>
      <Box>
        <FactTable
          title="Your Property Tax vs. State Averages" lead={0} facts={facts} wide={wide}
          columns={[{ label: 'Your Home', wide: 17, phone: 20 }, { label: `${same ? 'Same' : 'Similar'} Home${wide ? ', State Avg' : ''}`, wide: 22, phone: 22 }, { label: 'Difference', wide: 17, phone: 24 }]}
        />
        {/* Zillow asks to be credited where its figures are used; phones leave the line out */}
        {!same && wide && (
          <Typography sx={{ ...noteSx, mt: 1 }}>
            Market home values from {zillow}{aprilValue(homeValues, levelYear(years, town.tax_year)) ? '' : ` for the state and the Census for ${name}`}
          </Typography>
        )}
      </Box>
      {rows.length > 0 && (
        <Box>
          <SpendingList
            rows={rows} total={bill.schools} wide={wide}
            compare={{
              title: 'Your School Taxes vs. State',
              subtitle: (
                <>
                  What your <Dollars>{formatDollars(bill.schools)}</Dollars> in school taxes pays for vs. <Dollars>{formatDollars(stateSchools)}</Dollars> for{' '}
                  {same ? <>the same home at the state&apos;s average tax rate</> : <>a <Tip tip={similarTip}>similar home</Tip> at the state average</>}
                </>
              ),
              own: name, other: wide ? 'State Avg' : 'State', otherFirst: false, changeLabel: wide ? 'Difference' : 'Diff.',
              total: { other: Math.round(stateSchools), tip: similarTip },
              benefitsTip: 'Most districts count these in teaching and the other lines.', explained: ['tuition', 'construction', 'other'],
            }}
          />
          {apart && (
            <Typography sx={{ ...noteSx, mt: 1.5 }}>{apart} reports some staff benefits on a line of their own, so its other lines look smaller here than they are.</Typography>
          )}
        </Box>
      )}
    </>
  );
};

/** The town's schools and the home's tax beside the state's: in a few sentences, then in tables */
const StateComparison: React.FC<StateComparisonProps> = props => {
  const { data: { town, schools }, stateTax, assessmentRatio, wide } = props;
  const { state } = schools;
  const funding = schools.districts.map(district => ({ district, facts: fundingFacts(district, state) })).filter(({ facts }) => facts.length > 0);
  const home = stateTax && assessmentRatio ? similarHome(props, stateTax, assessmentRatio) : null;
  if (!funding.length && !home) return null;
  // A town whose taxes go to two districts has no one figure for its schools
  const only = schools.districts.length === 1 ? schools.districts[0] : null;
  const [cost, sources] = [only?.cost.now, only?.sources.now];
  const story = schoolsVsState(town.town_name, {
    cost: cost && state.cost ? { own: cost.dollars, state: state.cost.dollars } : null,
    taxShare: sources && state.sources ? { own: percentOf(sources.property_tax, sources.total), state: percentOf(state.sources.property_tax, state.sources.total) } : null,
  });
  return (
    // Phones leave the town's name out, to keep to one line
    <Chapter id="state-title" title={wide ? `${town.town_name} Compared With State Averages` : 'Compared With The State'} wide={wide}>
      {story && <Typography sx={{ mb: 1.5 }}>{story}</Typography>}
      {home && <Typography>{home.reason} for {home.same ? 'the' : 'a'} <Tip tip={home.tip}>{home.same ? 'same' : 'similar'} home</Tip> at the state average.</Typography>}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', rowGap: wide ? 4 : 3, mt: 3 }}>
        {funding.map(({ district, facts }) => (
          <FactTable
            key={district.district_id} title={`Education Funding${only ? '' : `, ${district.name}`}`} lead={0} facts={facts} wide={wide}
            columns={[{ label: only ? town.town_name : 'District', wide: 19, phone: 20 }, { label: 'State Avg', wide: 19, phone: 22 }, { label: 'Difference', wide: 19, phone: 24 }]}
          />
        ))}
        {home && <TaxVsState {...props} stateTax={stateTax!} assessmentRatio={assessmentRatio!} home={home} />}
      </Box>
    </Chapter>
  );
};

export default StateComparison;
