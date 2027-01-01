import { listNames } from '@/features/district/utils/labels';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';

// What changed in ten years, in numbers and in a few plain sentences that hold for any town: its bill can be up or
// down, its schools can have more students or fewer, and each reason is said only where the town's figures show it.

/** A figure ten years apart */
export interface ThenNow {
  then: number;
  now: number;
}

/** How much `now` is above `then`: 0.34 is 34% more. Null from nothing */
export const change = ({ then, now }: ThenNow): number | null => (then > 0 ? now / then - 1 : null);

/** The same after inflation */
export const realChange = ({ then, now }: ThenNow, thenYear: number, nowYear: number): number | null =>
  change({ then: calculateInflationAdjustedAmount(then, thenYear, nowYear), now });

const percent = (value: number) => `${Math.round(Math.abs(100 * value))}%`;

// Smaller changes than these are "about the same"
const FLAT = 0.02;
const FLAT_BILL = 0.01;

/** "$373K", "$1.2M" */
export const compactDollars = (dollars: number): string =>
  (Math.abs(dollars) >= 999500 ? `$${(dollars / 1e6).toFixed(1)}M` : `$${Math.round(dollars / 1000)}K`);

interface SchoolStory {
  town: string;
  /** Ten years before, as the page labels it: "15/16" */
  since: string;
  /** Public school students living in the town */
  students: ThenNow | null;
  /** Cost per student, after inflation; null where the town's taxes go to two districts */
  cost: ThenNow | null;
  /** Property tax's share of the schools' budget, 0 to 100 */
  taxShare: ThenNow | null;
  /** State and federal money, in dollars */
  aid: ThenNow | null;
}

/** "Conway has fewer students, but each one costs more. With less state and federal aid, property taxes now cover 62% of the schools' budget, up from 49%." */
export const schoolStory = ({ town, since, students, cost, taxShare, aid }: SchoolStory): string => {
  const sentences: string[] = [];
  const pupils = students && change(students);
  const each = cost && change(cost);
  if (pupils !== null) {
    const count = pupils < -FLAT ? 'fewer students' : pupils > FLAT ? 'more students' : `about as many students as in ${since}`;
    const costs = each === null ? null : each > FLAT ? 'costs more' : each < -FLAT ? 'costs less after inflation' : 'costs about the same after inflation';
    if (costs === null) sentences.push(`${town} has ${count}${Math.abs(pupils) > FLAT ? ` than in ${since}` : ''}.`);
    // "but" where the two pull apart
    else sentences.push(`${town} has ${count}, ${pupils <= FLAT && each! > FLAT ? 'but' : 'and'} each one ${costs}.`);
  }
  if (taxShare) {
    const [then, now] = [Math.round(taxShare.then), Math.round(taxShare.now)];
    const lessAid = aid !== null && (change(aid) ?? 0) < -FLAT;
    if (now - then >= 2) sentences.push(`${lessAid ? 'With less state and federal aid, property' : 'Property'} taxes now cover ${now}% of the schools' budget, up from ${then}%.`);
    else if (then - now >= 2) sentences.push(`Property taxes now cover ${now}% of the schools' budget, down from ${then}%.`);
    else sentences.push(`Property taxes cover ${now}% of the schools' budget, about the same as in ${since}.`);
  }
  return sentences.join(' ');
};

interface SchoolTaxStory {
  town: string;
  /** The earlier bill's tax year */
  since: number;
  /** The home's school taxes, after inflation */
  taxes: ThenNow;
  /** All the school taxes the town raises, after inflation; null if they can't be had */
  raised: ThenNow | null;
  /** How much more property the town has to tax, beyond revaluations: 0.14 is 14% more */
  added: number | null;
  /** Whether property taxes cover more of the schools' budget than they did */
  schoolsRelyMore: boolean;
}

/**
 * "Even so, we estimate your school taxes are 3% lower than in 2016 after inflation. Conway has about 14% more property to tax, so
 * the cost is spread wider." An estimate, since it takes the home's value to have changed as much as the town's did.
 */
export const schoolTaxStory = ({ town, since, taxes, raised, added, schoolsRelyMore }: SchoolTaxStory): string | null => {
  const changed = change(taxes);
  if (changed === null) return null;
  const more = added !== null && added >= FLAT ? percent(added) : null;
  const total = raised && change(raised);
  if (Math.abs(changed) < FLAT_BILL) return `We estimate your school taxes are about the same as in ${since} after inflation.`;
  if (changed < 0) {
    const reason = total !== null && total < -FLAT_BILL
      ? ` The school taxes ${town} raises have grown less than prices${more ? `, and it has about ${more} more property to tax` : ''}.`
      : more ? ` ${town} has about ${more} more property to tax, so the cost is spread wider.` : '';
    return `${schoolsRelyMore ? 'Even so, we' : 'We'} estimate your school taxes are ${percent(changed)} lower than in ${since} after inflation.${reason}`;
  }
  const reason = total !== null && total > FLAT_BILL
    ? ` The school taxes ${town} raises have grown faster than prices${more ? `, even with about ${more} more property to share them` : ''}.`
    : '';
  return `We estimate your school taxes are ${percent(changed)} higher than in ${since} after inflation.${reason}`;
};

