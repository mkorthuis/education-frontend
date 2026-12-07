import { currentSweptShare, ShareAssumptions, ShareBaseline, ShareNational, SourceAssumption } from './stateShareModel';

// The state share page's starting assumptions. Every one can be changed on the page; the evidence for
// each is in `why`, shown beside it.

export type Scenario = 'swept' | 'mix';

export const SCENARIOS: { value: Scenario; label: string; shortLabel: string; description: (sweptPct: number) => string | null }[] = [
  {
    value: 'swept',
    label: 'Increase the Statewide Education Property Tax',
    shortLabel: 'Raising SWEPT Alone',
    description: () => null,
  },
  {
    value: 'mix',
    label: 'Raise State Taxes for the General Fund and SWEPT',
    shortLabel: 'Raising State Taxes and SWEPT',
    description: () => null,
  },
];

// Sources that grow only by selling more, or that can't be raised at all, are marked by their kind in the
// data; these are the defaults for each source the data lists, by its code. A source the data adds that
// isn't here is left out until it has assumptions.
const fixed = (why: string): SourceAssumption => ({ include: true, baseResponse: 0, ceilingPct: 0, channels: [], why });

// Each limit is the revenue the highest rate named in its note would bring in, once the base has shrunk (rateFor)
export const SOURCE_DEFAULTS: Record<string, SourceAssumption> = {
  bpt: {
    include: true, baseResponse: 0.3, ceilingPct: 43,
    channels: [
      { label: 'Owners', sharePct: 40, inStatePct: 20, incomeProfile: 1.6 },
      { label: 'Workers', sharePct: 35, inStatePct: 90, incomeProfile: 1.36 },
      { label: 'Landowners and Customers', sharePct: 25, inStatePct: 70, incomeProfile: 1 },
    ],
    why: 'Studies of state corporate taxes find a rate rise brings in less than its size (Su\u00e1rez Serrato and Zidar, NBER 23653); New Hampshire taxing by where sales are made argues for the low end. The limit is a 12.5% rate, above any state\u2019s corporate rate today (New Jersey\u2019s 11.5%, with its surtax) and past what any study covers. 57.6% of the tax is paid by multinational filers (NHFPI, 2023), and owners are mostly out of state. Who pays: about 40% falls on owners, 30-35% on workers and 25-30% on landowners (Su\u00e1rez Serrato and Zidar). Most owners are out of state; owners\u2019 income is concentrated at the top (the richest fifth gets about two-thirds of interest, dividend and business income), workers\u2019 follows wages, and the rest falls in between (BLS Consumer Expenditure Survey, 2023-2024).',
  },
  bet: {
    include: true, baseResponse: 0.05, ceilingPct: 93,
    channels: [
      { label: 'Workers', sharePct: 60, inStatePct: 90, incomeProfile: 1.36 },
      { label: 'Owners', sharePct: 25, inStatePct: 35, incomeProfile: 1.6 },
      { label: 'Customers', sharePct: 15, inStatePct: 70, incomeProfile: 0.53 },
    ],
    why: 'The base is mostly New Hampshire payroll, which barely moved with the 2016-2020 rate cuts (NHFPI, 2023). The limit, double today\u2019s rate at 1.1%, is past the 0.75% of 2015, the highest the state has tried, but about half the 1.9-2.3% Michigan charged on a similar value-added base until 2008. The out-of-state share is a judgment: owners and commuters who live elsewhere. Who pays: the base is mostly payroll, so workers bear most of it, in lower pay; owners and customers the rest. More of its owners are local than the profits tax\u2019s.',
  },
  meals_rooms: {
    include: true, baseResponse: 0.05, ceilingPct: 92,
    channels: [{ label: 'Diners and Guests', sharePct: 100, inStatePct: 60, incomeProfile: 0.6 }],
    why: 'Diners and hotel guests cut back about 0.6% for each 1% rise in price, and the tax is 7.8% of the price. The limit, double today\u2019s rate at 17%, is about twice Vermont\u2019s 9% and Maine\u2019s 8% on meals, though near what many cities charge on hotel rooms; restaurants near the borders would lose diners. Visitors pay 43-66% of the tax (Dean Runyan Associates for Visit NH, 2017 figures), most of them from out of state. Who pays here: residents\u2019 eating out rises with income at about 0.56 and hotel stays at about 0.83 (BLS Consumer Expenditure Survey, 2023-2024).',
  },
  tobacco: {
    include: true, baseResponse: 0.5, ceilingPct: 41,
    channels: [{ label: 'Smokers', sharePct: 100, inStatePct: 55, incomeProfile: -0.08 }],
    why: "New Hampshire's own rate changes in 2007, 2009 and 2011 show sales falling fast when the rate rises, because buyers from other states stop coming (CDC tax burden data; the 2011 cut lost revenue). The limit, double today\u2019s rate at $3.56 a pack, is about Massachusetts\u2019s $3.51 and above Vermont\u2019s $3.08 and Maine\u2019s $2.00. 26-60% of packs sold leave the state (Tax Foundation; CDC). Who pays here: tobacco spending is flat or falls as income rises: $340 a year in the lowest-income fifth of households and $267 in the highest (BLS Consumer Expenditure Survey, 2023-2024), about 2% of income at the bottom and 0.1% at the top.",
  },
  liquor: {
    include: true, baseResponse: 1, ceilingPct: 0,
    channels: [{ label: 'Buyers', sharePct: 100, inStatePct: 55, incomeProfile: 0.66 }],
    why: 'The law tells the Liquor Commission to set prices for the most profit (RSA 176:3), so a higher markup would bring in less. About half of state store sales are to out-of-state buyers, who would go elsewhere (NH Liquor Commission, 2025). Who pays here: alcohol spending rises with income at about 0.66 (BLS Consumer Expenditure Survey, 2023-2024).',
  },
  lottery: {
    include: true, baseResponse: 1, ceilingPct: 0,
    channels: [{ label: 'Players', sharePct: 100, inStatePct: 90, incomeProfile: 0.3 }],
    why: "Lotteries already keep about the share of sales that brings in the most (Grote and Matheson, 2011), and New Hampshire's sales fell 4.6% in 2024-25 (Lottery Commission). Sports betting's share is set by the DraftKings contract. Who pays here: studies uniformly find lottery spending rises much less than income, instant tickets least (Grote and Matheson, 2011).",
  },
  video_lottery: {
    include: true, baseResponse: 0.2, ceilingPct: 10,
    channels: [{ label: 'Players', sharePct: 100, inStatePct: 75, incomeProfile: 0.5 }],
    why: "Illinois casino receipts fell 0.2% for each 1% rise in its tax (Combs and others, 2016). New Hampshire reset the split in 2025 and its consultants advise no change. The largest gaming rooms are on the Massachusetts line. Who pays here: a judgment between the lottery and other entertainment spending.",
  },
  real_estate_transfer: {
    include: true, baseResponse: 0.25, ceilingPct: 68,
    channels: [{ label: 'Buyers and Sellers', sharePct: 100, inStatePct: 80, incomeProfile: 0.8 }],
    why: "Toronto's transfer tax cut sales 15% (Dachis, Duranton and Turner, 2011); for New Hampshire that's about a 0.22 base response. The limit, double today\u2019s rate at $3.00 per $100, is past the evidence; it matches the 3% Washington charges on its priciest sales (Connecticut\u2019s top rate is 2.25%). Second-home counties pay about a fifth of the tax (DRA, 2021). Who pays here: home costs rise with income at about 0.68 (BLS Consumer Expenditure Survey, 2023-2024); second homes and pricier sales push it higher.",
  },
  insurance: {
    include: true, baseResponse: 0.15, ceilingPct: 80,
    channels: [{ label: 'Policyholders', sharePct: 100, inStatePct: 90, incomeProfile: 0.4 }],
    why: 'Businesses insure themselves more as the tax rises (Ke, Petroni and Shackelford, NBER 7453), and other states\u2019 retaliatory taxes mean a rise collects less than its size. Policyholders are mostly in New Hampshire. The limit, double today\u2019s rate at 2.5%, is at the high end of what states charge; self-insurance and other states\u2019 retaliatory taxes eat into a rise. Who pays here: health and car insurance spending rises with income at about 0.4 (BLS Consumer Expenditure Survey, 2023-2024).',
  },
  communications: {
    include: true, baseResponse: 0.05, ceilingPct: 93,
    channels: [{ label: 'Customers', sharePct: 100, inStatePct: 95, incomeProfile: 0.32 }],
    why: 'Phone customers cut back about 1% for each 1% rise in price, and the tax is 6.5% of the price. The base is shrinking anyway as landlines go. The limit, double today\u2019s rate at 14%, is a judgment, far beyond anything studied. Who pays here: phone spending rises with income at about 0.32 (BLS Consumer Expenditure Survey, 2023-2024).',
  },
  utility_property: {
    include: true, baseResponse: 0.05, ceilingPct: 93,
    channels: [{ label: 'Electric Customers', sharePct: 100, inStatePct: 70, incomeProfile: 0.2 }],
    why: "Utility property can't move and the tax passes to ratepayers. About 35% of the electricity made here is used in other states (EIA, 2024). The limit, double today\u2019s rate at $13.20 per $1,000, is a judgment, far beyond anything studied. Who pays here: it reaches households through electric bills, which rise with income at about 0.2 (BLS Consumer Expenditure Survey, 2023-2024).",
  },
  beer: {
    include: true, baseResponse: 0.02, ceilingPct: 97,
    channels: [{ label: 'Drinkers', sharePct: 100, inStatePct: 75, incomeProfile: 0.66 }],
    why: "The tax is about 2.6% of beer's price. New Hampshire sells 1.6 times the U.S. amount of beer per person, about a quarter of it to people from other states (NIAAA, 2024). The limit, double today\u2019s rate at $0.60 a gallon, is a judgment, above every neighboring state\u2019s. Who pays here: alcohol spending rises with income at about 0.66 (BLS Consumer Expenditure Survey, 2023-2024).",
  },
  tobacco_settlement: fixed('Set by the 1998 settlement with tobacco companies; the state can\u2019t raise it.'),
  interest_dividends: fixed('Repealed for tax periods after December 31, 2024.'),
  court_fines: fixed('Fines and fees are set for their own purposes, not to raise revenue.'),
  securities: fixed('Fees for registering securities, not a tax.'),
  interest_earnings: fixed('Interest the state earns on its cash; it can\u2019t be raised by a rate.'),
  other: fixed('Many small fees and one-time receipts.'),
  medicaid_recoveries: fixed('Recoveries of Medicaid payments, not a tax.'),
  tax_amnesty: fixed('One-time payments in 2025-26.'),
};

