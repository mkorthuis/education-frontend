import React from 'react';
import { Box, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useMediaQuery, useTheme } from '@mui/material';
import { MetricTile, Note, TileGroup, TileGroupPair } from '@/components/ds';
import SharedEnrollmentDetails from '@/components/ui/enrollment/SharedEnrollmentDetails';
import TrendChart from '@/features/state/components/TrendChart';
import { formatDollarsShort, shortYear, tileDelta } from '@/features/state/utils/phrases';
import { changeSince, formatCompact, formatCount, formatSchoolYear, mergeSeries, REMOTE_BAND, tileChange, tileTrend } from '@/features/state/utils/stateMetrics';
import { OverviewGrid, OverviewSection, OverviewTitle, PHONE_SPACING } from '@/features/entity/overview/OverviewParts';
import type { School, Town } from '@/store/slices/locationSlice';
import { color, READING_WIDTH } from '@/theme/tokens';
import { formatGradesDisplay, schoolTown } from '@/utils/formatting';
import { PrivateSchoolProfile as Profile, privateProfile, privateSchoolLabel } from '../utils/privateProfiles';

// A private school's page: one page, not the public school's overview and its tabs, since the state
// collects so little from private schools that most tabs would be empty. Its facts from the state's
// school list, then the figures that exist for it (see privateProfiles), what the state does and
// doesn't collect from private schools, how to reach it, and where each figure comes from.

const NHED_RESTRAINT_URL = 'https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/restraint-and-seclusion';
const CSF_SERVED_URL = 'https://nh.scholarshipfund.org/wp-content/uploads/2026/01/calendar_year_number_served_2025.pdf';
const PSS_URL = 'https://nces.ed.gov/surveys/pss/pssdata.asp';

const GRADE_NAMES = ['Preschool', 'Kindergarten', ...Array.from({ length: 12 }, (_, n) => `Grade ${n + 1}`)];

/** The line under the title: its town, what kind of private school it is and, from tablets up, its grades */
const privateFacts = (school: School, towns: Town[], phone: boolean): React.ReactNode => {
  const town = schoolTown(school, towns);
  const grades = formatGradesDisplay(school);
  return [town && `Located in ${town}`, privateSchoolLabel(school), !phone && grades && `Grades ${grades}`].filter(Boolean).join(' · ');
};

const PrivateSchoolNote: React.FC = () => (
  <Box sx={PHONE_SPACING.section}>
    <Note title="About Private Schools">
      Private schools charge tuition and are run by their own boards, churches or companies, not by a school district.
      New Hampshire requires them to report their enrollment and any restraint or seclusion of a student, but not test
      scores, graduation, discipline or finances, so this page has fewer figures than a public school&apos;s. Eligible
      families can use an Education Freedom Account (EFA) to pay tuition.
    </Note>
  </Box>
);

// ---------------------------------------------------------------- Key figures

const KeyFigures: React.FC<{ profile: Profile }> = ({ profile }) => {
  const { enrollment, efaStudents, survey, finances, restraintSeclusion } = profile;
  const students = enrollment.map(({ year, students: value }) => ({ year, value }));
  const latest = students[students.length - 1];
  const fiscalYear = Number(finances.yearEnd.slice(0, 4));
  // The change on the 990's two years, as the public tiles show theirs: "↑ 8% since 23/24"
  const sincePrior = (now: number, then: number) =>
    tileDelta(changeSince([{ year: fiscalYear - 1, value: then }, { year: fiscalYear, value: now }], 1), { unit: 'percent' });
  const share = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;
  const safety = restraintSeclusion[restraintSeclusion.length - 1];
  const since = shortYear(restraintSeclusion[0].year);
  const noneSince = (key: 'restraints' | 'seclusions') => restraintSeclusion.every(row => row[key] === 0) ? `None reported since ${since}` : undefined;

  return (
    <>
      <TileGroup title="Students" sx={PHONE_SPACING.section}>
        <MetricTile
          label="Students"
          value={formatCount(latest.value)}
          period={shortYear(latest.year)}
          delta={tileDelta(tileChange(students), { unit: 'percent' })}
          trend={tileTrend(students)}
          detail="Reported to the state"
        />
        <MetricTile
          label="Students Using an EFA"
          shortLabel="EFA Students"
          value={formatCount(efaStudents.students)}
          period={String(efaStudents.calendarYear)}
          detail={['Calendar year', 'From the EFA program (draft)']}
          shortDetail="EFA program (draft)"
        />
        <MetricTile
          label="Students per Teacher"
          value={survey.studentsPerTeacher.toFixed(1)}
          period={shortYear(survey.year)}
          detail={[`${survey.teachers} full-time teachers`, 'Reported by the school']}
          shortDetail="Reported by the school"
        />
        <MetricTile
          label="Graduates to 4-Year College"
          shortLabel="To 4-Year College"
          value={`${survey.toFourYearCollege}%`}
          period={shortYear(survey.year - 1)}
          detail={[`${survey.seniors} seniors that year`, 'Reported by the school']}
          shortDetail="Reported by the school"
        />
      </TileGroup>
      <TileGroup title="Finances (IRS Form 990)" sx={PHONE_SPACING.section}>
        <MetricTile
          label="Total Revenue"
          shortLabel="Revenue"
          value={formatDollarsShort(finances.totalRevenue, 2)}
          period={shortYear(fiscalYear)}
          delta={sincePrior(finances.totalRevenue, finances.priorTotalRevenue)}
          detail={[`${share(finances.tuitionAndFees, finances.totalRevenue)} tuition and fees`, `${share(finances.contributions, finances.totalRevenue)} gifts`]}
        />
        <MetricTile
          label="Total Spending"
          shortLabel="Spending"
          value={formatDollarsShort(finances.totalExpenses, 2)}
          period={shortYear(fiscalYear)}
          delta={sincePrior(finances.totalExpenses, finances.priorTotalExpenses)}
          detail={`Surplus of ${formatCompact(finances.totalRevenue - finances.totalExpenses, '$')}`}
        />
        <MetricTile
          label="Staff Pay and Benefits"
          shortLabel="Staff Pay"
          value={formatDollarsShort(finances.salariesAndBenefits, 2)}
          period={shortYear(fiscalYear)}
          detail={[`${share(finances.salariesAndBenefits, finances.totalExpenses)} of spending`, `${finances.employees} employees`]}
        />
        <MetricTile
          label="Net Assets"
          value={formatDollarsShort(finances.netAssets, 2)}
          period={shortYear(fiscalYear)}
          detail={[`Assets ${formatCompact(finances.totalAssets, '$')}`, `Liabilities ${formatCompact(finances.totalLiabilities, '$')}`]}
        />
      </TileGroup>
      <TileGroupPair>
        <TileGroup title="Safety" half sx={PHONE_SPACING.section}>
          <MetricTile label="Restraints" value={formatCount(safety.restraints)} period={shortYear(safety.year)} detail={noneSince('restraints')} />
          <MetricTile label="Seclusions" value={formatCount(safety.seclusions)} period={shortYear(safety.year)} detail={noneSince('seclusions')} />
        </TileGroup>
      </TileGroupPair>
    </>
  );
};

