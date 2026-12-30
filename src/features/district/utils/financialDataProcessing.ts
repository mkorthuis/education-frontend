import { ProcessedReport, Expenditure, Revenue, BalanceSheet, FinancialItem, FundType } from '@/store/slices/financeSlice';
import { FinancialComparisonItem } from '@/components/ui/tables';
import { EXPENDITURE_CATEGORY_ORDER, REVENUE_CATEGORY_ORDER } from '@/utils/categoryOrdering';
import { FISCAL_YEAR, FISCAL_START_YEAR } from '@/utils/environment';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';

/**
 * Normalizes category names based on specified rules for expenditure categories
 * 
 * @param categoryName - Raw category name to normalize
 * @returns Normalized category name
 */
export const normalizeExpenditureCategory = (categoryName: string): string => {
  // Normalize Elementary Expenditures categories
  if (categoryName.startsWith("General Fund - Elementary Expenditures") || 
      categoryName.startsWith("Special Revenue Fund - Elementary Expenditures")) {
    return "Elementary Expenditures";
  }
  
  // Normalize High School categories
  if (categoryName.endsWith("High School Expenditures")) {
    return "High School Expenditures";
  }
  
  // Normalize Middle/Junior High categories
  if (categoryName.endsWith("Middle/Junior High Expenditures")) {
    return "Middle/Junior High Expenditures";
  }
  
  // Normalize Other Financing Uses
  if (categoryName.endsWith("Other Financing Uses")) {
    return "Other Financing Uses";
  }
  
  // No normalization needed
  return categoryName;
};

// Define constants for the school level super category IDs.  Not ideal... but it works for now.
export const SCHOOL_LEVEL_SUPER_CATEGORY_IDS = {
  ELEMENTARY: [1, 6],
  MIDDLE: [2, 7],
  HIGH: [3, 8]
};


/**
 * Normalizes category names for revenue categories
 * 
 * @param categoryName - Raw category name to normalize
 * @returns Normalized category name
 */
const normalizeRevenueCategory = (categoryName: string): string => {
  // Revenue normalization rules can be added here as needed
  return categoryName || "Uncategorized";
};

/** Where a table lists a line: its category, sub category and name */
export type Line = { category: string; subCategory: string; name: string };

/**
 * A comparison table's rows: every line in either year, under the category, sub category and name the
 * table lists it by, with its total in each year ($0 in a year without it). Lines are matched by where
 * they're listed rather than by entry type, so a line renamed on the form (catastrophic aid became special
 * education aid) still meets its earlier years. With Adjust For Inflation, the comparison year's values are
 * restated in the current year's dollars.
 */
const comparisonRows = <T extends FinancialItem>(
  current: T[],
  comparison: T[],
  lineOf: (item: T) => Line | null,
  inflation: { adjustForInflation: boolean; currentYear: number; comparisonYear: number }
): FinancialComparisonItem[] => {
  const rows = new Map<string, Line & { currentValue: number; previousValue: number }>();
  const add = (items: T[], field: 'currentValue' | 'previousValue') => items.forEach(item => {
    const line = lineOf(item);
    if (!line) return;
    const key = `${line.category}|${line.subCategory}|${line.name}`;
    const row = rows.get(key) ?? { ...line, currentValue: 0, previousValue: 0 };
    row[field] += item.value;
    rows.set(key, row);
  });
  add(current, 'currentValue');
  add(comparison, 'previousValue');

  return [...rows.values()].map(row => {
    const previousValue = inflation.adjustForInflation && row.previousValue > 0
      ? calculateInflationAdjustedAmount(row.previousValue, inflation.comparisonYear, inflation.currentYear)
      : row.previousValue;
    const difference = row.currentValue - previousValue;
    return {
      name: row.name,
      subCategory: row.subCategory,
      category: row.category,
      currentValue: row.currentValue,
      previousValue,
      difference,
      percentChange: previousValue > 0 ? (difference / previousValue) * 100 : 0,
    };
  });
};

/**
 * The category, sub category and name an expenditure is listed under in the expenditure table:
 * categories normalized across funds, and food service under each school level's support services
 */