export const defaultAssumptions = (baseline: ShareBaseline, targetShare: number, scenario: Scenario): ShareAssumptions => ({
  targetShare,
  sweptShare: scenario === 'swept' ? 1 : currentSweptShare(baseline),
  keepExcessSwept: true,
  distribution: 'students',
  sources: SOURCE_DEFAULTS,
  // Landlords and tenants split a property tax change, as the Institute on Taxation and Economic Policy assumes
  // (studies range from 15% to 85%); New Hampshire rentals sell for about 11 years of rent (Bean Group, 2026)
  rentPassThroughPct: 50,
  rentValueMultiple: 11,
});

/** The comparisons the share can be set to: New Hampshire today, the U.S. average, the highest state */
export interface SharePreset {
  key: string;
  label: string;
  shortLabel: string;
  value: number;
  detail: string;
}

export const sharePresets = (baseline: ShareBaseline, national: ShareNational[]): { year: number; presets: SharePreset[] } => {
  const year = Math.max(...national.map(row => row.year));
  const latest = national.filter(row => row.year === year);
  const states = latest.filter(row => row.kind === 'state' && row.code !== 'DC');
  const us = latest.find(row => row.code === 'US');
  const highest = states.reduce((top, row) => (row.state_share > top.state_share ? row : top), states[0]);
  // Whole percents, as the chart, the chips and the slider show them
  return {
    year,
    presets: [
      { key: 'today', label: 'New Hampshire Today', shortLabel: 'NH Today', value: Math.round(baseline.state_share), detail: `${baseline.school_year}, estimated` },
      ...(us ? [{ key: 'us', label: 'U.S. Average', shortLabel: 'U.S. Average', value: Math.round(us.state_share), detail: 'All states’ school revenue together' }] : []),
      ...(highest ? [{ key: 'highest', label: `Highest: ${highest.name}`, shortLabel: highest.name, value: Math.round(highest.state_share), detail: 'The highest state share' }] : []),
    ],
  };
};