// ---------------------------------------------------------------- Enrollment

const ENROLLMENT_SERIES = [{ key: 'students', name: 'Students' }];

/** Students each year, as reported to the state, beside the latest year's students by grade */
const Enrollment: React.FC<{ profile: Profile }> = ({ profile }) => {
  const rows = mergeSeries({ students: profile.enrollment.map(({ year, students }) => ({ year, value: students })) });
  const { year, source, students } = profile.enrollmentByGrade;
  const gradeRows = Object.entries(students)
    .map(([gradeId, studentCount]) => ({ gradeId: Number(gradeId), gradeName: GRADE_NAMES[Number(gradeId) - 1], studentCount }))
    .sort((a, b) => a.gradeId - b.gradeId);
  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2, mb: { xs: 2.5, sm: 4 } }}>
      <Box sx={{ flex: { md: 1 }, width: '100%' }}>
        <TrendChart
          title="Students"
          subtitle="# of students on October 1, preschool included"
          data={rows}
          series={ENROLLMENT_SERIES}
          format={formatCount}
          axisFormat={value => formatCompact(value)}
          axis="fit"
          bands={REMOTE_BAND}
          note="As reported to the state."
        />
      </Box>
      <Box sx={{ flex: { md: 1 }, width: '100%' }}>
        <SharedEnrollmentDetails
          title="Students By Grade"
          subtitle={`From the ${source}, which adds up to the state's count`}
          enrollmentRows={gradeRows}
          availableYears={[year]}
          selectedYear={year}
          onYearChange={() => undefined}
        />
      </Box>
    </Box>
  );
};

// ---------------------------------------------------------------- What the state collects

// What New Hampshire collects from public and private schools, with the law for the private side
const COLLECTED: { topic: string; publicSchools: string; privateSchools: string }[] = [
  { topic: 'Enrollment each October', publicSchools: 'Yes', privateSchools: 'Yes (Ed 402.01)' },
  { topic: 'Restraint and seclusion', publicSchools: 'Yes', privateSchools: 'Yes (RSA 126-U)' },
  { topic: 'State test scores', publicSchools: 'Yes', privateSchools: 'No. Private schools may give the tests; no results are published (RSA 193-C:6)' },
  { topic: 'Graduation and dropouts', publicSchools: 'Yes', privateSchools: 'No' },
  { topic: 'Bullying, discipline and attendance', publicSchools: 'Yes', privateSchools: 'No (RSA 193-F, RSA 193:13)' },
  { topic: 'Spending and staff pay', publicSchools: 'Yes', privateSchools: 'No. Nonprofit schools file an IRS Form 990; church schools don\'t have to' },
];

