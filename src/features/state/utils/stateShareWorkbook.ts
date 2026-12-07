// The state share model as a live Excel workbook: every step of runShareModel written out as formulas, so the
// workbook recalculates when someone changes a yellow cell, and anyone can follow the arithmetic. It starts from
// what the page shows (the share, the way of paying, the town, the household and every assumption).
//
//   Your Taxes            the choices and one household's result
//   Towns                 every town, step by step; each town's extra state money equals its fall in local tax
//   Assumptions           everything else that can be set
//   State Taxes           each state tax: its limit, what it raises, its new rate, who pays it
//   Who Pays by Income    the state taxes at seven incomes
//   Statewide Check       the totals reconciled
//   Solver                statewide data and the three searches: the formula increase, the state taxes' fill
//                         level and the shape of the top incomes
//   Sources and Method    where the figures come from
//
// The searches are bisections, as in the model: each is a ladder of rows that halves its range, so the
// workbook needs no macros, Goal Seek or iterative calculation. Formulas use only functions every
// spreadsheet has, and named ranges (Towns_LocalTax, FormulaIncrease) so they read like the model.

import { trackEvent } from '@/utils/analytics';
import {
  currentSweptShare, NEW_TAX_PROFILE, ShareAssumptions, ShareModelData, SourceAssumption, STATE_TAX_GROUPS,
} from './stateShareModel';
import { INCOME_BRACKETS } from './stateShareIncidence';
import { Scenario } from './stateShareDefaults';

// ---- Cells and sheets ------------------------------------------------------------------------------------

type CellValue = string | number | null;

interface CellStyle {
  fontWeight?: 'bold';
  fontStyle?: 'italic';
  fontSize?: number;
  textColor?: string;
  backgroundColor?: string;
  format?: string;
  align?: 'left' | 'center' | 'right';
  alignVertical?: 'top' | 'center' | 'bottom';
  wrap?: boolean;
  height?: number;
  borderStyle?: string;
  borderColor?: string;
  topBorderStyle?: string;
  topBorderColor?: string;
}

type Cell = ({ value: CellValue | boolean; type?: 'Formula' | StringConstructor | NumberConstructor } & CellStyle) | null;

const BRAND = '#1976d2';
const INPUT = '#fff2cc';
const DATA_HEAD = '#757575';
const STEP_HEAD = BRAND;
const RESULT_HEAD = '#2e7d32';
const RULE = '#d9d9d9';
const MUTED = '#666666';
const TOTAL_FILL = '#eeeeee';

const DOLLARS = '$#,##0';
const SIGNED = '+$#,##0;-$#,##0;$0';
const RATE = '$0.00';
const SIGNED_RATE = '+$0.00;-$0.00;$0.00';
// Percents typed as numbers (45 for 45%), labeled "(%)": a "%" in the format reads as x100 in some apps
const PERCENT_NUMBER = '0.0';
const PERCENT = '0.0%';
const COUNT = '#,##0';
const DECIMAL = '0.000';
// The largest extra revenue a source with no limit can give: far more than any state's taxes raise
const NO_LIMIT = 1e15;