/**
 * A town's schools beside the state's: "Conway's cost per student is 19% higher than the state average. Property taxes cover 62% of
 * the schools' budget, compared with 72% statewide." Each part is said where both figures are in; the shares are 0 to 100.
 */
export const schoolsVsState = (town: string, { cost, taxShare }: { cost: { own: number; state: number } | null; taxShare: { own: number; state: number } | null }): string => {
  const sentences: string[] = [];
  const by = cost && change({ then: cost.state, now: cost.own });
  if (by !== null) sentences.push(`${town}'s cost per student is ${Math.abs(by) < FLAT ? 'about the same as' : `${percent(by)} ${by > 0 ? 'higher' : 'lower'} than`} the state average.`);
  if (taxShare) {
    const [own, state] = [Math.round(taxShare.own), Math.round(taxShare.state)];
    sentences.push(`Property taxes cover ${own}% of the schools' budget, ${Math.abs(own - state) < 2 ? 'about the same as' : `compared with ${state}%`} statewide.`);
  }
  return sentences.join(' ');
};

/** A district's money from neither taxes nor the state and federal governments, in dollars */
interface OtherMoney {
  other: number;
  tuition: number;
  tuition_from_districts: number;
  meal_sales: number;
  interest: number;
  gifts: number;
}

/**
 * What "tuition and other" is for one district, from its own report: "Mostly tuition from other districts for students they
 * send to Milan (66%). The rest includes interest (10%), school meal sales (8%) and gifts (8%)."
 */
export const otherMoney = (money: OtherMoney, district: string): string => {
  if (money.other <= 0) return 'Tuition, school meal sales, interest and gifts.';
  const parts = [
    { name: `tuition from other districts for students they send to ${district}`, dollars: money.tuition_from_districts },
    { name: 'tuition from families and others', dollars: money.tuition - money.tuition_from_districts },
    { name: 'school meal sales', dollars: money.meal_sales },
    { name: 'interest', dollars: money.interest },
    { name: 'gifts', dollars: money.gifts },
  ]
    .map(({ name, dollars }) => ({ name, share: Math.round((100 * dollars) / money.other) }))
    .filter(part => part.share >= 5)
    .sort((a, b) => b.share - a.share);
  const list = (some: typeof parts) => listNames(some.map(part => `${part.name} (${part.share}%)`));
  if (!parts.length) return 'Fees, rent, refunds and other small sources.';
  if (parts[0].share > 50) return `Mostly ${list(parts.slice(0, 1))}.${parts.length > 1 ? ` The rest includes ${list(parts.slice(1))}.` : ''}`;
  return `Includes ${list(parts)}.`;
};

/**
 * Why a home's school taxes differ from a similar one's at the state average, up to "than for a similar home at the state average":
 * "Homes in Jackson are worth more than average, but the school tax rate is 61% lower, so your school taxes are 50% lower". Each is
 * this home's over the other's, less one: 0.27 is 27% more. The rate is the schools' part of the tax rate, at market value, so
 * the first two multiply to the third. `value` is null where the other home is the same one.
 */
export const schoolTaxReason = (town: string, { value, rate, taxes }: { value: number | null; rate: number; taxes: number }): string => {
  const side = (by: number) => (Math.abs(by) < FLAT ? 0 : Math.sign(by));
  const than = (by: number) => (side(by) === 0 ? null : `${percent(by)} ${by > 0 ? 'higher' : 'lower'}`);
  const taxed = than(rate) ?? 'about average';
  const end = `so your school taxes are ${than(taxes) ? `${than(taxes)} than` : 'about the same as'}`;
  if (value === null) return `In ${town}, the school tax rate is ${taxed}, ${end}`;
  const worth = ['less than average', 'about the average', 'more than average'][side(value) + 1];
  const opposed = side(value) * side(rate) < 0;
  // Where the two pull apart, the one that decides the taxes comes last
  if (opposed && side(taxes) === side(value)) return `The school tax rate in ${town} is ${taxed}, but homes are worth ${worth}, ${end}`;
  const joined = opposed ? ', but' : side(value) === side(rate) ? ' and' : ', and';
  return `Homes in ${town} are worth ${worth}${joined} the school tax rate is ${taxed}, ${end}`;
};
