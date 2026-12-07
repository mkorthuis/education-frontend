import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { PAGE_REGISTRY } from '@/routes/pageRegistry';
import { color, radius } from '@/theme/tokens';
import StatePage from '../components/StatePage';
import KeyFigures, { KeyFigure } from '../components/KeyFigures';
import NationalStrip from '../components/share/NationalStrip';
import ShareControls, { HousingChoice } from '../components/share/ShareControls';
import { YourPropertyTax, YourStateTaxes, YourTaxes } from '../components/share/YourTaxes';
import RevenueSources from '../components/share/RevenueSources';
import IncomeBurden from '../components/share/IncomeBurden';
import TownsChart from '../components/share/TownsChart';
import { useStateShareModel } from '../hooks/useStateShareModel';
import { ABOUT_SAME, currentSweptShare, maxStateShare, runShareModel, ShareAssumptions, typicalHome } from '../utils/stateShareModel';
import { defaultAssumptions, Scenario, sharePresets } from '../utils/stateShareDefaults';
import { formatDollarsShort } from '../utils/phrases';
import { formatDollarsInWords } from '../utils/stateMetrics';
import { downloadShareWorkbook } from '../utils/stateShareWorkbook';

const PAGE = PAGE_REGISTRY.state.share;
const MIN_SHARE = 20;
// Phones leave "of New Hampshire" out of the title
const PHONE_TITLE = 'What Happens When the State Pays More for Schools?';

const withCommas = (amount: number | null | undefined) => (amount ? Math.round(amount).toLocaleString('en-US') : '');