export const expenditureLine = (expenditure: Expenditure): Line => {
  let subCategory = expenditure.entry_type.category?.name || "Uncategorized";
  
  // Get the raw category and normalize it
  const rawCategory = expenditure.entry_type.category?.super_category?.name || "Uncategorized";
  let category = normalizeExpenditureCategory(rawCategory);
  let name = expenditure.entry_type.name;
  
  // Special handling for Food Service Operations
  if (rawCategory === "Food Service Operations") {
    // Check for high school food service
    if (name.includes("High")) {
      category = "High School Expenditures";
      name = "Food Service Operations";
      subCategory = "Support Services";
    } 
    // Check for middle/junior high food service
    else if (name.includes("Middle") || name.includes("Junior")) {
      category = "Middle/Junior High Expenditures";
      name = "Food Service Operations";
      subCategory = "Support Services";
    }
    // Check for elementary food service
    else if (name.includes("Elementary")) {
      category = "Elementary Expenditures";
      name = "Food Service Operations";
      subCategory = "Support Services";
    }
  }
  return { category, subCategory, name };
};

/** The category, sub category and name a revenue is listed under in the revenue table */
export const revenueLine = (revenue: Revenue): Line => ({
  category: normalizeRevenueCategory(revenue.entry_type.category?.super_category?.name || "Uncategorized"),
  subCategory: revenue.entry_type.category?.name || "Uncategorized",
  name: revenue.entry_type.name,
});

/**
 * The balance sheet's three parts, by super category: what the district has (assets), what it owes
 * (liabilities) and what's left (fund balance). In each fund, assets = liabilities + fund balance.
 */
export type BalancePart = 'assets' | 'liabilities' | 'fundBalance';
const BALANCE_SUPER_CATEGORY: Record<BalancePart, number> = { assets: 1, liabilities: 2, fundBalance: 3 };

/** The form's funds, in its order, with their names on phones (fund type ids are fixed by the backend's config) */
export const BALANCE_FUNDS: { id: number; name: string; phoneName: string }[] = [
  { id: 1, name: 'General Fund', phoneName: 'General' },
  { id: 2, name: 'Food Service Fund', phoneName: 'Food Service' },
  { id: 3, name: 'Grants and Other Special Revenue', phoneName: 'Grant + Other' },
  { id: 4, name: 'Capital Projects Fund', phoneName: 'Capital Projects' },
  { id: 5, name: 'Trust and Agency Funds', phoneName: 'Trust + Agency' },
];
const balanceFundName = (fund: FundType): string => BALANCE_FUNDS.find(entry => entry.id === fund.id)?.name ?? fund.state_name;

/**
 * Fund balance in plain words, from the least tied up to the most, by the form's line names. The form
 * files the unassigned balance under "Assigned" and the unassigned balance retained under "Committed"; a
 * line not here keeps the form's heading.
 */
export const FUND_BALANCE_KINDS: { name: string; lines: string[]; meaning: string }[] = [
  { name: 'Unassigned', lines: ['Unassigned Fund Balance'], meaning: 'Not set aside for anything. The general fund\'s usually goes to lower the next year\'s tax rate.' },
  { name: 'Unassigned, Retained', lines: ['Unassigned Fund Balance Retained'], meaning: 'Unassigned balance the district keeps as a reserve, as state law allows (RSA 198:4-b).' },
  { name: 'Set Aside by Voters', lines: ['Reserve for Amts Voted', 'Reserve for Continuing Appropriations'], meaning: 'Committed by a district vote, such as an appropriation that carries into the next year.' },
  { name: 'For Open Orders and Contracts', lines: ['Reserve for Encumbrances (non-lapsing)', 'Reserved for Encumbrances'], meaning: 'Purchases ordered or contracted for but not yet paid.' },
  { name: 'For Special Purposes', lines: ['Reserved for Special Purposes'], meaning: 'Set aside for a purpose. In trust funds, the trusts\' money.' },
  { name: 'Restricted', lines: ['Reserve for Endowments (Interest)', 'Restricted for Food Service', 'Unspent Bond Proceeds'], meaning: 'Limited by law or by those who gave it, such as unspent bond proceeds.' },
  { name: 'Nonspendable', lines: ['Reserve for Inventories', 'Reserve for Prepaid Expenses', 'Reserve for Endowments (Principal)', 'Reserve for Endowments'], meaning: 'Not cash to spend, such as inventories, prepaid costs and an endowment\'s principal.' },
];