const WhatTheStateCollects: React.FC = () => (
  <TableContainer sx={{ maxWidth: READING_WIDTH, mb: { xs: 2.5, sm: 4 } }}>
    <Table size="small" aria-label="What New Hampshire collects from public and private schools">
      <TableHead>
        <TableRow>
          <TableCell sx={{ fontWeight: 600 }}>The state collects</TableCell>
          <TableCell sx={{ fontWeight: 600 }}>Public schools</TableCell>
          <TableCell sx={{ fontWeight: 600 }}>Private schools</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {COLLECTED.map(row => (
          <TableRow key={row.topic}>
            <TableCell component="th" scope="row">{row.topic}</TableCell>
            <TableCell>{row.publicSchools}</TableCell>
            <TableCell>{row.privateSchools}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </TableContainer>
);

// ---------------------------------------------------------------- Contact and sources

const Contact: React.FC<{ school: School }> = ({ school }) => {
  const principal = [school.principal_first_name, school.principal_last_name].filter(Boolean).join(' ');
  return (
    <Box sx={{ mb: { xs: 2.5, sm: 4 } }}>
      {school.address1 && <Typography variant="body1">{school.address1}</Typography>}
      {school.address2 && <Typography variant="body1">{school.address2}</Typography>}
      <Typography variant="body1">{school.city}{school.city && school.state ? ', ' : ''}{school.state} {school.zip}</Typography>
      {school.phone && <Typography variant="body1" gutterBottom>{school.phone}</Typography>}
      {principal && (
        <Typography variant="body1" gutterBottom>
          Principal: {principal}
          {school.email && <> · <Link href={`mailto:${school.email}`}>{school.email}</Link></>}
        </Typography>
      )}
      {school.webpage && (
        <Typography variant="body1">
          <Link href={school.webpage} target="_blank" rel="noopener noreferrer">{school.webpage.replace(/^https?:\/\/(www\.)?/, '')}</Link>
        </Typography>
      )}
    </Box>
  );
};

const Sources: React.FC<{ profile: Profile }> = ({ profile }) => {
  const { finances, efaStudents, survey } = profile;
  const fiscalYear = Number(finances.yearEnd.slice(0, 4));
  const sources: { figures: string; source: React.ReactNode }[] = [
    {
      figures: 'Students and safety',
      source: <>New Hampshire Department of Education: nonpublic school enrollment by grade, and the <Link href={NHED_RESTRAINT_URL} target="_blank" rel="noopener noreferrer">nonpublic school restraint and seclusion reports</Link>, {formatSchoolYear(profile.enrollment[0].year)} to {formatSchoolYear(profile.enrollment[profile.enrollment.length - 1].year)}.</>,
    },
    {
      figures: 'Students using an EFA',
      source: <>Children&apos;s Scholarship Fund NH, which runs the EFA program: <Link href={CSF_SERVED_URL} target="_blank" rel="noopener noreferrer">students served in {efaStudents.calendarYear}</Link>, marked draft. It lists schools with 10 or more.</>,
    },
    {
      figures: 'Students by grade, teachers and college',
      source: <>The school&apos;s answers to the <Link href={PSS_URL} target="_blank" rel="noopener noreferrer">NCES Private School Survey</Link>, {formatSchoolYear(survey.year)}.</>,
    },
    {
      figures: 'Finances',
      source: <>The school&apos;s IRS Form 990 for July {fiscalYear - 1} to June {fiscalYear} (EIN {finances.ein}). <Link href={finances.filingsUrl} target="_blank" rel="noopener noreferrer">Its filings on ProPublica</Link>.</>,
    },
  ];
  return (
    <Box component="dl" sx={{ maxWidth: READING_WIDTH, m: 0, mb: { xs: 2.5, sm: 4 } }}>
      {sources.map(({ figures, source }) => (
        <Box key={figures} sx={{ mb: 1.5 }}>
          <Typography component="dt" variant="body2" sx={{ fontWeight: 600 }}>{figures}</Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, color: color.textMuted }}>{source}</Typography>
        </Box>
      ))}
    </Box>
  );
};

// ---------------------------------------------------------------- The page

const PrivateSchoolProfile: React.FC<{ school: School; towns: Town[] }> = ({ school, towns }) => {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const profile = privateProfile(school.id);
  return (
    <>
      <OverviewTitle title={school.name} facts={privateFacts(school, towns, isPhone)} />
      <PrivateSchoolNote />
      {profile && (
        <>
          <OverviewSection id="key-figures-heading" title="Key School Figures" wide>
            <KeyFigures profile={profile} />
          </OverviewSection>
          <OverviewSection id="enrollment-heading" title="Enrollment" wide>
            <Enrollment profile={profile} />
          </OverviewSection>
        </>
      )}
      <OverviewGrid twoColumns>
        <OverviewSection id="collected-heading" title="What the State Collects">
          <WhatTheStateCollects />
        </OverviewSection>
        <OverviewSection id="contact-heading" title="Contact">
          <Contact school={school} />
        </OverviewSection>
      </OverviewGrid>
      {profile && (
        <OverviewSection id="sources-heading" title="Sources" wide>
          <Sources profile={profile} />
        </OverviewSection>
      )}
    </>
  );
};

export default PrivateSchoolProfile;