const letter = (column: number): string => {
  let n = column + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

class Sheet {
  rows: Cell[][] = [];
  validations: { sqref: string; list: string }[] = [];
  constructor(public name: string, public widths: number[], public sticky: { rows?: number; columns?: number } = {}) {}
  /** Rows and columns from 0 */
  set(row: number, column: number, cell: Cell) {
    (this.rows[row] ??= [])[column] = cell;
  }
  /** A cell's address on this sheet: B7 (relative) or $B$7 */
  at(row: number, column: number, absolute = false) {
    return absolute ? `$${letter(column)}$${row + 1}` : `${letter(column)}${row + 1}`;
  }
  /** A cell's or range's address from another sheet */
  ref(row: number, column: number, toRow = row, toColumn = column) {
    const from = `$${letter(column)}$${row + 1}`;
    const to = `$${letter(toColumn)}$${toRow + 1}`;
    return `'${this.name}'!${from}${toRow !== row || toColumn !== column ? `:${to}` : ''}`;
  }
}

class Book {
  sheets: Sheet[] = [];
  names: [string, string][] = [];
  add(sheet: Sheet) {
    this.sheets.push(sheet);
    return sheet;
  }
  /** Names a cell or range, so formulas can say FormulaIncrease rather than Solver!$C$40 */
  name(name: string, sheet: Sheet, row: number, column: number, toRow = row, toColumn = column) {
    this.names.push([name, sheet.ref(row, column, toRow, toColumn)]);
    return name;
  }
}

const text = (value: string | null, style: CellStyle = {}): Cell => ({ value, type: String, ...style });
const num = (value: number | null | undefined, style: CellStyle = {}): Cell =>
  value === null || value === undefined || Number.isNaN(value) ? (Object.keys(style).length ? { value: null, ...style } : null) : { value, type: Number, ...style };
// Stored without the leading "=", as the file format keeps formulas
const formula = (expression: string, style: CellStyle = {}): Cell => ({ value: expression, type: 'Formula', ...style });
const input = (value: number | string | null, style: CellStyle = {}): Cell => ({
  value, type: typeof value === 'number' ? Number : String, backgroundColor: INPUT, borderStyle: 'thin', borderColor: '#bf9000', ...style,
});
// Titles, headings and column headers in title case, as on the site; small words stay lowercase after the first
const MINOR = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'per', 'the', 'to', 'with']);
const titled = (value: string) => value.split(' ').map((word, i) => {
  const bare = word.replace(/^[(\u201c"]+/, '').replace(/[),:;.\u201d"]+$/, '').toLowerCase();
  return i > 0 && MINOR.has(bare) ? word : word.replace(/^([(\u201c"]*)([a-z])/, (_, lead, first) => lead + first.toUpperCase());
}).join(' ');
const heading = (value: string): Cell => text(titled(value), { fontWeight: 'bold', fontSize: 12, height: 20 });
const title = (value: string): Cell => text(titled(value), { fontWeight: 'bold', fontSize: 14, height: 22 });
const note = (value: string): Cell => text(value, { textColor: MUTED, fontStyle: 'italic' });
const head = (value: string, fill = BRAND, height = 32): Cell =>
  text(titled(value), { fontWeight: 'bold', textColor: '#ffffff', backgroundColor: fill, wrap: true, alignVertical: 'center', borderStyle: 'thin', borderColor: fill, height });

const yesNo = (value: boolean) => (value ? 'Yes' : 'No');

// ---- What the page passes in -------------------------------------------------------------------------------

export interface WorkbookChoices {
  share: number;
  scenario: Scenario;
  townName: string | null;
  housing: 'own' | 'rent';
  homeValue: number | null;
  rent: number | null;
  income: number | null;
  pageUrl: string;
  downloaded: Date;
}

const WAYS = { swept: 'Statewide property tax only', mix: 'State taxes and statewide property tax' } as const;
const DISTRIBUTIONS = { students: 'Students', localTax: 'Local school tax' } as const;
const INCOMES = [25000, 50000, 75000, 100000, 150000, 250000, 500000];
const MIDPOINTS = INCOME_BRACKETS.slice(0, -1).map(([low, high]) => (low + (high as number)) / 2);
const LADDER = 60;

/** The kind of state tax a source counts as, as the page groups them */
const groupOf = (code: string): string => {
  const named = STATE_TAX_GROUPS.find(group => group.codes?.includes(code));
  return (named ?? STATE_TAX_GROUPS.find(group => group.codes === null))!.label;
};
const NEW_TAX_LABEL = STATE_TAX_GROUPS.find(group => group.key === 'new')!.label;

// ---- The workbook ------------------------------------------------------------------------------------------

export const buildShareWorkbook = (data: ShareModelData, assumptions: ShareAssumptions, choices: WorkbookChoices): Book => {
  const book = new Book();
  const { baseline } = data;
  const towns = data.towns;
  const sources = data.revenue_sources.filter(source => assumptions.sources[source.code]);

  const yours = book.add(new Sheet('Your Taxes', [46, 36, 18, 18, 18, 60]));
  const townSheet = book.add(new Sheet('Towns', [], { rows: 5, columns: 2 }));
  const assume = book.add(new Sheet('Assumptions', [44, 18, 12, 12, 20, 9, 9, 9, 20, 9, 9, 9, 20, 9, 9, 9, 90]));
  const taxes = book.add(new Sheet('State Taxes', [30, 10, 11, 15, 12, 16, 11, 14, 14, 9, 15, 16, 15, 15, 15]));
  const who = book.add(new Sheet('Who Pays by Income', [18, 16, 16, 16, 16, 14, 14]));
  const check = book.add(new Sheet('Statewide Check', [64, 18, 18, 16, 10, 70]));
  const solver = book.add(new Sheet('Solver', [40, 18, 18, 18, 18, 18, 14]));
  const about = book.add(new Sheet('Sources and Method', [120]));

  // ---- Assumptions (the cells everything else reads) ----
  assume.set(0, 0, title('Assumptions'));
  assume.set(1, 0, note('Change any yellow cell. The site starts from these; each has its evidence in the last column.'));
  assume.set(3, 0, heading('How the money reaches towns'));
  const general: [string, string, Cell, string, string?][] = [
    ['KeepExcess', 'Towns keep SWEPT above their formula amount', input(yesNo(assumptions.keepExcessSwept)),
      'Current law (Rand v. State, 2025): a town whose statewide property tax raises more than the state’s formula says its students cost keeps the extra. No: it sends the extra to the state, as from 1999 to 2011.', 'Yes,No'],
    ['Distribution', 'The formula increase goes to towns by', input(DISTRIBUTIONS[assumptions.distribution]),
      'Students: every town’s formula amount (its cost of an adequate education and extraordinary need aid) rises by the same percent, as if the per-student rates rose. Local school tax: in proportion to each town’s local school tax.', `${DISTRIBUTIONS.students},${DISTRIBUTIONS.localTax}`],
    ['SweptPartMix', 'With state taxes, SWEPT’s part of the increase (%)', input(100 * (choices.scenario === 'mix' ? assumptions.sweptShare : currentSweptShare(baseline)), { format: PERCENT_NUMBER }),
      `Today the statewide property tax is ${(100 * currentSweptShare(baseline)).toFixed(1)}% of the state’s money for schools; the page keeps that split. Used only when Your Taxes says state taxes help.`],
    ['RentPassThrough', 'Share of a property tax change landlords pass on (%)', input(assumptions.rentPassThroughPct, { format: PERCENT_NUMBER }),
      'Landlords and tenants split a property tax change, as the Institute on Taxation and Economic Policy assumes; studies range from 15% to 85%.'],
    ['RentMultiple', 'A rental’s value, in years of rent', input(assumptions.rentValueMultiple),
      'New Hampshire rentals sell for about 11 years of rent (Bean Group, 2026).'],
    ['AboutSame', '“About the same”: a school rate change smaller than ($ per $1,000 of market value)', input(0.05, { format: RATE }),
      '$20 a year on a $400,000 home. Used to count towns paying more, less and about the same.'],
  ];
  general.forEach(([name, label, cell, why, list], i) => {
    const row = 4 + i;
    assume.set(row, 0, text(label, { wrap: true }));
    assume.set(row, 1, cell);
    assume.set(row, 16, text(why, { wrap: true, textColor: MUTED }));
    book.name(name, assume, row, 1);
    if (list) assume.validations.push({ sqref: assume.at(row, 1), list: `"${list}"` });
  });
  const keepNum = 'IF(KeepExcess="Yes",1,0)';

  const sourceHead = 4 + general.length + 2;
  assume.set(sourceHead - 1, 0, heading('State taxes: how far each can go, and who pays it'));
  ['Tax', 'Include', 'Base shrink per 1% higher rate', 'Limit (% more revenue; blank: none)'].forEach((label, i) => assume.set(sourceHead, i, head(label)));
  [1, 2, 3].forEach(n => ['Who pays (' + n + ')', 'Share %', 'Paid in NH %', 'Income profile'].forEach((label, i) => assume.set(sourceHead, 4 + (n - 1) * 4 + i, head(label))));
  assume.set(sourceHead, 16, head('Why'));
  const sourceRow = new Map<string, number>();
  sources.forEach((source, i) => {
    const a: SourceAssumption = assumptions.sources[source.code];
    const row = sourceHead + 1 + i;
    sourceRow.set(source.code, row);
    assume.set(row, 0, text(source.name));
    assume.set(row, 1, input(yesNo(a.include)));
    assume.set(row, 2, input(a.baseResponse, { format: '0.00' }));
    assume.set(row, 3, input(a.ceilingPct, { format: '0' }));
    for (let n = 0; n < 3; n += 1) {
      const channel = a.channels[n];
      const base = 4 + n * 4;
      if (channel) {
        assume.set(row, base, text(channel.label));
        assume.set(row, base + 1, input(channel.sharePct));
        assume.set(row, base + 2, input(channel.inStatePct));
        assume.set(row, base + 3, input(channel.incomeProfile, { format: '0.00' }));
      }
    }
    assume.set(row, 16, text(a.why ?? '', { wrap: true, textColor: MUTED, alignVertical: 'top' }));
    assume.validations.push({ sqref: assume.at(row, 1), list: '"Yes,No"' });
  });
  assume.set(sourceHead + sources.length + 2, 0, note('Income profile: how a household’s share of a tax grows with its income. 1 is in proportion to income, 0 the same dollars at every income, below 0 more dollars at lower incomes, above 1 more than in proportion (owners’ income).'));

  // ---- Solver: statewide data ----
  solver.set(0, 0, title('Solver'));
  solver.set(1, 0, note('Statewide figures from the data, and the three searches the model makes. Nothing here needs changing.'));
  solver.set(3, 0, heading(`Statewide school revenue, ${baseline.school_year}`));
  const baseRows: [string, string, number | null, string?][] = [
    ['Base_SWEPT', 'Statewide education property tax (SWEPT)', baseline.swept],
    ['Base_Grants', 'Adequacy grants', baseline.adequacy_grant],
    ['Base_OtherAid', 'Other state aid (building, special education, career and technical)', baseline.other_state_aid],
    ['Base_Federal', 'Federal money (without pandemic relief)', baseline.federal],
    ['Base_LocalTax', 'Local school property tax', baseline.local_education_tax],
    ['Base_LocalOther', 'Other local revenue (meals, fees, interest)', baseline.local_other],
    ['Base_Total', 'All school revenue', baseline.total],
    ['Base_SweptRate', `SWEPT rate, per $1,000 of value (tax year ${baseline.tax_year})`, baseline.swept_rate, RATE],
    ['Base_MedianRent', `The state’s median gross rent a month (Census, ${baseline.acs_release ?? 'ACS'})`, baseline.median_gross_rent],
  ];
  baseRows.forEach(([name, label, value, format], i) => {
    solver.set(4 + i, 0, text(label));
    solver.set(4 + i, 1, num(value, { format: format ?? DOLLARS }));
    book.name(name, solver, 4 + i, 1);
  });

  // ---- Towns: data ----
  const firstTown = 5;
  const lastTown = firstTown + towns.length - 1;
  const totalsRow = 4;
  type TownColumn = {
    key: string;
    header: string;
    width: number;
    section: 'id' | 'data' | 'step' | 'result';
    format?: string;
    value?: (town: (typeof towns)[number]) => CellValue;
    formula?: (r: (key: string) => string) => string;
    total?: 'sum' | 'count';
  };
  const bracketCols: TownColumn[] = INCOME_BRACKETS.map(([low, high], k) => ({
    key: `b${k + 1}`,
    header: `Households, ${high === null ? `$${low / 1000}K or more` : `$${low / 1000}K–$${high / 1000}K`}`,
    width: 11,
    section: 'data',
    format: COUNT,
    value: town => (town.income_brackets && town.income_brackets.length === INCOME_BRACKETS.length ? town.income_brackets[k] : null),
    total: 'sum',
  }));
  const townCols: TownColumn[] = [
    { key: 'id', header: 'Town ID', width: 8, section: 'id', value: t => t.town_id },
    { key: 'name', header: 'Town', width: 22, section: 'id', value: t => t.name },
    { key: 'partOf', header: 'Part of (not counted as a town)', width: 12, section: 'id', value: t => t.part_of ?? null },
    // The sum-to-zero, first
    { key: 'extra', header: 'Extra state money for its schools', width: 15, section: 'result', format: SIGNED, formula: r => `${r('stateAfter')}-${r('stateBefore')}`, total: 'sum' },
    { key: 'localFall', header: 'Local school tax falls by', width: 15, section: 'result', format: SIGNED, formula: r => `${r('localTax')}-${r('localAfter')}`, total: 'sum' },
    { key: 'surplus', header: 'SWEPT beyond all its school tax (returned or kept)', width: 15, section: 'result', format: DOLLARS, formula: r => `MAX(0,-${r('localNeeded')})`, total: 'sum' },
    { key: 'balance', header: 'Balance: extra money less tax fall less surplus (zero)', width: 15, section: 'result', format: '$#,##0.00;-$#,##0.00;$0.00', formula: r => `${r('extra')}-${r('localFall')}-${r('surplus')}`, total: 'sum' },
    { key: 'schoolChange', header: 'School property taxpayers pay (net of town and county tax returned)', width: 16, section: 'result', format: SIGNED, formula: r => `(${r('sweptAfter')}-${r('swept')})+(${r('localAfter')}-${r('localTax')})-${r('returnTown')}-${r('returnCounty')}`, total: 'sum' },
    { key: 'marketRateChange', header: 'Home school tax change, per $1,000 of market value', width: 13, section: 'result', format: SIGNED_RATE, formula: r => `${r('homeRateChange')}*${r('level')}` },
    { key: 'groupSchool', header: 'Homes’ school tax', width: 13, section: 'result', formula: r => `IF(${r('partOf')}<>"","",IF(${r('marketRateChange')}<=-AboutSame,"Pays less",IF(${r('marketRateChange')}>=AboutSame,"Pays more","About the same")))`, total: 'count' },
    { key: 'stateTaxMedian', header: 'State taxes, household at the town’s median income', width: 14, section: 'result', format: SIGNED, formula: r => `IF(N(${r('medianIncome')})>0,SUMPRODUCT(Parts_Coef*${r('medianIncome')}^Parts_Profile),"")` },
    { key: 'overall', header: 'Typical household overall, per $1,000 of market value', width: 13, section: 'result', format: SIGNED_RATE, formula: r => `${r('marketRateChange')}+IF(N(${r('medianHome')})>0,1000*N(${r('stateTaxMedian')})/${r('medianHome')},0)` },
    { key: 'groupOverall', header: 'Property and state taxes', width: 13, section: 'result', formula: r => `IF(${r('partOf')}<>"","",IF(${r('overall')}<=-AboutSame,"Pays less",IF(${r('overall')}>=AboutSame,"Pays more","About the same")))`, total: 'count' },
    { key: 'residentsStateTax', header: 'State taxes its residents pay, all households', width: 15, section: 'result', format: SIGNED, formula: r => `SUMPRODUCT(${r('b1')}:${r('b16')},Tax_BracketFactor)`, total: 'sum' },
    // Data
    { key: 'districts', header: 'School districts', width: 22, section: 'data', value: t => t.districts.join(', ') },
    { key: 'students', header: 'Resident students', width: 10, section: 'data', format: '#,##0.0', value: t => t.resident_students, total: 'sum' },
    { key: 'cae', header: 'Cost of an adequate education', width: 14, section: 'data', format: DOLLARS, value: t => t.cost_adequate_education, total: 'sum' },
    { key: 'formulaAid', header: 'Formula amount today (adequacy plus extraordinary need aid)', width: 14, section: 'data', format: DOLLARS, value: t => t.formula_aid, total: 'sum' },
    { key: 'holdHarmless', header: 'Hold-harmless grant', width: 12, section: 'data', format: DOLLARS, value: t => t.hold_harmless, total: 'sum' },
    { key: 'swept', header: 'SWEPT today', width: 13, section: 'data', format: DOLLARS, value: t => t.swept, total: 'sum' },
    { key: 'adequacyGrant', header: 'Adequacy grant today', width: 13, section: 'data', format: DOLLARS, value: t => t.adequacy_grant, total: 'sum' },
    { key: 'stateGrant', header: 'SWEPT plus grants today (DOE)', width: 13, section: 'data', format: DOLLARS, value: t => t.final_total_state_grant, total: 'sum' },
    { key: 'localTax', header: 'Local school tax today', width: 14, section: 'data', format: DOLLARS, value: t => t.local_education_tax, total: 'sum' },
    { key: 'av', header: 'Assessed value, without utilities', width: 16, section: 'data', format: DOLLARS, value: t => t.assessed_valuation, total: 'sum' },
    { key: 'avu', header: 'Assessed value, with utilities', width: 16, section: 'data', format: DOLLARS, value: t => t.assessed_valuation_with_utilities, total: 'sum' },
    { key: 'evu', header: 'Market (equalized) value, with utilities', width: 16, section: 'data', format: DOLLARS, value: t => t.equalized_valuation_with_utilities, total: 'sum' },
    { key: 'munRate', header: 'Town (municipal) rate', width: 9, section: 'data', format: RATE, value: t => t.municipal_rate },
    { key: 'countyRate', header: 'County rate', width: 9, section: 'data', format: RATE, value: t => t.county_rate },
    { key: 'localRate', header: 'Local school rate', width: 9, section: 'data', format: RATE, value: t => t.local_education_rate },
    { key: 'stateRate', header: 'Statewide school rate', width: 9, section: 'data', format: RATE, value: t => t.state_education_rate },
    { key: 'totalRate', header: 'Total rate', width: 9, section: 'data', format: RATE, value: t => t.total_rate },
    { key: 'eqRatio', header: 'Assessment level (equalization ratio, %)', width: 11, section: 'data', format: '0.0', value: t => t.equalization_ratio },
    { key: 'households', header: 'Households', width: 11, section: 'data', format: COUNT, value: t => t.households, total: 'sum' },
    { key: 'medianIncome', header: 'Median household income', width: 12, section: 'data', format: DOLLARS, value: t => t.median_household_income },
    { key: 'medianHome', header: 'Median home value', width: 12, section: 'data', format: DOLLARS, value: t => t.median_home_value },
    { key: 'medianRent', header: 'Median gross rent a month', width: 11, section: 'data', format: DOLLARS, value: t => t.median_gross_rent },
    { key: 'population', header: 'Population', width: 11, section: 'data', format: COUNT, value: t => t.population, total: 'sum' },
    { key: 'perCapita', header: 'Income per person', width: 11, section: 'data', format: DOLLARS, value: t => t.per_capita_income },
    ...bracketCols,
    // Steps
    { key: 'counted', header: 'Counted in the income distribution (1: has all 16 brackets)', width: 11, section: 'step', format: '0', formula: r => `IF(COUNT(${r('b1')}:${r('b16')})=16,1,0)` },
    { key: 'stateBefore', header: 'State money today', width: 14, section: 'step', format: DOLLARS, formula: r => `IF(ISNUMBER(${r('stateGrant')}),${r('stateGrant')},${r('swept')}+N(${r('adequacyGrant')}))`, total: 'sum' },
    { key: 'weight', header: 'Weight for the formula increase', width: 14, section: 'step', format: DOLLARS, formula: r => `IF(Distribution="${DISTRIBUTIONS.students}",N(${r('cae')}),${r('localTax')})`, total: 'sum' },
    { key: 'headroom', header: 'Headroom: most its formula amount can rise', width: 14, section: 'step', format: DOLLARS, formula: r => `MAX(0,${r('stateBefore')}+${r('localTax')}-N(${r('formulaAid')})-N(${r('holdHarmless')}))`, total: 'sum' },
    { key: 'headroomPerWeight', header: 'Headroom per dollar of weight', width: 11, section: 'step', format: DECIMAL, formula: r => `IF(${r('weight')}>0,${r('headroom')}/${r('weight')},0)` },
    { key: 'sweptAfter', header: 'SWEPT after', width: 14, section: 'step', format: DOLLARS, formula: r => `${r('swept')}*SweptScale`, total: 'sum' },
    { key: 'formulaAfter', header: 'Formula amount after', width: 14, section: 'step', format: DOLLARS, formula: r => `N(${r('formulaAid')})+IF(FormulaIncrease>=0,MIN(FormulaIncrease*${r('weight')},${r('headroom')}),MAX(FormulaIncrease*${r('weight')},-N(${r('formulaAid')})))`, total: 'sum' },
    { key: 'grant', header: 'Grant after (negative: SWEPT sent to the state)', width: 14, section: 'step', format: DOLLARS, formula: r => `IF(${keepNum}=1,MAX(0,${r('formulaAfter')}-${r('sweptAfter')}),${r('formulaAfter')}-${r('sweptAfter')})+N(${r('holdHarmless')})`, total: 'sum' },
    { key: 'sweptSent', header: 'SWEPT sent to the state', width: 12, section: 'step', format: DOLLARS, formula: r => `MAX(0,-${r('grant')})`, total: 'sum' },
    { key: 'stateAfter', header: 'State money after', width: 14, section: 'step', format: DOLLARS, formula: r => `${r('sweptAfter')}+${r('grant')}`, total: 'sum' },
    { key: 'localNeeded', header: 'Local school tax needed', width: 14, section: 'step', format: DOLLARS, formula: r => `${r('localTax')}-(${r('stateAfter')}-${r('stateBefore')})`, total: 'sum' },
    { key: 'localAfter', header: 'Local school tax after', width: 14, section: 'step', format: DOLLARS, formula: r => `IF(${r('localNeeded')}<0.5,0,${r('localNeeded')})`, total: 'sum' },
    { key: 'returnTown', header: 'Returned through a lower town tax', width: 13, section: 'step', format: DOLLARS, formula: r => `MIN(${r('surplus')},MAX(0,N(${r('munRate')})*${r('avu')}/1000))`, total: 'sum' },
    { key: 'returnCounty', header: 'Returned through a lower county tax', width: 13, section: 'step', format: DOLLARS, formula: r => `MIN(${r('surplus')}-${r('returnTown')},MAX(0,N(${r('countyRate')})*${r('avu')}/1000))`, total: 'sum' },
    { key: 'kept', header: 'Surplus the town keeps', width: 12, section: 'step', format: DOLLARS, formula: r => `${r('surplus')}-${r('returnTown')}-${r('returnCounty')}`, total: 'sum' },
    { key: 'excess', header: 'SWEPT above its formula amount', width: 13, section: 'step', format: DOLLARS, formula: r => `MAX(0,${r('sweptAfter')}-${r('formulaAfter')})`, total: 'sum' },
    { key: 'localRateChange', header: 'Local school rate change', width: 10, section: 'step', format: SIGNED_RATE, formula: r => `IF(AND(${r('localAfter')}=0,ISNUMBER(${r('localRate')})),-${r('localRate')},IF(${r('avu')}>0,1000*(${r('localAfter')}-${r('localTax')})/${r('avu')},0))` },
    { key: 'stateRateChange', header: 'Statewide school rate change', width: 10, section: 'step', format: SIGNED_RATE, formula: r => `IF(${r('av')}>0,1000*(${r('sweptAfter')}-${r('swept')})/${r('av')},0)` },
    { key: 'munRateChange', header: 'Town rate change', width: 10, section: 'step', format: SIGNED_RATE, formula: r => `IF(${r('avu')}>0,-1000*${r('returnTown')}/${r('avu')},0)` },
    { key: 'countyRateChange', header: 'County rate change', width: 10, section: 'step', format: SIGNED_RATE, formula: r => `IF(${r('avu')}>0,-1000*${r('returnCounty')}/${r('avu')},0)` },
    { key: 'homeRateChange', header: 'Rate change on homes (assessed value)', width: 10, section: 'step', format: SIGNED_RATE, formula: r => `${r('localRateChange')}+${r('stateRateChange')}+${r('munRateChange')}+${r('countyRateChange')}` },
    { key: 'level', header: 'Assessment level', width: 9, section: 'step', format: DECIMAL, formula: r => `IF(N(${r('eqRatio')})<>0,${r('eqRatio')}/100,1)` },
    { key: 'newMun', header: 'New town rate', width: 9, section: 'step', format: RATE, formula: r => `IF(ISNUMBER(${r('munRate')}),${r('munRate')}+${r('munRateChange')},"")` },
    { key: 'newCounty', header: 'New county rate', width: 9, section: 'step', format: RATE, formula: r => `IF(ISNUMBER(${r('countyRate')}),${r('countyRate')}+${r('countyRateChange')},"")` },
    { key: 'newLocal', header: 'New local school rate', width: 9, section: 'step', format: RATE, formula: r => `IF(ISNUMBER(${r('localRate')}),${r('localRate')}+${r('localRateChange')},"")` },
    { key: 'newState', header: 'New statewide school rate', width: 9, section: 'step', format: RATE, formula: r => `IF(ISNUMBER(${r('stateRate')}),${r('stateRate')}+${r('stateRateChange')},"")` },
    { key: 'newTotal', header: 'New total rate', width: 9, section: 'step', format: RATE, formula: r => `IF(ISNUMBER(${r('totalRate')}),${r('totalRate')}+${r('homeRateChange')},"")` },
    { key: 'typicalHome', header: 'Typical home, assessed (median home value at the assessment level)', width: 13, section: 'step', format: DOLLARS, formula: r => `IF(N(${r('medianHome')})>0,ROUND(${r('medianHome')}*${r('level')}/1000,0)*1000,"")` },
  ];
  const colIndex = new Map(townCols.map((column, i) => [column.key, i]));
  const townColumn = (key: string) => {
    const index = colIndex.get(key);
    if (index === undefined) throw new Error(`No town column ${key}`);
    return index;
  };
  townSheet.widths = townCols.map(column => column.width);
  townSheet.set(0, 0, title('Every town'));
  townSheet.set(1, 0, note('Grey: from the data. Blue: the model’s steps. Green: what changes. Each town’s extra state money equals the fall in its local school tax plus any SWEPT beyond all of it, so the balance column is zero. Totals are in the first row.'));
  const sectionFill = { id: BRAND, data: DATA_HEAD, step: STEP_HEAD, result: RESULT_HEAD } as const;
  townCols.forEach((column, c) => {
    townSheet.set(3, c, head(column.header, sectionFill[column.section], 75));
    book.name(`Towns_${column.key[0].toUpperCase()}${column.key.slice(1)}`, townSheet, firstTown, c, lastTown, c);
  });
  towns.forEach((town, i) => {
    const row = firstTown + i;
    const r = (key: string) => townSheet.at(row, townColumn(key));
    townCols.forEach((column, c) => {
      if (column.value) {
        const value = column.value(town);
        townSheet.set(row, c, typeof value === 'number' ? num(value, { format: column.format }) : value === null ? null : text(value));
      } else if (column.formula) {
        townSheet.set(row, c, formula(column.formula(r), { format: column.format }));
      }
    });
  });
  townCols.forEach((column, c) => {
    const range = `${townSheet.at(firstTown, c)}:${townSheet.at(lastTown, c)}`;
    const style = { fontWeight: 'bold' as const, backgroundColor: TOTAL_FILL, format: column.format };
    if (c === townColumn('name')) townSheet.set(totalsRow, c, text('All towns', style));
    else if (column.total === 'sum') townSheet.set(totalsRow, c, formula(`SUM(${range})`, style));
    else if (column.total === 'count') townSheet.set(totalsRow, c, formula(`COUNTIF(${range},"Pays less")&" less, "&COUNTIF(${range},"Pays more")&" more"`, style));
    else townSheet.set(totalsRow, c, text(null, style));
  });

  // ---- Solver: the statewide steps and the formula increase ----
  let row = 4 + baseRows.length + 1;
  solver.set(row, 0, heading('The state’s share and how it’s raised'));
  row += 1;
  const steps: [string, string, string, string][] = [
    ['StateBefore', 'State money for schools today', 'Base_SWEPT+Base_Grants+Base_OtherAid', DOLLARS],
    ['TodayShare', 'The state’s share today (%)', '100*StateBefore/Base_Total', PERCENT_NUMBER],
    ['MaxShare', 'Most the share can be: the state pays all local school tax (%)', '100*(StateBefore+Base_LocalTax)/Base_Total', PERCENT_NUMBER],
    ['ShareUsed', 'Share modeled (today’s exactly when the choice rounds to it) (%)', 'MIN(MAX(IF(ROUND(Input_Share,0)=ROUND(TodayShare,0),TodayShare,Input_Share),0),MaxShare)', PERCENT_NUMBER],
    ['ExtraStateMoney', 'Extra state money', 'ShareUsed/100*Base_Total-StateBefore', SIGNED],
    ['SweptPart', 'SWEPT’s part of the increase', `IF(Input_Way="${WAYS.swept}",1,SweptPartMix/100)`, PERCENT],
    ['StateTaxesHelp', 'State taxes help (1) or not (0)', 'IF(SweptPart<1,1,0)', '0'],
    ['SweptAfterTotal', 'SWEPT after', 'MAX(0,Base_SWEPT+SweptPart*ExtraStateMoney)', DOLLARS],
    ['SweptScale', 'SWEPT after as a multiple of today’s', 'IF(Base_SWEPT>0,SweptAfterTotal/Base_SWEPT,1)', '0.0000'],
    ['SweptRateAfter', 'SWEPT rate after, per $1,000', 'Base_SweptRate*SweptScale', RATE],
    ['GrantsTarget', 'Grants the formula must pay', 'Base_Grants+(1-SweptPart)*ExtraStateMoney', DOLLARS],
    ['MaxIncrease', 'Highest formula increase searched', 'MAX(Towns_HeadroomPerWeight,0)+1', DECIMAL],
  ];
  steps.forEach(([name, label, expression, format]) => {
    solver.set(row, 0, text(label));
    solver.set(row, 1, formula(expression, { format }));
    book.name(name, solver, row, 1);
    row += 1;
  });

  // The formula increase: the grants at a formula increase m, every town at once, as in grantAt()
  const grantsAt = (m: string) => {
    const mw = `(${m}*Towns_Weight)`;
    const up = `(${m}>=0)*(${mw}-(${mw}>Towns_Headroom)*(${mw}-Towns_Headroom))`;
    const down = `(${m}<0)*(${mw}+(${mw}<-Towns_FormulaAid)*(-Towns_FormulaAid-${mw}))`;
    const owed = `(Towns_FormulaAid+${up}+${down}-Towns_SweptAfter)`;
    return `SUMPRODUCT(${keepNum}*(${owed}>0)*${owed}+(1-${keepNum})*${owed})+SUM(Towns_HoldHarmless)`;
  };
  const ladder = (label: string, start: number, low: string, high: string, valueAt: (mid: string) => string, target: string, valueFormat: string, midFormat: string, steps_ = LADDER) => {
    solver.set(start, 0, heading(label));
    ['Step', 'Low', 'High', 'Middle', 'Value at the middle', 'Target'].forEach((h, i) => solver.set(start + 1, i, head(h)));
    for (let i = 0; i <= steps_; i += 1) {
      const r0 = start + 2 + i;
      const prev = r0 - 1;
      solver.set(r0, 0, num(i + 1));
      solver.set(r0, 1, formula(i === 0 ? low : `IF(${solver.at(prev, 4)}<${solver.at(prev, 5)},${solver.at(prev, 3)},${solver.at(prev, 1)})`, { format: midFormat }));
      solver.set(r0, 2, formula(i === 0 ? high : `IF(${solver.at(prev, 4)}<${solver.at(prev, 5)},${solver.at(prev, 2)},${solver.at(prev, 3)})`, { format: midFormat }));
      solver.set(r0, 3, formula(`(${solver.at(r0, 1)}+${solver.at(r0, 2)})/2`, { format: midFormat }));
      if (i < steps_) {
        solver.set(r0, 4, formula(valueAt(solver.at(r0, 3)), { format: valueFormat }));
        solver.set(r0, 5, formula(target, { format: valueFormat }));
      }
    }
    return start + 2 + steps_;
  };
  row += 1;
  solver.set(row, 0, heading('Results of the searches'));
  const resultsRow = row + 1;
  const searchRows = resultsRow + 6;
  const lambdaLast = ladder('Search 1: the formula increase that pays the grants (as grantAt in the model)', searchRows, '-1', 'MaxIncrease', grantsAt, 'GrantsTarget', DOLLARS, '0.000000%');
  solver.set(resultsRow, 0, text('Formula increase (every town’s formula amount rises by this, to its headroom)'));
  solver.set(resultsRow, 1, formula(solver.at(lambdaLast, 3), { format: '0.0000%' }));
  book.name('FormulaIncrease', solver, resultsRow, 1);

  // The statewide totals the state taxes start from
  const sums: [string, string, string, string][] = [
    ['GrantsAfter', 'Grants paid (towns with a positive grant)', 'SUMPRODUCT((Towns_Grant>0)*Towns_Grant)', DOLLARS],
    ['SweptSent', 'SWEPT sent to the state', 'SUM(Towns_SweptSent)', DOLLARS],
    ['NeededFromStateTaxes', 'Needed from state taxes', 'GrantsAfter-SweptSent-Base_Grants', SIGNED],
  ];
  sums.forEach(([name, label, expression, format], i) => {
    solver.set(resultsRow + 1 + i, 0, text(label));
    solver.set(resultsRow + 1 + i, 1, formula(expression, { format }));
    book.name(name, solver, resultsRow + 1 + i, 1);
  });

  // ---- State taxes: sources ----
  taxes.set(0, 0, title('State taxes'));
  taxes.set(1, 0, note('Each tax raises its share of the increase in proportion to what it raises today, up to its limit; what’s left goes to the taxes still below theirs. What none can raise takes a new tax.'));
  const taxHead = 3;
  const taxCols = ['Tax', 'Fiscal year', 'Kind', 'Revenue today', 'Rate today', 'Rate unit', 'State’s share of an increase (%)', 'Included', 'Most it can add', 'Open (1: still below its limit)', 'Extra revenue', 'New rate', 'Paid by NH residents', 'Paid outside NH', 'Outside NH (%)'];
  taxCols.forEach((label, i) => taxes.set(taxHead, i, head(label)));
  const firstSource = taxHead + 1;
  const lastSource = firstSource + sources.length - 1;
  const helperCol = 16;
  taxes.set(taxHead, helperCol, head('Revenue, if open', DATA_HEAD));
  taxes.set(taxHead, helperCol + 1, head('Limit per dollar, if open', DATA_HEAD));
  taxes.set(taxHead, helperCol + 2, head('Rate base (all it raises, before others’ shares)', DATA_HEAD));
  sources.forEach((source, i) => {
    const r0 = firstSource + i;
    const aRow = sourceRow.get(source.code)!;
    const A = (c: number) => assume.ref(aRow, c);
    const t = (c: number) => taxes.at(r0, c);
    const exported = `(100-(N(${A(5)})*N(${A(6)})+N(${A(9)})*N(${A(10)})+N(${A(13)})*N(${A(14)}))/100)`;
    taxes.set(r0, 0, text(source.name));
    taxes.set(r0, 1, num(source.fiscal_year));
    taxes.set(r0, 2, text(source.kind));
    taxes.set(r0, 3, num(source.total, { format: DOLLARS }));
    taxes.set(r0, 4, num(source.rate, { format: '0.00##' }));
    taxes.set(r0, 5, text(source.rate_unit ?? ''));
    taxes.set(r0, 6, num(source.state_share_of_increase ?? 100, { format: '0' }));
    taxes.set(r0, 7, formula(`IF(AND(${A(1)}="Yes",${t(3)}>0),1,0)`, { format: '0' }));
    taxes.set(r0, 8, formula(`MIN(IF(AND(${t(2)}="rate",${A(2)}>=1),0,${NO_LIMIT}),IF(${t(2)}="fixed",0,IF(ISNUMBER(${A(3)}),${A(3)}/100*${t(3)},${NO_LIMIT})))`, { format: DOLLARS }));
    taxes.set(r0, 9, formula(`${t(7)}*(${t(8)}>0)`, { format: '0' }));
    taxes.set(r0, 10, formula(`IF(NeededFromStateTaxes<=0,IF(AND(${t(7)}=1,SUMPRODUCT(Src_Included,Src_Total)>0),NeededFromStateTaxes*${t(3)}/SUMPRODUCT(Src_Included,Src_Total),0),IF(${t(9)}=1,MIN(FillLevel*${t(3)},${t(8)}),0))`, { format: SIGNED }));
    taxes.set(r0, 11, formula(`IF(AND(${t(2)}="rate",ISNUMBER(${t(4)}),${A(1)}="Yes"),IF(OR(${t(10)}=0,${t(helperCol + 2)}<=0),${t(4)},IF(1+${t(10)}/(${t(6)}/100)/${t(helperCol + 2)}<=0,0,${t(4)}*(1+${t(10)}/(${t(6)}/100)/${t(helperCol + 2)})^(1/(1-MIN(${A(2)},0.99))))),"")`, { format: '0.00##' }));
    taxes.set(r0, 12, formula(`${t(10)}*(1-${exported}/100)`, { format: SIGNED }));
    taxes.set(r0, 13, formula(`${t(10)}-${t(12)}`, { format: SIGNED }));
    taxes.set(r0, 14, formula(exported, { format: PERCENT_NUMBER }));
    taxes.set(r0, helperCol, formula(`IF(${t(9)}=1,${t(3)},"")`, { format: DOLLARS }));
    taxes.set(r0, helperCol + 1, formula(`IF(${t(9)}=1,${t(8)}/${t(3)},"")`, { format: DECIMAL }));
    taxes.set(r0, helperCol + 2, num(source.rate_base_total ?? source.total, { format: DOLLARS }));
  });
  book.name('Src_Total', taxes, firstSource, 3, lastSource, 3);
  book.name('Src_Included', taxes, firstSource, 7, lastSource, 7);
  book.name('Src_Max', taxes, firstSource, 8, lastSource, 8);
  book.name('Src_Open', taxes, firstSource, 9, lastSource, 9);
  book.name('Src_Extra', taxes, firstSource, 10, lastSource, 10);
  book.name('Src_Residents', taxes, firstSource, 12, lastSource, 12);
  book.name('Src_Outside', taxes, firstSource, 13, lastSource, 13);
  book.name('Src_OpenTotal', taxes, firstSource, helperCol, lastSource, helperCol);
  book.name('Src_LimitPerDollar', taxes, firstSource, helperCol + 1, lastSource, helperCol + 1);
  const newTaxRow = lastSource + 1;
  taxes.set(newTaxRow, 0, text('A new tax (what the others can’t raise)', { fontStyle: 'italic' }));
  taxes.set(newTaxRow, 10, formula('Unfunded', { format: SIGNED }));
  taxes.set(newTaxRow, 12, formula('Unfunded', { format: SIGNED }));
  taxes.set(newTaxRow, 13, num(0, { format: SIGNED }));
  const taxTotal = newTaxRow + 1;
  taxes.set(taxTotal, 0, text('All', { fontWeight: 'bold', backgroundColor: TOTAL_FILL }));
  [3, 10, 12, 13].forEach(c => taxes.set(taxTotal, c, formula(`SUM(${taxes.at(firstSource, c)}:${taxes.at(newTaxRow, c)})`, { fontWeight: 'bold', backgroundColor: TOTAL_FILL, format: c === 3 ? DOLLARS : SIGNED })));

  // Search 2: the fill level, every open tax raising level x its revenue, up to its limit
  const fillStart = lambdaLast + 3;
  const fillLast = ladder(
    'Search 2: the fill level for the state taxes (as allocateToSources in the model)',
    fillStart, '0', 'IF(COUNT(Src_OpenTotal)=0,0,MAX(MAX(NeededFromStateTaxes,0)/MIN(Src_OpenTotal),MAX(Src_LimitPerDollar)))',
    t => `SUMPRODUCT(Src_Open*((${t}*Src_Total<Src_Max)*${t}*Src_Total+(${t}*Src_Total>=Src_Max)*Src_Max))`,
    'NeededFromStateTaxes', DOLLARS, '0.000000', 80,
  );
  const fillResult = resultsRow + 1 + sums.length;
  solver.set(fillResult, 0, text('Fill level: each open tax raises this times its revenue today, to its limit'));
  solver.set(fillResult, 1, formula(solver.at(fillLast, 3), { format: '0.0000%' }));
  book.name('FillLevel', solver, fillResult, 1);
  solver.set(fillResult + 1, 0, text('A new tax: what existing taxes can’t raise'));
  solver.set(fillResult + 1, 1, formula('IF(NeededFromStateTaxes>0,MAX(0,NeededFromStateTaxes-SUM(Src_Extra)),0)', { format: DOLLARS }));
  book.name('Unfunded', solver, fillResult + 1, 1);

  // ---- Solver: households by income, statewide, and the top bracket's shape ----
  const bracketStart = fillLast + 3;
  solver.set(bracketStart, 0, heading('New Hampshire households by income (Census, every counted town)'));
  ['Bracket', 'From', 'To', 'Midpoint', 'Households'].forEach((h, i) => solver.set(bracketStart + 1, i, head(h)));
  INCOME_BRACKETS.forEach(([low, high], k) => {
    const r0 = bracketStart + 2 + k;
    solver.set(r0, 0, num(k + 1));
    solver.set(r0, 1, num(low, { format: DOLLARS }));
    solver.set(r0, 2, high === null ? text('and up') : num(high, { format: DOLLARS }));
    solver.set(r0, 3, high === null ? text('Pareto, below') : formula(`(${solver.at(r0, 1)}+${solver.at(r0, 2)})/2`, { format: DOLLARS }));
    solver.set(r0, 4, formula(`SUMPRODUCT(Towns_Counted,Towns_B${k + 1})`, { format: COUNT }));
  });
  const firstBracket = bracketStart + 2;
  book.name('Br_Mid', solver, firstBracket, 3, firstBracket + MIDPOINTS.length - 1, 3);
  book.name('Br_Lower', solver, firstBracket, 4, firstBracket + MIDPOINTS.length - 1, 4);
  book.name('Br_TopN', solver, firstBracket + MIDPOINTS.length, 4);
  const paretoStart = firstBracket + INCOME_BRACKETS.length + 1;
  const paretoRows: [string, string, string, string][] = [
    ['ParetoFloor', 'Top bracket starts at', '200000', DOLLARS],
    ['ParetoCeiling', 'Top bracket cut off at', '10000000', DOLLARS],
    ['StateIncome', 'Total income of every counted town (income per person x population)', 'SUMPRODUCT(Towns_Counted,Towns_PerCapita,Towns_Population)', DOLLARS],
    ['LowerIncome', 'Income of the brackets below $200,000 (at midpoints)', 'SUMPRODUCT(Br_Mid,Br_Lower)', DOLLARS],
    ['TopMean', 'Mean income of the top bracket (the rest, per household, kept between 1.4 and 15 times $200,000)', 'IF(Br_TopN>0,MIN(MAX((StateIncome-LowerIncome)/Br_TopN,1.4*ParetoFloor),15*ParetoFloor),1.4*ParetoFloor)', DOLLARS],
  ];
  paretoRows.forEach(([name, label, expression, format], i) => {
    solver.set(paretoStart + i, 0, text(label, { wrap: true }));
    solver.set(paretoStart + i, 1, /^\d+$/.test(expression) ? num(Number(expression), { format }) : formula(expression, { format }));
    book.name(name, solver, paretoStart + i, 1);
  });
  // E[y^k] of a Pareto with shape a, cut off at the ceiling (paretoMoment in the model)
  const pm = (a: string, k: string) =>
    `(${a}*ParetoFloor^${a}/(1-(ParetoFloor/ParetoCeiling)^${a}))*IF(ABS(${k}-${a})<1E-9,LN(ParetoCeiling/ParetoFloor),(ParetoCeiling^(${k}-${a})-ParetoFloor^(${k}-${a}))/(${k}-${a}))`;
  const shapeStart = paretoStart + paretoRows.length + 3;
  const shapeLast = ladder(
    'Search 3: the shape of the top incomes, so the top bracket’s mean is its share of the state’s income (fitShape)',
    shapeStart, '1.01', '20', a => `-${pm(a, '1')}`, '-TopMean', DOLLARS, '0.000000',
  );
  solver.set(paretoStart + paretoRows.length, 0, text('Shape of the top incomes (Pareto)'));
  solver.set(paretoStart + paretoRows.length, 1, formula(solver.at(shapeLast, 3), { format: '0.0000' }));
  book.name('ParetoShape', solver, paretoStart + paretoRows.length, 1);

  // ---- State taxes: who pays each, in parts ----
  const partsStart = taxTotal + 3;
  taxes.set(partsStart - 1, 0, heading('Who pays: each tax’s parts, spread over every New Hampshire household by income'));
  ['Tax', 'Who pays', 'Kind of tax', 'Paid by NH residents', 'Income profile', 'Sum of income^profile, every household', 'Top bracket’s mean income^profile', 'Per household: dollars per income^profile'].forEach((h, i) => taxes.set(partsStart, i, head(h)));
  const parts: { name: string; label: string; group: string; amount: string; profile: string }[] = [];
  sources.forEach((source, i) => {
    const aRow = sourceRow.get(source.code)!;
    assumptions.sources[source.code].channels.forEach((_, n) => {
      const base = 4 + n * 4;
      parts.push({
        name: source.name,
        label: `=${assume.ref(aRow, base)}`,
        group: groupOf(source.code),
        amount: `${taxes.at(firstSource + i, 10)}*${assume.ref(aRow, base + 1)}*${assume.ref(aRow, base + 2)}/10000`,
        profile: assume.ref(aRow, base + 3),
      });
    });
  });
  parts.push({ name: 'A new tax', label: 'Every household, by income', group: NEW_TAX_LABEL, amount: 'Unfunded', profile: String(NEW_TAX_PROFILE) });
  const firstPart = partsStart + 1;
  parts.forEach((part, i) => {
    const r0 = firstPart + i;
    const p = taxes.at(r0, 4);
    taxes.set(r0, 0, text(part.name));
    taxes.set(r0, 1, part.label.startsWith('=') ? formula(part.label.slice(1)) : text(part.label));
    taxes.set(r0, 2, text(part.group));
    taxes.set(r0, 3, formula(part.amount, { format: SIGNED }));
    taxes.set(r0, 4, /^-?[\d.]+$/.test(part.profile) ? num(Number(part.profile), { format: '0.00' }) : formula(part.profile, { format: '0.00' }));
    taxes.set(r0, 5, formula(`SUMPRODUCT(Br_Lower,Br_Mid^ROUND(${p},3))+Br_TopN*${pm('ParetoShape', `ROUND(${p},3)`)}`, { format: '0.000E+00' }));
    taxes.set(r0, 6, formula(pm('ParetoShape', p), { format: '0.000E+00' }));
    taxes.set(r0, 7, formula(`IF(AND(${taxes.at(r0, 5)}>0,${taxes.at(r0, 3)}<>0),${taxes.at(r0, 3)}/${taxes.at(r0, 5)},0)`, { format: '0.000E+00' }));
  });
  const lastPart = firstPart + parts.length - 1;
  book.name('Parts_Group', taxes, firstPart, 2, lastPart, 2);
  book.name('Parts_Amount', taxes, firstPart, 3, lastPart, 3);
  book.name('Parts_Profile', taxes, firstPart, 4, lastPart, 4);
  book.name('Parts_TopMoment', taxes, firstPart, 6, lastPart, 6);
  book.name('Parts_Coef', taxes, firstPart, 7, lastPart, 7);
  taxes.set(lastPart + 2, 0, note('A household with income y pays, of each part, its dollars x y^profile / the sum of income^profile over every household.'));

  // Each bracket's state taxes per household, for a town's total: SUMPRODUCT of its households by bracket
  const factorRow = shapeLast + 3;
  solver.set(factorRow, 0, text('State taxes per household, by income bracket (for each town’s residents)'));
  INCOME_BRACKETS.forEach((_, k) => {
    const expression = k < MIDPOINTS.length
      ? `SUMPRODUCT(Parts_Coef*INDEX(Br_Mid,${k + 1})^Parts_Profile)`
      : 'SUMPRODUCT(Parts_Coef*Parts_TopMoment)';
    solver.set(factorRow + 1, k, formula(expression, { format: DOLLARS }));
    solver.set(factorRow, k + (k === 0 ? 1 : 0), k === 0 ? null : null);
  });
  book.name('Tax_BracketFactor', solver, factorRow + 1, 0, factorRow + 1, INCOME_BRACKETS.length - 1);

  // ---- Your taxes ----
  const townNames = towns.filter(town => !town.part_of).map(town => town.name).sort((a, b) => a.localeCompare(b));
  const listColumn = 8;
  solver.set(3, listColumn, head('Towns to choose from'));
  townNames.forEach((name, i) => solver.set(4 + i, listColumn, text(name)));
  book.name('TownList', solver, 4, listColumn, 3 + townNames.length, listColumn);
  solver.widths[listColumn] = 24;

  yours.set(0, 0, title('What Happens When the State of New Hampshire Pays More for Schools?'));
  yours.set(1, 0, note(`The model from ${choices.pageUrl}. Change the yellow cells; everything recalculates. Downloaded ${choices.downloaded.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}.`));
  yours.set(3, 0, heading('Your choices'));
  const inputs: [string, string, Cell, string, string?][] = [
    ['Input_Share', 'The state’s share of school revenue (%)', input(choices.share, { format: PERCENT_NUMBER }), 'Today about 28%; the U.S. average 45%; Vermont 87%.'],
    ['Input_Way', 'How the state raises the money', input(WAYS[choices.scenario]), 'Statewide property tax only, or state taxes too (the split is on Assumptions).', `${WAYS.swept},${WAYS.mix}`],
    ['Input_Town', 'Your town', input(choices.townName ?? townNames[0]), 'Choose from the list.', 'TownList'],
    ['Input_Housing', 'Own or rent', input(choices.housing === 'rent' ? 'Rent' : 'Own'), '', 'Own,Rent'],
    ['Input_Home', 'Your home’s assessed value', input(choices.homeValue, { format: DOLLARS }), 'Blank: the town’s typical home (its median home value at its assessment level).'],
    ['Input_Rent', 'Your monthly rent', input(choices.rent, { format: DOLLARS }), 'Blank: the town’s median rent (the state’s where the Census has none).'],
    ['Input_Income', 'Your household income', input(choices.income, { format: DOLLARS }), 'Blank: the town’s median household income, to the nearest $1,000.'],
  ];
  inputs.forEach(([name, label, cell, hint, list], i) => {
    const r0 = 4 + i;
    yours.set(r0, 0, text(label));
    yours.set(r0, 1, cell);
    yours.set(r0, 2, note(hint));
    book.name(name, yours, r0, 1);
    if (list) yours.validations.push({ sqref: yours.at(r0, 1), list: list === 'TownList' ? 'TownList' : `"${list}"` });
  });
  const used = 4 + inputs.length + 1;
  const usedRows: [string, string, string, string][] = [
    ['TownRow', 'Your town’s row on Towns', 'MATCH(Input_Town,Towns_Name,0)', '0'],
    ['HomeUsed', 'Assessed value used', 'IF(ISNUMBER(Input_Home),Input_Home,N(INDEX(Towns_TypicalHome,TownRow)))', DOLLARS],
    ['RentUsed', 'Rent used', 'IF(ISNUMBER(Input_Rent),Input_Rent,IF(N(INDEX(Towns_MedianRent,TownRow))>0,INDEX(Towns_MedianRent,TownRow),Base_MedianRent))', DOLLARS],
    ['IncomeUsed', 'Income used', 'IF(ISNUMBER(Input_Income),Input_Income,ROUND(N(INDEX(Towns_MedianIncome,TownRow))/1000,0)*1000)', DOLLARS],
    ['Renting', 'Renting (1) or owning (0)', 'IF(Input_Housing="Rent",1,0)', '0'],
  ];
  usedRows.forEach(([name, label, expression, format], i) => {
    yours.set(used + i, 0, text(label, { textColor: MUTED }));
    yours.set(used + i, 1, formula(expression, { format, textColor: MUTED }));
    book.name(name, yours, used + i, 1);
  });

  const T = (key: string) => `INDEX(Towns_${key[0].toUpperCase()}${key.slice(1)},TownRow)`;
  const line = (before: string, after: string) => `ROUND(HomeUsed*(N(${T(after)})-N(${T(before)}))/1000,0)`;
  const groupShare = (group: string) => `IF(AND(StateTaxesHelp=1,IncomeUsed>0),ROUND(SUMPRODUCT((Parts_Group="${group}")*Parts_Coef*IncomeUsed^Parts_Profile),0),0)`;
  const res = used + usedRows.length + 1;
  yours.set(res, 0, heading('You pay, a year'));
  yours.set(res, 1, text('Change', { fontWeight: 'bold', align: 'right' }));
  const waterfall: [string, string][] = [
    ['Local School Property Tax', `IF(Renting=1,0,${line('localRate', 'newLocal')})`],
    ['Statewide School Property Tax', `IF(Renting=1,0,${line('stateRate', 'newState')})`],
    ['Town and County Tax (SWEPT returned)', `IF(Renting=1,0,${line('munRate', 'newMun')}+${line('countyRate', 'newCounty')})`],
    ['Rent (if renting)', `IF(Renting=1,ROUND(RentUsed*12*RentMultiple*${T('marketRateChange')}/1000*RentPassThrough/100,0),0)`],
    ...STATE_TAX_GROUPS.map(group => [group.label, groupShare(group.label)] as [string, string]),
  ];
  waterfall.forEach(([label, expression], i) => {
    yours.set(res + 1 + i, 0, text(label));
    yours.set(res + 1 + i, 1, formula(expression, { format: SIGNED }));
  });
  const overallRow = res + 1 + waterfall.length;
  yours.set(overallRow, 0, text('Overall', { fontWeight: 'bold', topBorderStyle: 'thin', topBorderColor: '#999999' }));
  yours.set(overallRow, 1, formula(`SUM(${yours.at(res + 1, 1)}:${yours.at(overallRow - 1, 1)})`, { format: SIGNED, fontWeight: 'bold', topBorderStyle: 'thin', topBorderColor: '#999999' }));
  yours.set(overallRow, 2, formula(`IF(ABS(${yours.at(overallRow, 1)})<5,"About the same",IF(${yours.at(overallRow, 1)}<0,"You pay less","You pay more"))`, { fontWeight: 'bold' }));
  book.name('YouPay', yours, overallRow, 1);

  const detail = overallRow + 2;
  yours.set(detail, 0, heading('Property tax details'));
  ['Rate per $1,000 of assessed value', 'Today', 'New', 'Your taxes, new', 'Change'].forEach((h, i) => yours.set(detail + 1, i, head(h)));
  const rateLines: [string, string, string][] = [
    ['Town (municipal)', 'munRate', 'newMun'],
    ['County', 'countyRate', 'newCounty'],
    ['Local school', 'localRate', 'newLocal'],
    ['Statewide school', 'stateRate', 'newState'],
  ];
  rateLines.forEach(([label, before, after], i) => {
    const r0 = detail + 2 + i;
    yours.set(r0, 0, text(label));
    yours.set(r0, 1, formula(`N(${T(before)})`, { format: RATE }));
    yours.set(r0, 2, formula(`N(${T(after)})`, { format: RATE }));
    yours.set(r0, 3, formula(`ROUND(HomeUsed*${yours.at(r0, 2)}/1000,0)`, { format: DOLLARS }));
    yours.set(r0, 4, formula(`${yours.at(r0, 3)}-ROUND(HomeUsed*${yours.at(r0, 1)}/1000,0)`, { format: SIGNED }));
  });
  const rateTotal = detail + 2 + rateLines.length;
  yours.set(rateTotal, 0, text('Total', { fontWeight: 'bold' }));
  [1, 2, 3, 4].forEach(c => yours.set(rateTotal, c, formula(`SUM(${yours.at(detail + 2, c)}:${yours.at(rateTotal - 1, c)})`, { fontWeight: 'bold', format: c < 3 ? RATE : c === 3 ? DOLLARS : SIGNED })));

  const state = rateTotal + 2;
  yours.set(state, 0, heading('Across New Hampshire'));
  const statewideRows: [string, string, string, string?][] = [
    ['State would pay', 'StateBefore+ExtraStateMoney', DOLLARS, 'StateBefore'],
    ['Local school property tax would cover', 'SUM(Towns_LocalAfter)', DOLLARS, 'Base_LocalTax'],
    ['Statewide education property tax, per $1,000 of value', 'SweptRateAfter', RATE, 'Base_SweptRate'],
    ['Other state taxes would raise, a year more', 'StateTaxesHelp*NeededFromStateTaxes', SIGNED],
    ['  of it, a new tax', 'StateTaxesHelp*Unfunded', DOLLARS],
    ['Towns paying less (property and state taxes)', 'COUNTIF(Towns_GroupOverall,"Pays less")', COUNT],
    ['  their share of households', 'SUMIF(Towns_GroupOverall,"Pays less",Towns_Households)/SUM(Towns_Households)', PERCENT],
    ['Towns paying more (property and state taxes)', 'COUNTIF(Towns_GroupOverall,"Pays more")', COUNT],
    ['  their share of households', 'SUMIF(Towns_GroupOverall,"Pays more",Towns_Households)/SUM(Towns_Households)', PERCENT],
    ['Towns whose homes pay a lower school tax rate', 'COUNTIF(Towns_GroupSchool,"Pays less")', COUNT],
    ['Towns whose homes pay a higher school tax rate', 'COUNTIF(Towns_GroupSchool,"Pays more")', COUNT],
  ];
  ['', 'New', 'Today', 'Change'].forEach((h, i) => yours.set(state + 1, i, head(h)));
  statewideRows.forEach(([label, expression, format, today], i) => {
    const r0 = state + 2 + i;
    yours.set(r0, 0, text(label));
    yours.set(r0, 1, formula(expression, { format }));
    if (today) {
      yours.set(r0, 2, formula(today, { format }));
      yours.set(r0, 3, formula(`IF(${yours.at(r0, 2)}<>0,${yours.at(r0, 1)}/${yours.at(r0, 2)}-1,0)`, { format: '+0%;-0%;0%' }));
    }
  });

  // ---- Who pays by income ----
  who.set(0, 0, title('Who would pay the higher state taxes'));
  who.set(1, 0, note('What a New Hampshire household would pay a year, by its income. Each tax is spread over households by the income profiles on Assumptions.'));
  const groups = STATE_TAX_GROUPS.map(group => group.label);
  ['Household income', ...groups, 'All', 'Share of income'].forEach((h, i) => who.set(3, i, head(h)));
  INCOMES.forEach((income, i) => {
    const r0 = 4 + i;
    who.set(r0, 0, num(income, { format: DOLLARS }));
    groups.forEach((group, g) => who.set(r0, 1 + g, formula(`StateTaxesHelp*SUMPRODUCT((Parts_Group="${group}")*Parts_Coef*${who.at(r0, 0)}^Parts_Profile)`, { format: SIGNED })));
    who.set(r0, 1 + groups.length, formula(`SUM(${who.at(r0, 1)}:${who.at(r0, groups.length)})`, { format: SIGNED, fontWeight: 'bold' }));
    who.set(r0, 2 + groups.length, formula(`${who.at(r0, 1 + groups.length)}/${who.at(r0, 0)}`, { format: '0.00%' }));
  });
  who.set(4 + INCOMES.length + 1, 0, note('Zero when the state raises the money by the statewide property tax alone.'));

  // ---- Statewide check ----
  check.set(0, 0, title('Statewide check'));
  check.set(1, 0, note('Each line should match the one it’s checked against, to the dollar. OK when it does.'));
  ['', 'Amount', 'Checked against', 'Difference', '', 'What it shows'].forEach((h, i) => check.set(3, i, head(h)));
  const checks: [string, string, string | null, string][] = [
    ['Extra state money (the share chosen, less today’s)', 'ExtraStateMoney', null, 'The state’s money for schools rises by this, from SWEPT and state taxes.'],
    ['  from a higher SWEPT', 'SweptAfterTotal-Base_SWEPT', null, ''],
    ['  from state taxes (grants paid less SWEPT sent to the state, over today’s grants)', 'NeededFromStateTaxes', null, ''],
    ['Extra state money reaching towns (Towns)', 'SUM(Towns_Extra)', 'SweptAfterTotal-Base_SWEPT+NeededFromStateTaxes', 'Every dollar raised reaches a town’s schools.'],
    ['Towns’ local school tax falls by', 'SUM(Towns_LocalFall)', null, ''],
    ['  plus SWEPT beyond all a town’s school tax', 'SUM(Towns_Surplus)', null, ''],
    ['Fall in local tax plus surplus', 'SUM(Towns_LocalFall)+SUM(Towns_Surplus)', 'SUM(Towns_Extra)', 'Zero sum: the state’s extra money replaces local school tax, dollar for dollar.'],
    ['Largest balance in any one town', 'MAX(MAX(Towns_Balance),-MIN(Towns_Balance))', '0', 'Under 50 cents: a town whose local tax would be less than that pays none.'],
    ['State taxes: each tax’s extra revenue, plus a new tax', 'SUM(Src_Extra)+Unfunded', 'NeededFromStateTaxes', 'The state taxes raise what the grants need.'],
    ['Paid by NH residents plus paid outside NH', 'SUM(Src_Residents)+Unfunded+SUM(Src_Outside)', 'SUM(Src_Extra)+Unfunded', 'Who pays adds up to what’s raised.'],
    ['State taxes residents pay, every town added up', 'SUM(Towns_ResidentsStateTax)', 'SUM(Parts_Amount)', 'Spread over households, the residents’ part adds back up.'],
    ['Change in school property taxes, all towns (net of town and county tax returned)', 'SUM(Towns_SchoolChange)', '-NeededFromStateTaxes+SUM(Towns_Kept)', 'Property taxpayers pay less by what the state taxes raise; SWEPT a town can’t return is the only other change.'],
    ['Local school tax after', 'SUM(Towns_LocalAfter)', 'Base_LocalTax-SUM(Towns_LocalFall)', ''],
  ];
  checks.forEach(([label, amount, against, why], i) => {
    const r0 = 4 + i;
    check.set(r0, 0, text(label));
    check.set(r0, 1, formula(amount, { format: SIGNED }));
    if (against !== null) {
      check.set(r0, 2, formula(against, { format: SIGNED }));
      check.set(r0, 3, formula(`${check.at(r0, 1)}-${check.at(r0, 2)}`, { format: '$#,##0.00;-$#,##0.00;$0.00' }));
      check.set(r0, 4, formula(`IF(ABS(${check.at(r0, 3)})<1,"OK","Check")`, { fontWeight: 'bold', textColor: RESULT_HEAD }));
    }
    check.set(r0, 5, text(why, { wrap: true, textColor: MUTED }));
  });

  // ---- Sources and method ----
  about.set(0, 0, title('Sources and method'));
  const paragraphs = [
    `From NH Education Facts, ${choices.pageUrl}, downloaded ${choices.downloaded.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}. The workbook is the page’s model written out as formulas: change the yellow cells on Your Taxes and Assumptions and everything recalculates.`,
    'WHAT IT HOLDS FIXED. Total school revenue (each student costs the same), federal money, and districts’ other local revenue. So every extra dollar the state pays is a dollar less of local school property tax, statewide. The state’s other aid (building, special education, career and technical education) stays the same.',
    'HOW THE MONEY IS RAISED. The statewide education property tax (SWEPT) counts as state money, as the Census Bureau counts it. The increase comes from a higher SWEPT rate, the same in every town, and, if chosen, from the state’s General Fund and Education Trust Fund taxes; Assumptions sets the split.',
    'HOW TOWNS GET IT. Each town’s adequacy formula amount rises by the same percent (Solver, search 1), up to the point where the state pays its whole school tax. Its grant is its formula amount less its SWEPT, plus any hold-harmless grant. Under current law a town whose SWEPT is more than its formula amount keeps the extra, and it replaces local school tax. Where SWEPT alone would raise more than everything its schools now get from property tax, the town is assumed to return the rest to its taxpayers by lowering its town tax, then its county tax.',
    'STATE TAXES. Each tax raises its part in proportion to what it raises today, up to its limit (Solver, search 2); a tax’s base shrinks as its rate rises, by the base response on Assumptions, so its new rate is today’s times (1 + extra / revenue) ^ (1 / (1 - base response)). What no existing tax can raise takes a new tax, charged to households in proportion to income.',
    'WHO PAYS. Each tax is split into the people who end up paying it (owners, workers, customers, visitors) and the share of each in New Hampshire. Residents’ part is spread over every household by income: a household with income y pays a part’s dollars x y^profile over the same sum for every household. Households are counted from the Census’s 16 income brackets in each town; the top bracket ($200,000 and up) is a Pareto distribution fitted so that the state’s total income adds up (Solver, search 3).',
    'HOMES AND RENTS. A home’s change is its assessed value times the change in each rate. A renter’s is the change in the school rate on market value, times the rental’s value (years of rent on Assumptions), times the share landlords pass on.',
    `DATA. School revenue, aid, SWEPT and local school tax: New Hampshire Department of Education (DOE-25 and adequacy aid, ${baseline.school_year}). Tax rates, assessed and equalized values: New Hampshire Department of Revenue Administration (tax year ${baseline.tax_year}; SWEPT is levied on tax year ${baseline.swept_base_tax_year} values without utilities). Households, incomes, home values and rents: U.S. Census Bureau, American Community Survey ${baseline.acs_release ?? ''} 5-year estimates. State revenue by source: New Hampshire Department of Administrative Services and the Legislative Budget Assistant. How spending rises with income: Bureau of Labor Statistics Consumer Expenditure Survey, 2023-2024. Each tax’s evidence is on Assumptions.`,
    'SHEETS. Your Taxes: the choices and one household. Towns: every town, step by step, with totals in the first row. Assumptions: everything else that can be set. State Taxes: each tax’s limit, extra revenue, new rate and who pays. Who Pays by Income: the state taxes at seven incomes. Statewide Check: the totals reconciled. Solver: statewide data and the three searches (each a ladder of halvings, as in the model; no macros or Goal Seek). Formulas use named ranges, listed in Formulas > Name Manager.',
    'WHAT IT DOESN’T SHOW. Who would decide, or how a law would phase a change in. People or businesses who might move because of a tax change, apart from each tax’s base shrinking as the assumptions set.',
  ];
  paragraphs.forEach((paragraph, i) => about.set(2 + i, 0, text(paragraph, { wrap: true, alignVertical: 'top', height: 15 * Math.max(1, Math.ceil(paragraph.length / 110)) })));

  return book;
};

// ---- Writing the file ----------------------------------------------------------------------------------------

/** The sheets as write-excel-file takes them: every row padded to the same length, empty cells as null */
const sheetData = (sheet: Sheet) => {
  // Array.from, not map: the rows array has gaps where no cell was set
  const width = Math.max(sheet.widths.length, ...Array.from(sheet.rows, row => row?.length ?? 0));
  return Array.from({ length: sheet.rows.length }, (_, r) => Array.from({ length: width }, (_, c) => {
    const cell = sheet.rows[r]?.[c] ?? null;
    if (cell === null || (cell.value !== null && cell.value !== undefined && cell.value !== '')) return cell;
    // An empty cell keeps its fill and borders, but a number format only goes on a value
    const { format: _format, type: _type, ...style } = cell;
    return { ...style, value: null };
  }));
};

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Named ranges, recalculation when opened, and dropdown lists: what write-excel-file doesn't write itself */
const workbookFeature = (book: Book, utility: typeof import('write-excel-file/utility')) => ({
  files: {
    transform: {
      'xl/workbook.xml': {
        transformElementAttributes: (tagName: string, attributes: Record<string, string | number>) =>
          (tagName === 'calcPr' ? { ...attributes, fullCalcOnLoad: 1 } : attributes),
        transform: (xml: string) => {
          const markup = `<definedNames>${book.names.map(([name, ref]) => `<definedName name="${name}">${escapeXml(ref)}</definedName>`).join('')}</definedNames>`;
          const existing = utility.findElement(xml, 'definedNames');
          if (existing) return utility.replaceElement(xml, existing, markup);
          return utility.insertElementMarkupAccordingToOrderOfSiblings(xml, markup, utility.getOrderOfSiblings('xl/workbook.xml', 'workbook') ?? [], 'workbook');
        },
      },
      'xl/worksheets/sheet{id}.xml': {
        transform: (xml: string, _options: unknown, { sheetIndex }: { sheetIndex: number }) => {
          const validations = book.sheets[sheetIndex]?.validations ?? [];
          if (validations.length === 0) return xml;
          const markup = `<dataValidations count="${validations.length}">${validations.map(v =>
            `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${v.sqref}"><formula1>${escapeXml(v.list)}</formula1></dataValidation>`).join('')}</dataValidations>`;
          return utility.insertElementMarkupAccordingToOrderOfSiblings(xml, markup, utility.getOrderOfSiblings('xl/worksheets/sheet{id}.xml', 'worksheet') ?? [], 'worksheet');
        },
      },
    },
  },
});

export const workbookSheets = (book: Book) => book.sheets.map(sheet => ({
  sheet: sheet.name,
  data: sheetData(sheet),
  columns: sheet.widths.map(width => ({ width: width || 12 })),
  showGridLines: false,
  ...(sheet.sticky.rows ? { stickyRowsCount: sheet.sticky.rows } : {}),
  ...(sheet.sticky.columns ? { stickyColumnsCount: sheet.sticky.columns } : {}),
}));

export const workbookOptions = (book: Book, utility: typeof import('write-excel-file/utility')) => ({
  fontFamily: 'Calibri',
  fontSize: 11,
  features: [workbookFeature(book, utility)],
});

/** Builds the workbook from what the page shows and saves it */
export const downloadShareWorkbook = async (data: ShareModelData, assumptions: ShareAssumptions, choices: WorkbookChoices) => {
  const fileName = 'nh-state-share-model.xlsx';
  trackEvent('file_download', { file_name: fileName, file_extension: 'xlsx', page_path: window.location.pathname });
  const [{ default: writeExcelFile }, utility] = await Promise.all([import('write-excel-file/browser'), import('write-excel-file/utility')]);
  const book = buildShareWorkbook(data, assumptions, choices);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await writeExcelFile(workbookSheets(book) as any, workbookOptions(book, utility) as any).toFile(fileName);
};
