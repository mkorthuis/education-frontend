import { safetyCards, seriousSafetyCard, truancyCard } from '@/features/entity/safetyCards';

const YEAR = 2025;
const STATE = {
  bullying: [{ year: YEAR, investigated_actual: 1000, reported: 1500 }, { year: 2024, investigated_actual: 9000, reported: 9000 }],
  harassment: [{ year: YEAR, incident_count: 500, student_impact_count: 600 }],
  disciplineCount: [{ year: YEAR, count: 2000, count_type: { id: 1 } }, { year: YEAR, count: 3000, count_type: { id: 2 } }],
  restraint: [{ year: YEAR, generated: 400, closed_investigation: 400 }],
  truancy: [{ year: YEAR, count: 10000 }],
  enrollment: [{ year: YEAR, total_enrollment: 100000 }],
};
const COUNT_TYPES = [
  { id: 1, name: 'Students Who Received In-School Suspensions' },
  { id: 2, name: 'Students Who Received Out-of-School Suspensions' },
];

describe('safety cards', () => {
  it('says what each card says, beside the state per 100 students', () => {
    const place = {
      bullying: [{ year: YEAR, investigated_actual: 2, reported: 3 }, { year: 2024, investigated_actual: 7, reported: 7 }],
      harassment: [{ year: YEAR, incident_count: 1, student_impact_count: 1 }],
      disciplineCount: [{ year: YEAR, count: 4, count_type: { id: 1 } }, { year: YEAR, count: 1, count_type: { id: 2 } }],
      restraint: [{ year: YEAR, generated: 3, closed_investigation: 2 }],
      truancy: [{ year: YEAR, count: 0 }],
      enrollment: [{ year: YEAR, total_enrollment: 100 }],
      serious: [{ year: 2019, count: 0 }, { year: 2021, count: 2 }, { year: 2024, count: 1 }],
    };
    expect(safetyCards(place, STATE, COUNT_TYPES, YEAR)).toEqual([
      // 2 per 100 against the state's 1
      { key: 'bullying', title: 'Bullying', headline: '2 Bullying Incidents In 24/25', note: '(3 Reported)', comparison: '100% Higher Than State Average' },
      { key: 'harassment', title: 'Harassments', headline: '1 Harassment Incident In 24/25', note: '(1 Impacted Student)', comparison: '100% Higher Than State Average' },
      { key: 'suspension', title: 'Suspensions and Expulsions', headline: '5 Suspensions in 24/25', note: '(1 Out-of-School Suspension)', comparison: 'Same as State Average' },
      { key: 'restraint', title: 'Restraints and Seclusions', headline: '3 Restraints in 24/25', note: '(2 Investigated and Closed)', comparison: '650% Higher Than State Average' },
      { key: 'truancy', title: 'Truancies', headline: '0 Truant Students in 24/25', note: '(0% of Students)', comparison: '100% Lower Than State Average' },
      { key: 'serious', title: 'Serious Safety Events', headline: '3 Serious Safety Events Since 2021' },
    ]);
  });

  it('says "No" for a count of none, and leaves out the truant share without an enrollment', () => {
    const empty = { bullying: [], harassment: [], disciplineCount: [], restraint: [], truancy: [{ year: YEAR, count: 2 }], enrollment: [], serious: [] };
    const [bullying, harassment, suspension, restraint, truancy, serious] = safetyCards(empty, STATE, COUNT_TYPES, YEAR);
    expect(bullying.headline).toBe('No Bullying Incidents In 24/25');
    expect(bullying.note).toBe('(None Reported)');
    expect(harassment.note).toBe('(No Impacted Students)');
    expect(suspension.headline).toBe('No Suspensions in 24/25');
    expect(restraint.note).toBe('(All Investigated and Closed)');
    expect(truancyCard(empty, STATE, YEAR).note).toBeUndefined();
    expect(truancy.headline).toBe('2 Truant Students in 24/25');
    expect(serious).toEqual(seriousSafetyCard([]));
    expect(serious.headline).toBe('No Serious Safety Events Since 15/16');
  });
});
