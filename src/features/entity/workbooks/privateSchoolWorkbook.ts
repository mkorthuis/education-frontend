import { asFraction, COUNT, DOLLARS, ExcelSheet, notesSheet, PERCENT } from '@/features/state/utils/excel';
import { formatSchoolYear } from '@/features/state/utils/stateMetrics';
import { enrollmentYears, studentsByYear } from '@/features/school/utils/privateKeyFigures';
import { latestReturn, longDate, rateCost, rateKind } from '@/features/school/utils/privateSchool';
import type { PrivateSchoolData } from '@/services/api/endpoints/privateSchools';

// A private school's page as a workbook: a sheet for each source the school has rows in, every year
// of each, then notes on where each comes from

export const privateSchoolWorkbook = (name: string, data: PrivateSchoolData): ExcelSheet[] => {
  const { reports, survey, form990, efa } = data;
  const students = studentsByYear(data.enrollment, reports);
  const fromEnrollmentReport = enrollmentYears(data.enrollment);
  const gradeIds = [...new Set(fromEnrollmentReport.flatMap(row => row.grades.map(grade => grade.grade_id)))].sort((a, b) => a - b);
  const gradeNames = new Map(fromEnrollmentReport.flatMap(row => row.grades.map(grade => [grade.grade_id, grade.grade_name] as const)));
  const tuition = data.tuition.filter(row => row.status === 'published');
  const filed = latestReturn(form990) ? form990!.returns : [];
  const filer = form990?.status === 'operator_return' && form990.organization ? ` of ${form990.organization.name}` : '';
  const sheets: ExcelSheet[] = [];

  if (students.length) {
    sheets.push({
      name: 'Students',
      subtitle: fromEnrollmentReport.length
        ? '# of students on October 1, from the state\'s nonpublic school enrollment report'
        : '# of students, from the school\'s restraint and seclusion reports to the state',
      columns: [{ header: 'School Year', width: 14 }, { header: 'Students', format: COUNT }],
      rows: students.map(({ year, value }) => [formatSchoolYear(year), value]),
    });
  }
  if (fromEnrollmentReport.length) {
    const ungraded = (key: 'ungraded_elementary' | 'ungraded_secondary', label: string) =>
      fromEnrollmentReport.some(row => row[key] > 0) ? [[label, ...fromEnrollmentReport.map(row => row[key])]] : [];
    sheets.push({
      name: 'Students by Grade',
      subtitle: '# of students on October 1, from the state\'s nonpublic school enrollment report',
      columns: [{ header: 'Grade', width: 20 }, ...fromEnrollmentReport.map(row => ({ header: formatSchoolYear(row.year), format: COUNT }))],
      rows: [
        ...gradeIds.map(gradeId => [
          gradeNames.get(gradeId) ?? '',
          ...fromEnrollmentReport.map(row => row.grades.find(grade => grade.grade_id === gradeId)?.enrollment ?? null),
        ]),
        ...ungraded('ungraded_elementary', 'Ungraded elementary'),
        ...ungraded('ungraded_secondary', 'Ungraded secondary'),
      ],
      totalRow: ['All Grades', ...fromEnrollmentReport.map(row => row.total)],
    });
  }
  if (tuition.length) {
    const latest = tuition[tuition.length - 1];
    sheets.push({
      name: 'Tuition',
      title: 'Tuition and Fees',
      subtitle: `A year, as the school publishes it on its website (${latest.source_url}), read ${longDate(latest.retrieved_on)}`
        + (latest.with_aid ? `. ${latest.with_aid} get financial aid.` : ''),
      columns: [
        { header: 'School Year', width: 12 },
        { header: 'Grades', width: 28, wrap: true },
        { header: 'Rate', width: 30, wrap: true },
        { header: 'Tuition', format: DOLLARS },
        { header: 'Required Fees', width: 14, format: DOLLARS },
        { header: 'Total', format: DOLLARS },
        { header: 'Other Fees and Notes', width: 60, wrap: true },
      ],
      rows: tuition.flatMap(year => year.rates.map(rate => [
        formatSchoolYear(year.year),
        rate.band,
        rateKind(rate),
        rate.tuition,
        rate.required_fee ?? 'Not listed',
        rate.required_fee === null ? null : rateCost(rate),
        [rate.fee_note, rate.rate_note].filter(Boolean).join(' '),
      ])),
    });
  }
  if (efa?.payments.length) {
    sheets.push({
      name: 'EFA Payments',
      title: 'Paid With Education Freedom Accounts',
      subtitle: 'From the Children\'s Scholarship Fund\'s EFA expenditure reports, by school year and what the money paid for',
      columns: [{ header: 'School Year', width: 12 }, { header: 'Paid For', width: 60, wrap: true }, { header: 'Amount', width: 14, format: DOLLARS }],
      rows: efa.payments.map(payment => [formatSchoolYear(payment.year), payment.category_name, payment.amount]),
    });
  }
  if (efa?.served.length) {
    sheets.push({
      name: 'EFA Students',
      title: 'Students Using an Education Freedom Account',
      subtitle: 'From the Children\'s Scholarship Fund\'s list of students each provider served, by calendar year',
      columns: [{ header: 'Calendar Year', width: 14 }, { header: 'Students', format: COUNT }],
      rows: efa.served.map(row => [row.calendar_year, row.students]),
    });
  }
  if (survey.length) {
    sheets.push({
      name: 'Private School Survey',
      title: 'NCES Private School Survey',
      subtitle: 'The school\'s answers to the National Center for Education Statistics\' survey, every two years',
      columns: [
        { header: 'School Year', width: 12 },
        { header: 'Students (K-12)', width: 16, format: COUNT },
        { header: 'With Preschool', width: 16, format: COUNT },
        { header: 'Full-Time Teachers', width: 18, format: '#,##0.0' },
        { header: 'Students per Teacher', width: 20, format: '0.0' },
        { header: 'Seniors the Year Before', width: 22, format: COUNT },
        { header: 'To 4-Year College', width: 18, format: PERCENT },
      ],
      rows: survey.map(row => [
        formatSchoolYear(row.year), row.students, row.students_with_preschool, row.teachers_fte, row.students_per_teacher,
        row.seniors_prior_year, asFraction(row.to_four_year_college_pct),
      ]),
    });
  }
  if (filed.length) {
    sheets.push({
      name: 'Finances',
      title: `Finances${filer} (IRS Form 990)`,
      subtitle: 'From the IRS Form 990 returns, by the fiscal year each covers',
      columns: [
        { header: 'Fiscal Year Ending', width: 20 },
        { header: 'Form', width: 8 },
        { header: 'Total Revenue', width: 16, format: DOLLARS },
        { header: 'Tuition and Fees', width: 16, format: DOLLARS },
        { header: 'Gifts', width: 14, format: DOLLARS },
        { header: 'Total Spending', width: 16, format: DOLLARS },
        { header: 'Staff Pay and Benefits', width: 20, format: DOLLARS },
        { header: 'Net Assets', width: 16, format: DOLLARS },
        { header: 'Total Assets', width: 16, format: DOLLARS },
        { header: 'Total Liabilities', width: 16, format: DOLLARS },
        { header: 'Employees', format: COUNT },
      ],
      rows: filed.map(row => [
        // The fiscal year by its last day: "June 30, 2025"
        longDate(row.tax_period_end), row.form, row.total_revenue,
        row.revenue_lines.filter(line => line.category === 'tuition').reduce((sum, line) => sum + line.amount, 0) || null,
        row.contributions, row.total_expenses, row.salaries_benefits, row.net_assets_eoy, row.total_assets_eoy,
        row.total_liabilities_eoy, row.employees,
      ]),
    });
  }
  if (reports.length) {
    sheets.push({
      name: 'Safety',
      title: 'Restraints and Seclusions',
      subtitle: 'As the school reported them to the state, with the students it reported',
      columns: [
        { header: 'School Year', width: 12 },
        { header: 'Restraints', format: COUNT },
        { header: 'Seclusions', format: COUNT },
        { header: 'Students', format: COUNT },
      ],
      rows: reports.map(row => [formatSchoolYear(row.year), row.restraint_reports, row.seclusion_reports, row.enrollment]),
    });
  }

  sheets.push(notesSheet(`${name}, a private school`, [
    'New Hampshire requires private schools to report enrollment and limited safety data. It does not require test scores, finances or graduation figures; the other sheets come from other public records.',
    'Students: the NH Department of Education\'s nonpublic school enrollment report, as of October 1 each year. For a school that report lists with no students in its latest year, the students the school reported with its restraints and seclusions.',
    'Tuition: the school\'s own website, read on the date given. Required fees are those every student pays the school each year; other fees, such as one-time, per-family or optional ones, are in the notes column.',
    'Education Freedom Accounts: the Children\'s Scholarship Fund\'s EFA expenditure reports and its list of students each provider served. Students are listed only for providers that served 10 or more.',
    'Private School Survey: the National Center for Education Statistics\' Private School Survey, which private schools answer every two years. The college share is of the seniors the year before the survey.',
    'Finances: the IRS Form 990 returns of the school, or of the organization that runs it, which may cover more than the school.',
    'Safety: the NH Department of Education\'s nonpublic school restraint and seclusion reports.',
  ]));
  return sheets;
};