/** What each asset and liability line on the DOE-25 balance sheet is, by the form's line name */
const BALANCE_LINE_DESCRIPTIONS: Record<string, string> = {
  'Cash': 'Money in the bank and on hand.',
  'Investments': 'Money invested, such as certificates of deposit or the trust funds\' holdings.',
  'Assessments Receivable': 'District assessment the towns have raised in property taxes but not yet paid over to the district.',
  'Interfund Receivable': 'Money another of the district\'s funds owes this one.',
  'Intergovernmental Receivables': 'Money the state, the federal government or another government owes the district, such as grant reimbursements.',
  'Other Receivables': 'Other money owed to the district, such as tuition or reimbursements.',
  'Bond Proceeds Receivable': 'Money from bonds the district has sold but not yet received.',
  'Inventories': 'Supplies on hand, such as food for the cafeteria.',
  'Prepaid Expenses': 'Costs paid in advance for the next year, such as insurance.',
  'Other Current Assets': 'Other assets the district expects to use within a year.',
  'Interfund Payables': 'Money this fund owes another of the district\'s funds.',
  'Intergovernmental Payables': 'Money the district owes the state, the federal government or another government, such as another district.',
  'Other Payables': 'Bills owed to vendors and others.',
  'Contracts Payable': 'Money owed on contracts, such as for construction.',
  'Bond and Interest Payable': 'Bond payments and interest due now. The rest of the bonds\' debt isn\'t on this form.',
  'Loans and Interest Payable': 'Loan payments and interest due now, such as on short-term borrowing.',
  'Accrued Expenses': 'Costs owed for the year but not yet paid, such as salaries earned by June 30 and paid over the summer.',
  'Payroll Deductions': 'Amounts withheld from paychecks, such as taxes and benefits, not yet paid over.',
  'Deferred Revenues': 'Money received for a later year, such as a grant paid in advance.',
  'Other Current Liabilities': 'Other debts the district expects to pay within a year.',
};

/**
 * What a line on the Balance Sheet tab is: an asset or liability by the form's name, or a type of fund
 * balance in plain words, with the form's lines it adds up
 */
export const balanceLineDescription = (name: string): string | undefined => {
  const kind = FUND_BALANCE_KINDS.find(entry => entry.name === name);
  if (!kind) return BALANCE_LINE_DESCRIPTIONS[name];
  const lines = kind.lines.filter((line, index) => !kind.lines.slice(0, index).some(earlier => line.startsWith(earlier) || earlier.startsWith(line)));
  return `${kind.meaning} DOE-25 ${lines.length > 1 ? 'lines' : 'line'}: ${lines.join(', ')}.`;
};

/** Where a balance sheet line of one of its parts is listed: under its fund, then its type (fund balance's in plain words) */
export const balanceSheetLine = (part: BalancePart) => (item: BalanceSheet): Line | null => {
  const category = item.entry_type.category;
  if (category?.super_category?.id !== BALANCE_SUPER_CATEGORY[part]) return null;
  const kind = part === 'fundBalance' ? FUND_BALANCE_KINDS.find(entry => entry.lines.includes(item.entry_type.name)) : undefined;
  return { category: balanceFundName(item.fund_type), subCategory: kind?.name ?? (category.name || "Uncategorized"), name: item.entry_type.name };
};

const orderIn = (names: string[], name: string) => (names.includes(name) ? names.indexOf(name) : names.length);
const FUND_ORDER = BALANCE_FUNDS.map(fund => fund.name);
const KIND_ORDER = FUND_BALANCE_KINDS.map(kind => kind.name);

/** Balance sheet rows by fund in the form's order, then type (fund balance's from the least tied up), then the current year's value, largest first */
export const sortBalanceComparisonItems = (items: FinancialComparisonItem[]): FinancialComparisonItem[] => [...items].sort((a, b) =>
  orderIn(FUND_ORDER, a.category) - orderIn(FUND_ORDER, b.category) || a.category.localeCompare(b.category)
  || orderIn(KIND_ORDER, a.subCategory) - orderIn(KIND_ORDER, b.subCategory) || a.subCategory.localeCompare(b.subCategory)
  || b.currentValue - a.currentValue);

