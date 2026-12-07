import { describe, expect, it } from 'vitest';
import { buildShareWorkbook } from './stateShareWorkbook';
import { ShareAssumptions, ShareModelData, ShareTown } from './stateShareModel';

// Two towns and two state taxes: enough to write every sheet. The workbook's arithmetic is checked against
// runShareModel by opening it in Excel; these tests check that it's put together right.
const town = (id: number, name: string, parts: Partial<ShareTown> = {}): ShareTown => ({
  town_id: id, name, districts: [name], resident_students: 100, cost_adequate_education: 1e6, formula_aid: 1e6,
  hold_harmless: 0, swept: 1e6, adequacy_grant: 0, final_total_state_grant: 1e6, swept_base: 1e9, local_education_tax: 2e6,
  assessed_valuation: 1e9, assessed_valuation_with_utilities: 1e9, equalized_valuation: 1e9,
  equalized_valuation_with_utilities: 1e9, municipal_rate: 5, county_rate: 1, local_education_rate: 2,
  state_education_rate: 1, total_rate: 9, equalization_ratio: 100, population: 10000, households: 4000,
  per_capita_income: 50000, median_household_income: 90000, median_home_value: 400000, owner_occupied_pct: 70,
  seasonal_pct: 5, median_gross_rent: 1500, income_brackets: Array.from({ length: 16 }, () => 250), acs_release: '2020-2024',
  ...parts,
});

const data: ShareModelData = {
  baseline: {
    fiscal_year: 2026, school_year: '2025-26', tax_year: 2025, swept: 2e6, swept_rate: 1, swept_base_tax_year: 2023,
    swept_base: 2e9, adequacy_grant: 0, other_state_aid: 0.5e6, other_state_aid_year: 2025, federal: 1e6,
    federal_year: 2025, federal_relief_left_out: 0, local_education_tax: 4e6, local_other: 0.5e6, local_other_year: 2025,
    total: 8e6, state_share: 31, median_gross_rent: 1400, acs_release: '2020-2024',
  },
  national: [],
  towns: [town(1, 'Lakeside'), town(2, 'Penacook', { part_of: 'Lakeside' })],
  revenue_sources: [
    { code: 'bpt', name: 'Business profits tax', fiscal_year: 2025, status: 'actual', general_fund: 1e6, education_trust_fund: 0, total: 1e6, rate_base_total: null, kind: 'rate', rate: 7.5, rate_unit: 'percent', rate_text: null, base_text: null, citation: null, state_share_of_increase: null, source_url: null, revenue_source_url: null, note: null },
    { code: 'lottery', name: 'Lottery', fiscal_year: 2025, status: 'actual', general_fund: 0, education_trust_fund: 1e5, total: 1e5, rate_base_total: null, kind: 'volume', rate: null, rate_unit: null, rate_text: null, base_text: null, citation: null, state_share_of_increase: null, source_url: null, revenue_source_url: null, note: null },
  ],
};

const assumptions: ShareAssumptions = {
  targetShare: 45, sweptShare: 0.4, keepExcessSwept: true, distribution: 'students', rentPassThroughPct: 50, rentValueMultiple: 11,
  sources: {
    bpt: { include: true, baseResponse: 0.3, ceilingPct: 43, channels: [{ label: 'Owners', sharePct: 60, inStatePct: 20, incomeProfile: 1.6 }, { label: 'Workers', sharePct: 40, inStatePct: 90, incomeProfile: 1.36 }] },
    lottery: { include: true, baseResponse: 1, ceilingPct: 0, channels: [{ label: 'Players', sharePct: 100, inStatePct: 90, incomeProfile: 0.3 }] },
  },
};

const book = buildShareWorkbook(data, assumptions, {
  share: 45, scenario: 'mix', townName: 'Lakeside', housing: 'own', homeValue: 300000, rent: null, income: 80000,
  pageUrl: 'https://nhfacts.com/state/state-share', downloaded: new Date('2026-12-06'),
});

const formulas = book.sheets.flatMap(sheet => sheet.rows.flatMap(row => (row ?? []).filter(cell => cell?.type === 'Formula').map(cell => String(cell!.value))));

describe('the state share workbook', () => {
  it('has the sheets in order: the household first, then every town, then the assumptions', () => {
    expect(book.sheets.map(sheet => sheet.name)).toEqual([
      'Your Taxes', 'Towns', 'Assumptions', 'State Taxes', 'Who Pays by Income', 'Statewide Check', 'Solver', 'Sources and Method',
    ]);
  });

  it('names each cell or range once', () => {
    const names = book.names.map(([name]) => name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('uses only names it defines, cell addresses and spreadsheet functions in its formulas', () => {
    const defined = new Set(book.names.map(([name]) => name.toLowerCase()));
    const unknown = new Set<string>();
    for (const expression of formulas) {
      // Leave out quoted text and sheet-qualified addresses, then look at each word
      const words = expression.replace(/"[^"]*"/g, '').replace(/'[^']+'!\$?[A-Z]+\$?\d+(:\$?[A-Z]+\$?\d+)?/g, '').match(/[A-Za-z_][A-Za-z0-9_.]*\(?/g) ?? [];
      for (const word of words) {
        if (word.endsWith('(')) continue;
        if (/^\$?[A-Z]{1,3}\$?\d+$/.test(word) || /^E\d*$/.test(word)) continue;
        if (!defined.has(word.toLowerCase())) unknown.add(word);
      }
    }
    expect([...unknown]).toEqual([]);
  });

  it('stores formulas without the leading equals sign, as the file format does', () => {
    expect(formulas.length).toBeGreaterThan(100);
    expect(formulas.filter(expression => expression.startsWith('='))).toEqual([]);
  });

  it('starts from the page’s choices and keeps a part of a town off the list of towns', () => {
    const yours = book.sheets[0];
    const values = yours.rows.map(row => row?.[1]?.value);
    expect(values).toContain(45);
    expect(values).toContain('Lakeside');
    expect(values).toContain(300000);
    const solver = book.sheets.find(sheet => sheet.name === 'Solver')!;
    const list = solver.rows.map(row => row?.[8]?.value).filter(Boolean);
    expect(list).toContain('Lakeside');
    expect(list).not.toContain('Penacook');
  });

  it('writes a row for every town, Penacook included, so its money counts', () => {
    const towns = book.sheets.find(sheet => sheet.name === 'Towns')!;
    const names = towns.rows.slice(5).map(row => row?.[1]?.value);
    expect(names).toEqual(['Lakeside', 'Penacook']);
  });
});
