import type { TileGroupModel, TileModel } from '@/features/entity/overview/tileModels';
import type { SiteIndex } from '../staticPages';
import { shareFigures, shareImageAlt, shareImageKey, shareImages, shareYear, titleLines } from '../shareImage';

const tile = (label: string, value: string, period: string, detail?: string | string[]): TileModel =>
  ({ key: label, page: 'overview', label, value, period, detail }) as TileModel;
const groups = (...tiles: TileModel[]): TileGroupModel[] => [{ title: 'Students and Spending', tiles }];

const STUDENTS = tile('Students', '1,022', '25/26', 'Public school students living in Conway');
const COST = tile('Cost per Student', '$26,469', '24/25', ['Statewide $22,699', 'Up 27% after inflation']);
const MATH = tile('Proficient in Math', '37%', '25/26', ['District 41%', 'Statewide 44%']);
const READING = tile('Proficient in Reading', '48%', '25/26', 'Statewide 55%');
const EFA = tile('Education Freedom Accounts', '21', '26/27', 'Students living in Conway');
const SALARY = tile('Average Teacher Salary', '$60,390', '25/26', 'Statewide $71,857');

describe('share images', () => {
  it('writes school years in full and leaves single years alone', () => {
    expect(shareYear('25/26')).toBe('2025–26');
    expect(shareYear('2025')).toBe('2025');
  });

  it("shows a district's four figures in a fixed order, each with the state's for the same year", () => {
    expect(shareFigures(groups(SALARY, READING, EFA, MATH, COST, STUDENTS), 'district')).toEqual([
      { value: '1,022', label: 'Students', period: '2025–26' },
      { value: '$26,469', label: 'Cost per Student', period: '2024–25', state: '$22,699' },
      { value: '37%', label: 'Proficient in Math', period: '2025–26', state: '44%' },
      { value: '48%', label: 'Proficient in Reading', period: '2025–26', state: '55%' },
    ]);
  });

  it('fills a missing figure from the same fixed list for every district, and leaves out what no list has', () => {
    // A district without schools has its students and Education Freedom Accounts only
    expect(shareFigures(groups(STUDENTS, EFA), 'district').map(f => f.label)).toEqual(['Students', 'Education Freedom Accounts']);
    expect(shareFigures(groups(MATH, READING, SALARY), 'district').map(f => f.label)).toEqual(['Proficient in Math', 'Proficient in Reading', 'Average Teacher Salary']);
    expect(shareFigures([], 'school')).toEqual([]);
  });

  it("doesn't compare the state with itself", () => {
    expect(shareFigures(groups(COST), 'state')).toEqual([{ value: '$26,469', label: 'Cost per Student', period: '2024–25' }]);
  });

  it('shrinks a long title to fit one line, and wraps one too long for that at the middle space', () => {
    expect(titleLines('Conway School District')).toEqual({ size: 72, lines: ['Conway School District'] });
    expect(titleLines('Wilton-Lyndeborough Cooperative School District')).toEqual({ size: 49, lines: ['Wilton-Lyndeborough Cooperative School District'] });
    expect(titleLines('Gorham Randolph Shelburne Cooperative School District')).toEqual({ size: 60, lines: ['Gorham Randolph Shelburne', 'Cooperative School District'] });
  });

  it('gives every page of a district or school its overview’s image, a statewide topic its own, and the rest the default', () => {
    expect(shareImageKey('/district/113')).toBe('district/113');
    expect(shareImageKey('/district/113/financials')).toBe('district/113');
    expect(shareImageKey('/school/20345/academic')).toBe('school/20345');
    expect(shareImageKey('/state/financials')).toBe('state/financials');
    expect(shareImageKey('/state')).toBe('default');
    expect(shareImageKey('/about')).toBe('default');
  });

  it('describes the image for screen readers', () => {
    const image = { key: 'district/113', title: 'Conway School District', place: 'New Hampshire', photo: 'schools/20345.jpg', figures: shareFigures(groups(STUDENTS, COST), 'district') };
    expect(shareImageAlt(image)).toBe('Conway School District, New Hampshire. Students 1,022 (2025–26). Cost per Student $26,469 (2024–25; statewide $22,699).');
  });

  describe('photos', () => {
    const INDEX: SiteIndex = {
      districts: [
        { id: 113, name: 'Conway', sau_id: 9, towns: [1], grades: [] },
        { id: 5, name: 'Albany', sau_id: 9, towns: [2], grades: [] },
        { id: 7, name: 'Chatham', sau_id: 9, towns: [3], grades: [] },
      ],
      schools: [
        { id: 20345, name: 'Kennett High School', district_id: 113, town_id: 1, grades: [], kind: 'district', latest_enrollment: { total: 641 } },
        { id: 20050, name: 'A. Crosby Kennett Middle School', district_id: 113, town_id: 1, grades: [], kind: 'district', latest_enrollment: { total: 308 } },
        { id: 29000, name: 'Robert Frost Charter School', district_id: 750, town_id: 1, grades: [], kind: 'charter', latest_enrollment: { total: 900 } },
      ],
      towns: [{ id: 1, name: 'Conway' }, { id: 2, name: 'Albany' }, { id: 3, name: 'Chatham' }],
    };
    const photoOf = (photos: string[], key: string) => shareImages(INDEX, {}, new Set(photos)).find(image => image.key === key)!.photo;

    it("gives a district its largest school's photo, then the next-largest school's, and never a charter school's", () => {
      expect(photoOf(['schools/20345.jpg', 'schools/20050.jpg', 'schools/29000.jpg'], 'district/113')).toBe('schools/20345.jpg');
      expect(photoOf(['schools/20050.jpg', 'schools/29000.jpg'], 'district/113')).toBe('schools/20050.jpg');
      expect(photoOf(['schools/29000.jpg', 'town-halls/113.jpg'], 'district/113')).toBe('generic.jpg');
    });

    it('gives a district without schools its town hall, and a school without a photo the generic one', () => {
      expect(photoOf(['town-halls/5.jpg'], 'district/5')).toBe('town-halls/5.jpg');
      expect(photoOf([], 'district/7')).toBe('generic.jpg');
      expect(photoOf([], 'school/20050')).toBe('generic.jpg');
    });

    it('names a school with its town under it, and covers the statewide topics and the default', () => {
      const images = shareImages(INDEX, {}, new Set());
      expect(images.find(image => image.key === 'school/20345')).toMatchObject({ title: 'Kennett High School', place: 'Conway, New Hampshire' });
      expect(images.map(image => image.key)).toEqual(expect.arrayContaining(['state/financials', 'state/academic', 'default']));
      expect(images.map(image => image.key)).not.toContain('state/overview');
    });
  });
});
