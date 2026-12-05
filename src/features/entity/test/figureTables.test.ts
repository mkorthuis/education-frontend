import { figureTable, subjectTable } from '@/features/entity/overview/tileModels';
import { formatDollars } from '@/features/state/utils/stateMetrics';

describe('figure tables', () => {
  it("lists the page's own years, newest first, beside other places' figures for the same years", () => {
    const table = figureTable('Cost per Student by Year', 'financials', [
      { label: 'Concord', series: [{ year: 2023, value: 21000 }, { year: 2025, value: 24351 }, { year: 2024, value: 23100 }] },
      { label: 'Statewide', series: [{ year: 2025, value: 22699 }, { year: 2023, value: 19800 }, { year: 2010, value: 12000 }] },
    ], formatDollars);
    expect(table).toEqual({
      title: 'Cost per Student by Year',
      page: 'financials',
      columns: ['Concord', 'Statewide'],
      rows: [
        { year: 2025, values: ['$24,351', '$22,699'] },
        { year: 2024, values: ['$23,100', null] },
        { year: 2023, values: ['$21,000', '$19,800'] },
      ],
      note: undefined,
    });
    expect(figureTable('Students by Year', 'enrollment', [{ label: 'Concord', series: [] }], formatDollars)).toBeNull();
  });

  it('writes a share reported only as "<10%" as such, and notes the test changes within its years', () => {
    const subject = {
      drawn: [{ year: 2016, value: 40 }, { year: 2019, value: 10 }, { year: 2025, value: 44 }],
      exact: [{ year: 2016, value: 40 }, { year: 2025, value: 44 }],
      bounds: new Map([[2019, '<10%' as const]]),
    };
    const table = subjectTable('Proficient in Math by Year', 'Concord', subject, [{ label: 'Statewide', series: [{ year: 2025, value: 45 }] }], 'academic')!;
    expect(table.rows).toEqual([
      { year: 2025, values: ['44%', '45%'] },
      { year: 2019, values: ['<10%', null] },
      { year: 2016, values: ['40%', null] },
    ]);
    // 2014-15's change is before the first year
    expect(table.note).toBe('Test changed in 2017-18. No test in 2019-20.');
  });
});
