import { describe, expect, it } from 'vitest';
import type { PrivateSchoolData } from '@/services/api/endpoints/privateSchools';
import { privateSchoolTileGroups } from '../utils/privateKeyFigures';

// A school's restraint and seclusion reports: years with their counts
const reports = (years: [number, number, number][]) => years.map(([year, restraints, seclusions]) => ({
  school_id: 1, year, enrollment: 100, restraint_reports: restraints, restraints_bodily_harm: 0, restraints_serious_injury_or_death: 0,
  restraint_investigations_active: 0, restraint_investigations_closed: restraints, seclusion_reports: seclusions,
  seclusion_investigations_active: 0, seclusion_investigations_closed: seclusions,
}));
const safety = (rows: ReturnType<typeof reports>) => {
  const data: PrivateSchoolData = { reports: rows, enrollment: [], survey: [], form990: null, tuition: [], efa: null };
  return privateSchoolTileGroups(data).find(group => group.title === 'Safety')!.tiles;
};

describe("a private school's safety tiles", () => {
  it('show its latest report, and none reported since its first when it has never reported any', () => {
    const [restraints, seclusions] = safety(reports([[2024, 0, 2], [2025, 0, 0], [2026, 0, 0]]));
    expect(restraints).toEqual(expect.objectContaining({ value: '0', period: '25/26', detail: 'None reported since 23/24' }));
    expect(seclusions.detail).toBeUndefined();
  });

  it("count a clean record only from after a year the school is missing from the reports", () => {
    const [restraints] = safety(reports([[2019, 0, 0], [2021, 0, 0], [2022, 0, 0]]));
    expect(restraints.detail).toBe('None reported since 20/21');
  });
});
