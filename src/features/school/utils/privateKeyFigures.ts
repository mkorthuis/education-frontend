import type { TileGroupModel, TileModel } from '@/features/entity/overview/tileModels';
import { formatDollarsShort, shortYear, tileDelta } from '@/features/state/utils/phrases';
import { changeSince, formatCompact, formatCount, formatDollars, tileChange, tileTrend, YearValue } from '@/features/state/utils/stateMetrics';
import type {
  PrivateSchoolData, PrivateSchoolEfa, PrivateSchoolEnrollment, PrivateSchoolForm990, PrivateSchoolReport,
  PrivateSchoolReturn, PrivateSchoolTuition,
} from '@/services/api/endpoints/privateSchools';
import { fiscalYear, headlineRates, latestReturn, latestTuition, rateCost, ratesDifferBy } from './privateSchool';

// A private school's key figures as tile models: its page draws them, and the pages written at build
// time (src/seo) print them. No React here, so the build can use it.

/**
 * The state's enrollment report's years with students, for a school it counts students at in its
 * latest year. It lists some schools, mostly special-education schools, with none in years their
 * restraint and seclusion reports count students; those schools get none.
 */
export const enrollmentYears = (enrollment: PrivateSchoolEnrollment[]): PrivateSchoolEnrollment[] =>
  enrollment[enrollment.length - 1]?.total ? enrollment.filter(row => row.total > 0) : [];

/** Students each year on October 1, from the state's enrollment report, or else from its restraint and seclusion reports */
export const studentsByYear = (enrollment: PrivateSchoolEnrollment[], reports: PrivateSchoolReport[]): YearValue[] => {
  const counted = enrollmentYears(enrollment);
  return counted.length
    ? counted.map(({ year, total }) => ({ year, value: total }))
    : reports.flatMap(({ year, enrollment: students }) => (students ? [{ year, value: students }] : []));
};

/** EFA money paid each school year for tuition and fees here, alone or with something else */
const efaTuitionByYear = (efa: PrivateSchoolEfa | null): YearValue[] => {
  const totals = new Map<number, number>();
  efa?.payments
    .filter(payment => payment.category_code.split('+').includes('private_school'))
    .forEach(({ year, amount }) => totals.set(year, (totals.get(year) ?? 0) + amount));
  return [...totals].map(([year, value]) => ({ year, value })).sort((a, b) => a.year - b.year);
};

const latestWith = <T,>(rows: T[], has: (row: T) => boolean): T | undefined => [...rows].reverse().find(has);

const lines = (...kept: (string | false | null | undefined)[]): string[] => kept.filter((line): line is string => Boolean(line));

// A private school has one page, its overview, which every tile belongs to
const tile = (fields: Omit<TileModel, 'page'>): TileModel => ({ ...fields, page: 'overview' });

const present = (tiles: (TileModel | false | null | undefined)[]): TileModel[] => tiles.filter((one): one is TileModel => Boolean(one));

