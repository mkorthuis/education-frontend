import { describe, expect, it } from 'vitest';
import { tileChange } from '../utils/stateMetrics';

const series = (...years: number[]) => years.map((year, index) => ({ year, value: 100 + index * 10 }));

describe("a key figure tile's change", () => {
  it('is since 2015-16 when the figures go back that far', () => {
    expect(tileChange(series(2013, 2014, 2015, 2016, 2017, 2026))?.from.year).toBe(2016);
  });

  it('is over the last ten years when they have no 2015-16', () => {
    expect(tileChange(series(2015, 2025))?.from.year).toBe(2015);
    // Starting later: from the earliest year
    expect(tileChange(series(2022, 2023, 2027))?.from.year).toBe(2022);
  });
});