const BALANCE_PARTS = Object.keys(BALANCE_SUPER_CATEGORY) as BalancePart[];

/** A line of a fund's balance sheet: an asset or liability as the form names it, or a type of fund balance in plain words */
export interface FundBalanceSheetLine { fund: string; part: BalancePart; name: string; value: number }

/**
 * A year's balance sheet lines by fund, in the form's order: each fund's assets, liabilities, then its
 * fund balance from the least tied up, each largest first. Fund balance lines of one type are added
 * together; lines of $0 are left out.
 */
export const balanceSheetLines = (report: ProcessedReport): FundBalanceSheetLine[] => {
  const lines = new Map<string, FundBalanceSheetLine>();
  BALANCE_PARTS.forEach(part => report.balance_sheets.forEach(item => {
    const line = balanceSheetLine(part)(item);
    if (!line) return;
    const name = part === 'fundBalance' ? line.subCategory : line.name;
    const key = `${line.category}|${part}|${name}`;
    const entry = lines.get(key) ?? { fund: line.category, part, name, value: 0 };
    entry.value += item.value;
    lines.set(key, entry);
  }));
  return [...lines.values()]
    .filter(line => line.value !== 0)
    .sort((a, b) => orderIn(FUND_ORDER, a.fund) - orderIn(FUND_ORDER, b.fund) || a.fund.localeCompare(b.fund)
      || BALANCE_PARTS.indexOf(a.part) - BALANCE_PARTS.indexOf(b.part)
      || orderIn(KIND_ORDER, a.name) - orderIn(KIND_ORDER, b.name) || b.value - a.value);
};

/** One type of a fund's balance in two years: what changed between them */
export interface FundBalanceTypeChange { fund: string; kind: string; from: number; to: number }

/** Every fund's balance by type in either of two years, in the balance sheet's order: by fund, then from the least tied up */
export const fundBalanceChanges = (from: ProcessedReport, to: ProcessedReport): FundBalanceTypeChange[] => {
  const changes = new Map<string, FundBalanceTypeChange>();
  const add = (report: ProcessedReport, field: 'from' | 'to') => balanceSheetLines(report)
    .filter(line => line.part === 'fundBalance')
    .forEach(line => {
      const key = `${line.fund}|${line.name}`;
      const change = changes.get(key) ?? { fund: line.fund, kind: line.name, from: 0, to: 0 };
      change[field] += line.value;
      changes.set(key, change);
    });
  add(from, 'from');
  add(to, 'to');
  return [...changes.values()].sort((a, b) => orderIn(FUND_ORDER, a.fund) - orderIn(FUND_ORDER, b.fund) || a.fund.localeCompare(b.fund)
    || orderIn(KIND_ORDER, a.kind) - orderIn(KIND_ORDER, b.kind) || a.kind.localeCompare(b.kind));
};

/**
 * A year's spending on instruction and on support services, as the trend chart on the Overall tab
 * counts them: food service counts as support services
 */
export const instructionAndSupport = (report: ProcessedReport): { instruction: number; support: number } => {
  let instruction = 0;
  let support = 0;
  report.expenditures.forEach(expenditure => {
    const subCategory = expenditure.entry_type.category?.name || "Uncategorized";
    const rawCategory = expenditure.entry_type.category?.super_category?.name || "Uncategorized";
    if (subCategory === "Instruction") {
      instruction += expenditure.value;
    } else if (subCategory === "Support Services" || rawCategory === "Food Service Operations") {
      support += expenditure.value;
    }
  });
  return { instruction, support };
};

/**
 * Processes expenditure data to prepare for comparison display
 * 
 * @param processedReport - Current year's processed financial report
 * @param comparisonYearProcessedReport - Comparison year's processed financial report; without one, the current year's lines alone
 * @param adjustForInflation - Whether to adjust previous year values for inflation
 * @param currentYear - The fiscal year of the current report
 * @param comparisonYear - The fiscal year of the comparison report
 * @returns Array of financial comparison items
 */