/** The latest Form 990 of the school, or of the operator whose return covers it */
const financeTiles = (form990: PrivateSchoolForm990, filed: PrivateSchoolReturn): TileGroupModel => {
  const { year, calendar, label } = fiscalYear(filed.tax_period_end);
  // The change on the return's two years, as the public tiles show theirs: "↑ 8% since 23/24" (or "since 2023")
  const sincePrior = (now: number | null, then: number | null) => {
    if (now === null || then === null) return undefined;
    const delta = tileDelta(changeSince([{ year: year - 1, value: then }, { year, value: now }], 1), { unit: 'percent' });
    return delta && calendar ? { ...delta, since: String(year - 1), spoken: delta.spoken.replace(/since .+$/, `since ${year - 1}`) } : delta;
  };
  const share = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;
  const { total_revenue: revenue, total_expenses: spending, salaries_benefits: staffPay, net_assets_eoy: netAssets } = filed;
  const tuition = filed.revenue_lines.filter(line => line.category === 'tuition').reduce((sum, line) => sum + line.amount, 0);
  const gifts = filed.contributions ?? 0;
  const revenueDetail = revenue !== null && revenue > 0
    ? lines(tuition > 0 && `${share(tuition, revenue)} tuition and fees`, gifts > 0 && `${share(gifts, revenue)} gifts`)
    : [];
  const filer = form990.status === 'operator_return' && form990.organization ? ` of ${form990.organization.name}` : '';
  return {
    title: `Finances${filer} (IRS Form 990)`,
    tiles: present([
      revenue !== null && tile({
        key: 'revenue',
        label: 'Total Revenue',
        shortLabel: 'Revenue',
        value: formatDollarsShort(revenue, 2),
        period: label,
        delta: sincePrior(revenue, filed.prior_total_revenue),
        detail: revenueDetail.length ? revenueDetail : undefined,
      }),
      spending !== null && tile({
        key: 'spending',
        label: 'Total Spending',
        shortLabel: 'Spending',
        value: formatDollarsShort(spending, 2),
        period: label,
        delta: sincePrior(spending, filed.prior_total_expenses),
        detail: revenue !== null ? `${revenue < spending ? 'Deficit' : 'Surplus'} of ${formatCompact(Math.abs(revenue - spending), '$')}` : undefined,
      }),
      staffPay !== null && tile({
        key: 'staff-pay',
        label: 'Staff Pay and Benefits',
        shortLabel: 'Staff Pay',
        value: formatDollarsShort(staffPay, 2),
        period: label,
        detail: lines(spending ? `${share(staffPay, spending)} of spending` : null, filed.employees ? `${formatCount(filed.employees)} employees` : null),
      }),
      netAssets !== null && tile({
        key: 'net-assets',
        label: 'Net Assets',
        value: formatDollarsShort(netAssets, 2),
        period: label,
        detail: filed.total_assets_eoy !== null && filed.total_liabilities_eoy !== null
          ? [`Assets ${formatCompact(filed.total_assets_eoy, '$')}`, `Liabilities ${formatCompact(filed.total_liabilities_eoy, '$')}`]
          : undefined,
      }),
    ]),
  };
};

/** A year's cost: one rate, or from the lowest to the highest of a family's rates, with any required fee */
const tuitionTile = (tuition: PrivateSchoolTuition): TileModel => {
  const rates = headlineRates(tuition.rates);
  const costs = rates.map(rateCost);
  const [lowest, highest] = [Math.min(...costs), Math.max(...costs)];
  // On phones in thousands, the unit once, to fit on one line: "$10.5–15.8K"
  const thousands = (value: number) => (value / 1000).toFixed(1);
  const differBy = ratesDifferBy(rates);
  const aid = tuition.with_aid && `${tuition.with_aid} get financial aid`;
  return tile({
    key: 'tuition',
    label: rates.some(rate => (rate.required_fee ?? 0) > 0) ? 'Tuition and Fees' : 'Tuition',
    shortLabel: 'Tuition',
    value: lowest === highest ? formatDollars(lowest) : `${formatDollars(lowest)}–${formatDollars(highest)}`,
    shortValue: lowest === highest ? `$${thousands(lowest)}K` : `$${thousands(lowest)}–${thousands(highest)}K`,
    period: shortYear(tuition.year),
    detail: lines(`A year${differBy ? `, ${differBy}` : ''}`, rates.some(rate => rate.required_fee === null) && 'Plus fees not listed', aid),
    shortDetail: aid || undefined,
  });
};

