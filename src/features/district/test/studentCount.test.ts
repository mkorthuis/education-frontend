import { describe, expect, it } from 'vitest';
import { DistrictFigureRows, districtFigureTables, districtKeyFigures, districtTileGroups } from '../utils/keyFigures';
import { studentCountNote } from '../utils/studentCount';

const rows = (first: number, latest: number): DistrictFigureRows => ({
  townEnrollment: [{ year: 2016, enrollment: first }, { year: 2021, enrollment: latest }, { year: 2026, enrollment: latest }],
  perPupil: [], salary: [], efaEntries: [], efaEntryTypes: [], assessments: [], cohorts: [], plans: [],
  state: { perPupil: [], salary: [], assessments: [], cohorts: [], plans: [] },
});

const studentsTile = (id: number, name: string, first: number, latest: number) =>
  districtTileGroups(districtKeyFigures(rows(first, latest)), [{ name }], studentCountNote(id))[0].tiles[0];

describe("the state's student count, where it leaves out students at out-of-state schools", () => {
  it('says so on the Students tile and hides a change that only moving schools made', () => {
    const tile = studentsTile(463, 'Rollinsford', 197, 154);
    expect(tile.value).toBe('154');
    expect(tile.detail).toEqual([
      'Public school students living in Rollinsford',
      "Students attending Maine schools not included in NH DOE's enrollment report",
    ]);
    expect(tile.shortDetail).toBe("Living in Rollinsford. Students attending Maine schools not included in NH DOE's enrollment report");
    expect(tile.delta).toBeUndefined();
    expect(tile.trend).toBeUndefined();
  });

  it('keeps the change where the count is short by about the same each year', () => {
    const tile = studentsTile(327, 'Lyme', 256, 252);
    expect(tile.detail).toContain("Students attending Vermont schools not included in NH DOE's enrollment report");
    expect(tile.delta).toBeDefined();
    expect(tile.trend).toBeDefined();
  });

  it('is on Bath, Piermont and Stewartstown, which keep their change', () => {
    for (const id of [39, 435, 501]) {
      expect(studentCountNote(id)).toEqual({ note: "Students attending Vermont schools not included in NH DOE's enrollment report" });
    }
  });

  it('leaves every other district as it was', () => {
    expect(studentCountNote(319)).toBeUndefined();
    expect(studentCountNote(undefined)).toBeUndefined();
    const tile = studentsTile(319, 'Londonderry', 4184, 3714);
    expect(tile.detail).toBe('Public school students living in Londonderry');
    expect(tile.shortDetail).toBe('Living in Londonderry');
    expect(tile.delta).toBeDefined();
  });

  it("adds it under the static page's table by year", () => {
    const [table] = districtFigureTables(districtKeyFigures(rows(1, 3)), 'Chatham', [{ name: 'Chatham' }], studentCountNote(91));
    expect(table.note).toBe("Public school students living in Chatham, as of October 1. NOTE: Students attending Maine schools not included in NH DOE's enrollment report.");
  });
});