export const prepareDetailedExpenditureComparisonData = (
  processedReport: ProcessedReport | null,
  comparisonYearProcessedReport: ProcessedReport | null,
  adjustForInflation: boolean = false,
  currentYear: number = parseInt(FISCAL_YEAR),
  comparisonYear: number = parseInt(FISCAL_YEAR) - 1
): FinancialComparisonItem[] => {
  if (!processedReport) {
    return [];
  }
  return sortExpenditureComparisonItems(comparisonRows(
    processedReport.expenditures,
    comparisonYearProcessedReport?.expenditures ?? [],
    expenditureLine,
    { adjustForInflation, currentYear, comparisonYear }
  ));
};

/**
 * Sort expenditure comparison items and mark first items in categories/subcategories
 * 
 * @param comparisonItems - Array of financial comparison items
 * @returns Sorted array with appropriate category/subcategory markers
 */
export const sortExpenditureComparisonItems = (
  comparisonItems: FinancialComparisonItem[]
): FinancialComparisonItem[] => {
  // Sort the rows by category, sub category, and then by current value (descending)
  const sortedRows = [...comparisonItems].sort((a, b) => {
    // Get the order for each category (default to 999 for any other category)
    const orderA = EXPENDITURE_CATEGORY_ORDER[a.category] || 999;
    const orderB = EXPENDITURE_CATEGORY_ORDER[b.category] || 999;
    
    // First sort by category order
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    
    // If categories have the same order (e.g., both are "other" categories), sort alphabetically
    if (orderA === 999 && orderB === 999) {
      return a.category.localeCompare(b.category);
    }
    
    // Then sort by subcategory alphabetically
    if (a.subCategory !== b.subCategory) {
      return a.subCategory.localeCompare(b.subCategory);
    }
    
    // Finally sort by current value (cost) in descending order
    return b.currentValue - a.currentValue;
  });

  // Process rows to include category and sub category markers for visual grouping
  let currentSubCategory = '';
  let currentCategory = '';
  
  return sortedRows.map((row) => {
    // Create a new object to avoid mutating the original
    const newRow = { ...row };
    
    // If this is a new category, mark it
    if (row.category !== currentCategory) {
      currentCategory = row.category;
      newRow.isFirstInCategory = true;
      // When changing category, we're also in a new sub category
      currentSubCategory = row.subCategory;
      newRow.isFirstInSubCategory = true;
    } 
    // If just the sub category changed, mark it
    else if (row.subCategory !== currentSubCategory) {
      currentSubCategory = row.subCategory;
      newRow.isFirstInSubCategory = true;
    }
    
    return newRow;
  });
};

/**
 * Processes revenue data to prepare for comparison display
 * 
 * @param processedReport - Current year's processed financial report
 * @param comparisonYearProcessedReport - Comparison year's processed financial report; without one, the current year's lines alone
 * @param adjustForInflation - Whether to adjust previous year values for inflation
 * @param currentYear - The fiscal year of the current report
 * @param comparisonYear - The fiscal year of the comparison report
 * @returns Array of financial comparison items
 */
export const prepareDetailedRevenueComparisonData = (
  processedReport: ProcessedReport | null,
  comparisonYearProcessedReport: ProcessedReport | null,
  adjustForInflation: boolean = false,
  currentYear: number = parseInt(FISCAL_YEAR),
  comparisonYear: number = parseInt(FISCAL_YEAR) - 1
): FinancialComparisonItem[] => {
  if (!processedReport) {
    return [];
  }
  return sortRevenueComparisonItems(comparisonRows(
    processedReport.revenues,
    comparisonYearProcessedReport?.revenues ?? [],
    revenueLine,
    { adjustForInflation, currentYear, comparisonYear }
  ));
};

/**
 * Sort revenue comparison items and calculate subcategory totals
 * 
 * @param comparisonItems - Array of financial comparison items
 * @returns Sorted array with appropriate category/subcategory markers
 */