/** A private school's key figures, each where it has them: students, finances, tuition and safety */
export const privateSchoolTileGroups = (data: PrivateSchoolData): TileGroupModel[] => {
  const { reports, enrollment, survey, form990, efa } = data;
  const students = studentsByYear(enrollment, reports);
  const latest = students[students.length - 1];
  const efaStudents = efa?.served[efa.served.length - 1];
  const efaTuition = efaTuitionByYear(efa);
  const latestEfa = efaTuition[efaTuition.length - 1];
  const staffing = latestWith(survey, row => row.students_per_teacher !== null);
  const college = latestWith(survey, row => row.to_four_year_college_pct !== null);
  const filed = latestReturn(form990);
  const tuition = latestTuition(data.tuition);
  const published = tuition?.status === 'published' && tuition.rates.length > 0 ? tuition : undefined;
  const safety = reports[reports.length - 1];
  // "None reported since 18/19": every report of the school's shows none, counted from the start of its
  // latest unbroken run of yearly reports (a year it's missing from says nothing either way)
  const noneSince = (key: 'restraint_reports' | 'seclusion_reports') => {
    if (!reports.every(row => row[key] === 0)) return undefined;
    let first = reports.length - 1;
    while (first > 0 && reports[first - 1].year === reports[first].year - 1) first--;
    return `None reported since ${shortYear(reports[first].year)}`;
  };

  const groups: TileGroupModel[] = [
    {
      title: 'Students',
      tiles: present([
        latest && tile({
          key: 'students',
          label: 'Students',
          value: formatCount(latest.value),
          period: shortYear(latest.year),
          delta: tileDelta(tileChange(students), { unit: 'percent' }),
          trend: tileTrend(students),
          detail: 'Reported to the state',
        }),
        efaStudents && tile({
          key: 'efa-students',
          label: 'Students Using an EFA',
          shortLabel: 'EFA Students',
          value: formatCount(efaStudents.students),
          period: String(efaStudents.calendar_year),
          detail: 'From the EFA program',
          shortDetail: 'EFA program',
        }),
        staffing && tile({
          key: 'students-per-teacher',
          label: 'Students per Teacher',
          value: staffing.students_per_teacher!.toFixed(1),
          period: shortYear(staffing.year),
          detail: lines(staffing.teachers_fte !== null && `${staffing.teachers_fte} full-time teachers`, 'Reported by the school'),
          shortDetail: 'Reported by the school',
        }),
        college && tile({
          key: 'college',
          label: 'Graduates to 4-Year College',
          shortLabel: 'To 4-Year College',
          value: `${college.to_four_year_college_pct}%`,
          // Of the seniors the year before the survey
          period: shortYear(college.year - 1),
          detail: lines(college.seniors_prior_year !== null && `${college.seniors_prior_year} seniors that year`, 'Reported by the school'),
          shortDetail: 'Reported by the school',
        }),
      ]),
    },
    ...(form990 && filed ? [financeTiles(form990, filed)] : []),
    {
      title: 'Tuition',
      half: true,
      tiles: present([
        published && tuitionTile(published),
        latestEfa && tile({
          key: 'efa-payments',
          label: 'Paid With EFAs',
          shortLabel: 'EFA Payments',
          value: formatDollars(latestEfa.value),
          shortValue: formatCompact(latestEfa.value, '$'),
          period: shortYear(latestEfa.year),
          delta: tileDelta(tileChange(efaTuition), { unit: 'percent' }),
          trend: tileTrend(efaTuition),
          detail: ['For tuition and fees', 'From the EFA program'],
          shortDetail: 'EFA program',
        }),
      ]),
    },
    {
      title: 'Safety',
      half: true,
      tiles: safety ? [
        tile({ key: 'restraints', label: 'Restraints', value: formatCount(safety.restraint_reports), period: shortYear(safety.year), detail: noneSince('restraint_reports') }),
        tile({ key: 'seclusions', label: 'Seclusions', value: formatCount(safety.seclusion_reports), period: shortYear(safety.year), detail: noneSince('seclusion_reports') }),
      ] : [],
    },
  ];
  return groups.filter(group => group.tiles.length > 0);
};

/** Each private school's data from the endpoints' lists for all of them (oldest year first, as they come) */
export const privateSchoolDataBySchool = (lists: {
  reports: PrivateSchoolReport[];
  enrollment: PrivateSchoolEnrollment[];
  survey: PrivateSchoolData['survey'];
  form990: PrivateSchoolForm990[];
  tuition: PrivateSchoolTuition[];
  efa: PrivateSchoolEfa[];
}): Map<number, PrivateSchoolData> => {
  const schools = new Map<number, PrivateSchoolData>();
  const of = (schoolId: number) => {
    if (!schools.has(schoolId)) schools.set(schoolId, { reports: [], enrollment: [], survey: [], form990: null, tuition: [], efa: null });
    return schools.get(schoolId)!;
  };
  lists.reports.forEach(row => of(row.school_id).reports.push(row));
  lists.enrollment.forEach(row => of(row.school_id).enrollment.push(row));
  lists.survey.forEach(row => of(row.school_id).survey.push(row));
  lists.tuition.forEach(row => of(row.school_id).tuition.push(row));
  lists.form990.forEach(row => { of(row.school_id).form990 = row; });
  lists.efa.forEach(row => { of(row.school_id).efa = row; });
  return schools;
};