const StateShare: React.FC = () => {
  const { status, data, retry } = useStateShareModel();
  const [params, setParams] = useSearchParams();

  const presets = useMemo(() => (data ? sharePresets(data.baseline, data.national) : null), [data]);
  const fallbackShare = presets?.presets.find(preset => preset.key === 'us')?.value ?? 45;
  const max = data ? Math.floor(Math.min(maxStateShare(data), 95)) : 90;
  const asked = Number(params.get('share'));
  // Whole percents
  const share = Number.isFinite(asked) && asked >= MIN_SHARE ? Math.min(Math.round(asked), max) : fallbackShare;
  const scenario: Scenario = params.get('pay') === 'mix' ? 'mix' : 'swept';
  // A town by its id, as the page writes it, or by its name in a link someone wrote (town=Claremont)
  const townParam = params.get('town');
  const townId = Number(townParam) || data?.towns.find(t => !t.part_of && t.name.toLowerCase() === townParam?.trim().toLowerCase())?.town_id || null;
  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => (value === null ? next.delete(key) : next.set(key, value)));
    setParams(next, { replace: true });
  };

  // The assumptions start from the defaults and follow the scenario's split; edits stay until reset
  const [assumptions, setAssumptions] = useState<ShareAssumptions | null>(null);
  useEffect(() => {
    if (data) setAssumptions(current => (current ? { ...current, sweptShare: defaultAssumptions(data.baseline, share, scenario).sweptShare } : defaultAssumptions(data.baseline, share, scenario)));
  }, [data, scenario]);
  const model = useMemo(() => (data && assumptions ? { ...assumptions, targetShare: share } : null), [data, assumptions, share]);
  const result = useMemo(() => (data && model ? runShareModel(data, model) : null), [data, model]);
  // The towns to choose and count: not Penacook, which the state taxes apart from the rest of Concord
  const towns = useMemo(() => data?.towns.filter(t => !t.part_of) ?? [], [data]);
  const town = result?.towns.find(r => r.town.town_id === townId && !r.town.part_of) ?? null;
  const stateTaxes = Boolean(model && model.sweptShare < 1);

  // The visitor's household: from the link where it says (housing=rent, home=, rent=, income=), otherwise the
  // chosen town's typical home, rent and median income. Choosing another town starts from its own.
  const [home, setHome] = useState<HousingChoice>(() => ({
    housing: params.get('housing') === 'rent' ? 'rent' : 'own',
    homeValue: withCommas(Number(params.get('home')) || null),
    rent: withCommas(Number(params.get('rent')) || null),
    income: withCommas(Number(params.get('income')) || null),
  }));
  const fromLink = useRef(true);
  useEffect(() => {
    if (!town) return;
    const keep = fromLink.current;
    fromLink.current = false;
    setHome(current => ({
      ...current,
      homeValue: keep && current.homeValue ? current.homeValue : withCommas(typicalHome(town.town)),
      // The state's median rent where the Census doesn't publish the town's (too few renters)
      rent: keep && current.rent ? current.rent : withCommas(town.town.median_gross_rent ?? data?.baseline.median_gross_rent),
      income: keep && current.income ? current.income
        : withCommas(town.town.median_household_income ? Math.round(town.town.median_household_income / 1000) * 1000 : null),
    }));
  }, [town?.town.town_id]);
  // The link keeps the household too, so it opens to the same figures
  useEffect(() => {
    if (!town) return;
    const amount = (text: string) => text.replace(/[^0-9]/g, '') || null;
    update({ housing: home.housing === 'rent' ? 'rent' : null, home: amount(home.homeValue), rent: amount(home.rent), income: amount(home.income) });
  }, [home, town?.town.town_id]);

  // The intro's comparison: New Hampshire, the U.S. and the highest state, in Census's latest year
  const comparison = useMemo(() => {
    if (!data) return null;
    const year = Math.max(...data.national.map(row => row.year));
    const latest = data.national.filter(row => row.year === year && row.code !== 'DC');
    const states = latest.filter(row => row.kind === 'state');
    const nh = states.find(row => row.code === 'NH');
    const us = latest.find(row => row.code === 'US');
    const highest = states.reduce((top, row) => (row.state_share > top.state_share ? row : top), states[0]);
    const lowest = nh && states.every(row => row.state_share >= nh.state_share);
    return nh && us && highest ? { nh, us, highest, lowest, year } : null;
  }, [data]);

  const statewide = result?.statewide;
  // Each side's share of school revenue, which the change leaves the same in total
  const ofRevenue = (value: number) => (data ? `${Math.round((100 * value) / data.baseline.total)}%` : '');
  // The state paying more and local taxes falling read as green; the reverse as red
  const change = (after: number, before: number, goodWhenUp: boolean) => {
    const pct = before ? (100 * (after - before)) / before : 0;
    if (Math.round(pct) === 0) return { text: 'About the same', tone: 'neutral' as const };
    return { text: `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct).toFixed(0)}%`, tone: (pct > 0) === goodWhenUp ? 'good' as const : 'bad' as const };
  };
  const ofHouseholds = (pct: number) => (pct > 0 && pct < 0.5 ? 'Under 1% of households' : `${pct.toFixed(0)}% of households`);
  const keyFigures: KeyFigure[] = statewide && data ? [
    {
      label: 'State Would Pay',
      value: formatDollarsShort(statewide.stateAfter),
      period: '',
      highlight: change(statewide.stateAfter, statewide.stateBefore, true),
      detail: [`Today ${formatDollarsShort(statewide.stateBefore)}, ${ofRevenue(statewide.stateBefore)}`],
    },
    {
      label: 'Local Property Tax Cover',
      shortLabel: 'Local Property Tax',
      value: formatDollarsShort(statewide.localTaxAfter),
      period: '',
      highlight: change(statewide.localTaxAfter, statewide.localTaxBefore, false),
      detail: [`Today ${formatDollarsShort(statewide.localTaxBefore)}, ${ofRevenue(statewide.localTaxBefore)}`],
    },
    {
      label: 'Towns Paying Less',
      value: `${statewide.townsAhead} of ${towns.length}`,
      shortValue: String(statewide.townsAhead),
      period: '',
      highlight: { text: ofHouseholds(statewide.householdsAheadPct), tone: 'good' },
      detail: stateTaxes ? ['Property and State Taxes'] : undefined,
    },
    {
      label: 'Towns Paying More',
      value: `${statewide.townsBehind} of ${towns.length}`,
      shortValue: String(statewide.townsBehind),
      period: '',
      highlight: { text: ofHouseholds(statewide.householdsBehindPct), tone: 'bad' },
      detail: stateTaxes ? ['Property and State Taxes'] : undefined,
    },
  ] : [];

  const atToday = statewide ? Math.abs(statewide.extraStateMoney) < 1 : false;
  // The summary: what the statewide property tax and local school taxes would do, then which towns would pay
  // more, less and about the same. Where the state pays more, towns with less property per student pay less; and
  // where the statewide tax already raises more than the formula says a town's students cost, the town keeps the
  // extra (current law) and the increase only replaces its local school tax, so most of those pay about the same.
  const rising = Boolean(statewide && statewide.extraStateMoney >= 0);
  const count = (n: number) => `${n} ${n === 1 ? 'town' : 'towns'}`;
  const sameTowns = result?.towns.filter(r => !r.town.part_of && Math.abs(r.homeMarketRateChange) < ABOUT_SAME) ?? [];
  const sameAreHighest = Boolean(rising && model?.keepExcessSwept && sameTowns.filter(r => r.excessSwept > 0.5).length > sameTowns.length / 2);
  const sameClause = sameAreHighest
    ? '; most are the towns with the most property per student, where the statewide tax would already raise more than the state\u2019s formula says their students cost, so the increase only replaces local school tax'
    : '';
  const sweptChange = statewide
    ? `Statewide Education Property Taxes would ${statewide.sweptRateAfter >= statewide.sweptRateBefore ? 'rise' : 'fall'} from $${statewide.sweptRateBefore.toFixed(2)} to $${statewide.sweptRateAfter.toFixed(2)} per $1,000 of value`
    : '';
  const takeaway = statewide && data && !atToday ? [
    scenario === 'swept'
      ? `${sweptChange}. Local school taxes would ${rising ? 'fall' : 'rise'} by roughly as much.`
      : `${sweptChange}. Other state taxes would raise ${formatDollarsInWords(Math.abs(statewide.extraFromStateTaxes))} ${rising ? 'more' : 'less'} a year. Local school taxes would ${rising ? 'fall' : 'rise'} by ${formatDollarsInWords(Math.abs(statewide.localTaxAfter - statewide.localTaxBefore))}.`,
    scenario === 'swept' && rising
      ? `However, each town\u2019s share would change: ${count(statewide.townsPayingMore)}, mostly those with medium to high property value per student, would pay more, and ${count(statewide.townsPayingLess)} with low property value per student would pay less. The other ${statewide.townsAboutSame} would pay about the same${sameClause}.`
      : `${count(statewide.townsPayingLess)} would pay less school property tax, ${count(statewide.townsPayingMore)} more, and ${statewide.townsAboutSame} about the same${sameClause}.${stateTaxes ? ` Counting the state taxes a typical household would pay, ${statewide.householdsAheadPct.toFixed(0)}% of households would pay less overall.` : ''}`,
    ...(statewide.townsWithExcess > 0 && !model?.keepExcessSwept
      ? [`${statewide.townsSendingSwept} towns would send ${formatDollarsInWords(statewide.sweptSentToState)} of the statewide property tax they raise to the state for other towns, under the donor-town rule chosen in the assumptions.`]
      : []),
  ] : statewide && atToday ? ['This is the state’s share today, so nothing changes. Move the slider or pick a comparison to see a change.'] : [];

  const wholePercent = (value: number) => `${Math.round(value)}%`;
  const intro = comparison ? (
    <>
      New Hampshire's state government pays {comparison.lowest ? 'a smaller share of public school costs than any other state' : 'one of the smallest shares of public school costs of any state'}: {wholePercent(comparison.nh.state_share)}. The U.S. average is {wholePercent(comparison.us.state_share)} and {comparison.highest.name} is {wholePercent(comparison.highest.state_share)}.
    </>
  ) : undefined;

  return (
    <StatePage
      displayName={(
        <>
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{PAGE.displayName}</Box>
          <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>{PHONE_TITLE}</Box>
        </>
      )}
      entityName=""
      status={status === 'ready' && !result ? 'loading' : status}
      onRetry={retry}
      errorMessage="The state share figures couldn't be loaded."
      // The whole model as a live Excel workbook, starting from what the page shows
      downloadLabel="Download Full Excel Model"
      onDownload={data && model ? () => downloadShareWorkbook(data, model, {
        share,
        scenario,
        townName: town?.town.name ?? null,
        housing: home.housing,
        homeValue: Number(home.homeValue.replace(/[^0-9]/g, '')) || null,
        rent: Number(home.rent.replace(/[^0-9]/g, '')) || null,
        income: Number(home.income.replace(/[^0-9]/g, '')) || null,
        pageUrl: window.location.href,
        downloaded: new Date(),
      }) : undefined}
      intro={intro}
      takeaway={intro ? ['Choose how much the state should pay and see what it would mean for your taxes.'] : []}
      // Where New Hampshire stands: beside the intro on wide screens, under it on tablets, left off phones
      keyFigures={data ? (
        <Box sx={{ display: { xs: 'none', md: 'block' } }}>
          <NationalStrip national={data.national} target={share} />
        </Box>
      ) : undefined}
      keyFiguresBesideIntro
    >
      {data && result && presets && model && statewide && (
        <>
          {/* Wide screens: the choices in a narrow box on the left that stays in view, the results on the right */}
          <Box sx={{ display: { md: 'grid' }, gridTemplateColumns: { md: '440px minmax(0, 1fr)' }, columnGap: 4, alignItems: 'start' }}>
            <Box sx={{ position: { md: 'sticky' }, top: { md: 120 }, maxHeight: { md: 'calc(100vh - 136px)' }, overflowY: { md: 'auto' }, mb: { xs: 4, md: 0 } }}>
              <ShareControls
                share={share}
                onShare={value => update({ share: String(Math.round(value)) })}
                min={MIN_SHARE}
                max={max}
                presets={presets.presets}
                scenario={scenario}
                onScenario={next => update({ pay: next === 'mix' ? 'mix' : null })}
                sweptPct={Math.round(100 * currentSweptShare(data.baseline))}
                terms={{
                  swept: `The statewide education property tax: one rate on property in every town, $${data.baseline.swept_rate.toFixed(2)} per $1,000 of value in ${data.baseline.school_year}, raising ${formatDollarsInWords(data.baseline.swept)}. Each town keeps what it raises for its own schools, and the state counts it as state school money.`,
                  generalFund: `The state's own budget and the Education Trust Fund it backs, paid for by state taxes and fees such as the business profits, business enterprise, and meals and rooms taxes, and by Lottery and Liquor Commission profits. In ${data.baseline.school_year} it pays the rest of the state's school aid: ${formatDollarsInWords(data.baseline.adequacy_grant)} in adequacy grants and ${formatDollarsInWords(data.baseline.other_state_aid)} for building, special education and other aid.`,
                }}
                towns={towns}
                town={town?.town ?? null}
                onTown={next => update({ town: next ? String(next.town_id) : null })}
                home={home}
                onHome={setHome}
              />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              {/* Until the visitor has chosen a town, a prompt. Then: their household, their town's property taxes,
                  other taxes, and every town */}
              {!town && (
                <Box sx={{ p: { xs: 2, sm: 3 }, borderRadius: radius.card, border: `1px dashed ${color.border}`, color: 'text.secondary' }}>
                  <Typography sx={{ fontSize: '1.125rem' }}>Enter Your Information to See How Your Taxes Will Change.</Typography>
                </Box>
              )}
              {town && (
                <>
                  <YourTaxes
                    result={town}
                    statewide={statewide}
                    assumptions={model}
                    stateTaxes={stateTaxes}
                    home={home}
                  />
                  <YourPropertyTax result={town} statewide={statewide} assumptions={model} home={home} taxYear={data.baseline.tax_year} />
                  {stateTaxes && (
                    <YourStateTaxes statewide={statewide} sources={result.sources} home={home} />
                  )}

                  <Typography component="h2" sx={{ fontSize: { xs: '1.25rem', sm: '1.375rem' }, fontWeight: 500, mb: 1.5 }}>
                    Across New Hampshire, at {share}%
                  </Typography>
                  <KeyFigures takeaway={takeaway} figures={keyFigures} fullWidth />
                  <TownsChart results={result.towns.filter(r => !r.town.part_of)} statewide={statewide} selected={townId} onSelect={id => update({ town: String(id) })} stateTaxes={stateTaxes} />
                  {stateTaxes && <IncomeBurden taxes={statewide.residentTaxes} />}
                  <RevenueSources statewide={statewide} sources={result.sources} fiscalYear={data.revenue_sources[0]?.fiscal_year ?? null} stateTaxes={stateTaxes} />

                </>
              )}
            </Box>
          </Box>
        </>
      )}
    </StatePage>
  );
};

export default StateShare;