export const sortRevenueComparisonItems = (
  comparisonItems: FinancialComparisonItem[]
): FinancialComparisonItem[] => {
  // Sort the rows by category, sub category, and then by current value (descending)
  const sortedRows = [...comparisonItems].sort((a, b) => {
    // Get the order for each category (default to 999 for any other category)
    const orderA = REVENUE_CATEGORY_ORDER[a.category] || 999;
    const orderB = REVENUE_CATEGORY_ORDER[b.category] || 999;
    
    // First sort by category order
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    
    // If categories have the same order (e.g., both are "other" categories), sort alphabetically
    if (orderA === 999 && orderB === 999) {
      return a.category.localeCompare(b.category);
    }
    
    // For revenue categories, if same category, sort subcategories by value (descending)
    if (a.category === b.category) {
      // Group items by subcategory to calculate subcategory totals
      const subCategoryTotals = new Map<string, number>();
      
      // We need to calculate the total for each subcategory
      comparisonItems.forEach(item => {
        if (item.category === a.category) {
          const currentTotal = subCategoryTotals.get(item.subCategory) || 0;
          subCategoryTotals.set(item.subCategory, currentTotal + item.currentValue);
        }
      });
      
      const totalA = subCategoryTotals.get(a.subCategory) || 0;
      const totalB = subCategoryTotals.get(b.subCategory) || 0;
      
      // Sort by subcategory total (descending), then by subcategory name if totals are equal
      if (totalA !== totalB) {
        return totalB - totalA;
      }
      
      // If totals are equal, sort alphabetically
      return a.subCategory.localeCompare(b.subCategory);
    }
    
    // Finally sort by current value (amount) in descending order
    return b.currentValue - a.currentValue;
  });

  // Process rows to include category and sub category markers for visual grouping
  let currentSubCategory = '';
  let currentCategory = '';
  
  return sortedRows.map((row) => {
    // Create a new object to avoid mutating the original
    const newRow = { ...row };
    
    // If this is a new category, mark it
    if (row.category !== currentCategory) {
      currentCategory = row.category;
      newRow.isFirstInCategory = true;
      // When changing category, we're also in a new sub category
      currentSubCategory = row.subCategory;
      newRow.isFirstInSubCategory = true;
    } 
    // If just the sub category changed, mark it
    else if (row.subCategory !== currentSubCategory) {
      currentSubCategory = row.subCategory;
      newRow.isFirstInSubCategory = true;
    }
    
    return newRow;
  });
};

/** How far back the Overall tab's longest comparisons reach */
export const LONGEST_COMPARISON_YEARS = 10;

/**
 * The year the Overall tab's "Over N Years" comparisons start from: ten years before the latest year,
 * or the district's earliest year on file since then when it has none that year (Goshen's DOE-25
 * reports start in 2015-16). Null when it has no earlier year to compare with.
 */
export const comparisonStartYear = (years: Iterable<number | string>, latestYear: number): number | null => {
  const earlier = [...years].map(Number).filter(year => year >= latestYear - LONGEST_COMPARISON_YEARS && year < latestYear);
  return earlier.length > 0 ? Math.min(...earlier) : null;
};

/**
 * The year of the state's figures to set beside a district's: the same year, or the state's latest before
 * it. Statewide totals wait for every large district's report, so they can be a year behind a district's.
 */
export const stateYearBeside = (stateRows: { year: number }[], districtYear: number): number | null => {
  const years = stateRows.map(row => row.year).filter(year => year <= districtYear);
  return years.length > 0 ? Math.max(...years) : null;
};

/** The heading of the state's column beside a district's: "State", or "State 24/25" when its year is another */
export const stateColumnLabel = (stateYear: number | null, districtYear: number): string =>
  stateYear === null || stateYear === districtYear ? 'State' : `State ${formatFiscalYear(stateYear)}`;

/** "1 Year", "9 Years" */
export const yearsLabel = (years: number): string => `${years} ${years === 1 ? 'Year' : 'Years'}`;

export const formatFiscalYear = (year: string | number | null): string | null => {
  if (!year) return null;
  const numYear = typeof year === 'string' ? parseInt(year) : year;
  return `${(numYear - 1).toString().slice(-2)}/${numYear.toString().slice(-2)}`;
};

export const availableComparisonYears = () : string[] => {
  const years = [];    
  for (let year = parseInt(FISCAL_YEAR); year >= parseInt(FISCAL_START_YEAR); year--) {
    years.push(year.toString());
  }
  return years;
}