import { describe, expect, it, vi } from 'vitest';
// The harness first: it loads the store, which the pages' modules expect to exist
import { answerFrom, renderEntityPage } from './entityPages';
import { screen } from '@testing-library/react';
import Financials from '@/features/district/components/Financials';
import { FINANCE_FIXTURES, report } from './financialsFixtures';

vi.mock('@/services/api/utils/apiUtils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/services/api/utils/apiUtils')>()), fetchData: vi.fn() }));

// The Overall tab's longest comparisons reach ten years back, or to the district's earliest report since
// then (Goshen's start in 2015-16). Here the page shows 2023-24 and the district has no report for
// 2013-14, ten years back: its earliest since then is 2015-16, and its 2012-13 report is older still.

const REPORTS = FINANCE_FIXTURES['finance/report?district_id=111'] as unknown[];
const ROLLUPS = FINANCE_FIXTURES['finance/state-expenditure-rollup'] as unknown[];

describe('Financials overall tab', () => {
  it('compares with the earliest year on file when there is no report ten years back', async () => {
    answerFrom({
      ...FINANCE_FIXTURES,
      'finance/report?district_id=111': [
        // 2012-13 and 2015-16: $5M spent and $5M received, 80% of it local
        report(2013, [4000000, 1000000, 0, 0], [4000000, 1000000, 0], [1000000, 1000000]),
        report(2016, [4000000, 1000000, 0, 0], [4000000, 1000000, 0], [1000000, 1000000]),
        ...REPORTS,
      ],
      'finance/state-expenditure-rollup': [{ id: 3, year: 2016, total: 1500000000 }, ...ROLLUPS],
    });
    await renderEntityPage('district', <Financials />);
    await screen.findAllByText(/Local Funding/);
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ');

    // Revenue: $5M to $13.5M over 8 years; local funding from 80% to 51.9% of it, in points
    expect(text).toContain('Increased 13.2% Annually Over 8 Years');
    expect(text).toContain('Over 8 Years, Local Funding Decreased 28.1 Points as % of Revenue.');
    expect(text).toContain('Local Funding: 51.9% Today vs 80.0% in 15/16.');
    expect(text).not.toContain('Ten Years Ago');
    // Spending: $5M to $10M over 8 years, beside the state's $1.5B to $2B over the same years
    expect(text).toContain('Increased 9.1% Annually Over 8 Years');
    expect(text).toContain('Over 8 Years, Costs Increased Faster than the State Average.');
    expect(text).toContain('District Annual Increase of 9.1% vs. State Avg. 3.7%.');
    // Last year's changes, from 2022-23
    expect(text).toContain('Increased 68.8% Last Year');
    expect(text).toContain('Increased 25.0% Last Year');
    // Cost per pupil is on file for 2022-23 and 2023-24 only
    expect(text).toContain('Over 1 Year, it Increased Slower than the State Average.');
  });
});
