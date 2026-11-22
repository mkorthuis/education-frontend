import React, { useState } from 'react';
import { Box, CircularProgress, Link, Typography, useMediaQuery, useTheme } from '@mui/material';
import { MetricTile, Note, TileGroup, TileGroupPair } from '@/components/ds';
import LoadErrorAlert from '@/components/ui/LoadErrorAlert';
import { PlaceName } from '@/components/ui/Untranslated';
import SharedEnrollmentDetails from '@/components/ui/enrollment/SharedEnrollmentDetails';
import type { TileGroupModel } from '@/features/entity/overview/tileModels';
import StateTable, { StateTableColumn } from '@/features/state/components/StateTable';
import TrendChart from '@/features/state/components/TrendChart';
import { shortYear } from '@/features/state/utils/phrases';
import { formatCompact, formatCount, formatDollars, mergeSeries, REMOTE_BAND, YearValue } from '@/features/state/utils/stateMetrics';
import { OverviewSection, OverviewTitle, PHONE_SPACING } from '@/features/entity/overview/OverviewParts';
import { entityFileName } from '@/features/entity/excel';
import { privateSchoolWorkbook } from '@/features/entity/workbooks/privateSchoolWorkbook';
import { downloadWorkbook } from '@/features/state/utils/excel';
import type { PrivateSchoolEnrollment, PrivateSchoolTuition, PrivateSchoolTuitionRate } from '@/services/api/endpoints/privateSchools';
import type { District, School, Town } from '@/store/slices/locationSlice';
import { formatGradesDisplay, schoolTown } from '@/utils/formatting';
import { useHostDistricts } from '../hooks/useHostDistricts';
import { usePrivateSchoolData } from '../hooks/usePrivateSchoolData';
import { hostedLocation } from './hostedLocation';
import { enrollmentYears, privateSchoolTileGroups, studentsByYear } from '../utils/privateKeyFigures';
import { latestTuition, longDate, privateSchoolLabel, rateCost, rateKind } from '../utils/privateSchool';

// A private school's page: one page, not the public school's overview and its tabs, since the state
// collects so little from private schools that most tabs would be empty. Its facts from the state's
// school list; its figures from each source that has them (its reports to the state, the NCES Private
// School Survey, its Form 990, its own website's tuition and the EFA program's reports), each tile or
// section left out where the school has none; and how to reach it.

/**
 * The line under the title: its town, linking the school districts serving it (see hostedLocation),
 * what kind of private school it is and, from tablets up, its grades
 */
const privateFacts = (school: School, towns: Town[], hosts: NonNullable<District>[], phone: boolean): React.ReactNode => {
  const grades = formatGradesDisplay(school);
  const facts = [hostedLocation(school, schoolTown(school, towns), hosts, phone), privateSchoolLabel(school), !phone && grades && `Grades ${grades}`]
    .filter(Boolean);
  return facts.map((fact, index) => <React.Fragment key={index}>{index > 0 && ' · '}{fact}</React.Fragment>);
};

const PrivateSchoolNote: React.FC = () => (
  <Box sx={PHONE_SPACING.section}>
    <Note title="About Private Schools">
      Data about private schools is limited. New Hampshire requires enrollment and limited safety data. It does not
      require test scores, finances or graduation metrics. Please contact the private school for more information.
    </Note>
  </Box>
);

// ---------------------------------------------------------------- Key figures

const TileGroupView: React.FC<{ group: TileGroupModel }> = ({ group }) => (
  <TileGroup title={group.title} half={group.half} sx={PHONE_SPACING.section}>
    {group.tiles.map(({ key, page, ...tile }) => <MetricTile key={key} {...tile} />)}
  </TileGroup>
);

/** The tile groups (see privateSchoolTileGroups), half-width groups two to a row */
const KeyFigures: React.FC<{ groups: TileGroupModel[] }> = ({ groups }) => {
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    if (!group.half) {
      rows.push(<TileGroupView key={i} group={group} />);
      continue;
    }
    const pair = groups[i + 1]?.half ? [group, groups[++i]] : [group];
    rows.push(<TileGroupPair key={i}>{pair.map(half => <TileGroupView key={half.title} group={half} />)}</TileGroupPair>);
  }
  return <>{rows}</>;
};

// ---------------------------------------------------------------- Tuition

/** Every rate the school publishes for the year, as it groups them, with its fees and the page they're from */
const Tuition: React.FC<{ school: School; tuition: PrivateSchoolTuition }> = ({ school, tuition }) => {
  if (tuition.status === 'not_published') {
    return (
      <Typography variant="body1" sx={{ mb: { xs: 2.5, sm: 4 } }}>
        <PlaceName>{school.name}</PlaceName> doesn't publish its tuition on its website. Please contact the school for its rates.
      </Typography>
    );
  }
  const { rates } = tuition;
  const hasFees = rates.some(rate => rate.required_fee !== 0);
  const columns: StateTableColumn<PrivateSchoolTuitionRate>[] = [
    { key: 'band', label: 'Grades' },
    ...(rates.some(rate => rateKind(rate)) ? [{ key: 'kind', label: 'Rate', value: rateKind, hideOnPhone: true }] : []),
    { key: 'tuition', label: 'Tuition', align: 'right' as const, format: rate => formatDollars(rate.tuition) },
    ...(hasFees ? [
      { key: 'required_fee', label: 'Required Fees', shortLabel: 'Fees', align: 'right' as const, hideOnPhone: true,
        format: (rate: PrivateSchoolTuitionRate) => (rate.required_fee === null ? 'Not listed' : formatDollars(rate.required_fee)) },
      { key: 'total', label: 'Total', align: 'right' as const, value: rateCost,
        format: (rate: PrivateSchoolTuitionRate) => (rate.required_fee === null ? `${formatDollars(rate.tuition)} + fees` : formatDollars(rateCost(rate))) },
    ] : []),
  ];
  return (
    <Box sx={{ mb: { xs: 2.5, sm: 4 } }}>
      <StateTable
        title={`${hasFees ? 'Tuition and Fees' : 'Tuition'} in ${shortYear(tuition.year)}`}
        columns={columns}
        rows={rates}
        maxWidth={900}
        note={tuition.source_url && (
          <>From <Link href={tuition.source_url} target="_blank" rel="noopener noreferrer">the school's website</Link>, read {longDate(tuition.retrieved_on)}.</>
        )}
      />
    </Box>
  );
};

// ---------------------------------------------------------------- Enrollment

const ENROLLMENT_SERIES = [{ key: 'students', name: 'Students' }];

/** Students each year, as reported to the state, beside a year's students by grade where the enrollment report has them */
const Enrollment: React.FC<{ students: YearValue[]; enrollment: PrivateSchoolEnrollment[] }> = ({ students, enrollment }) => {
  const rows = mergeSeries({ students });
  const latest = enrollment[enrollment.length - 1];
  const [selectedYear, setSelectedYear] = useState(latest?.year);
  const selected = enrollment.find(row => row.year === selectedYear) ?? latest;
  const gradeRows = selected
    ? [
      ...selected.grades.map(grade => ({ gradeId: grade.grade_id, gradeName: grade.grade_name, studentCount: grade.enrollment })),
      ...(selected.ungraded_elementary ? [{ gradeId: 100, gradeName: 'Ungraded elementary', studentCount: selected.ungraded_elementary }] : []),
      ...(selected.ungraded_secondary ? [{ gradeId: 101, gradeName: 'Ungraded secondary', studentCount: selected.ungraded_secondary }] : []),
    ]
    : [];
  // Grade id 1 is preschool
  const preschool = latest?.grades.some(grade => grade.grade_id === 1);
  return (
    <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2, mb: { xs: 2.5, sm: 4 } }}>
      <Box sx={{ flex: { md: 1 }, width: '100%' }}>
        <TrendChart
          title="Students"
          subtitle={`# of students on October 1${preschool ? ', preschool included' : ''}`}
          data={rows}
          series={ENROLLMENT_SERIES}
          format={formatCount}
          axisFormat={value => formatCompact(value)}
          axis="fit"
          bands={REMOTE_BAND}
          note="As reported to the state."
          // As the public schools' enrollment charts: its axis labels say where it starts, and phones show the chart alone
          showAxisNote={false}
          viewToggleOnPhones={false}
        />
      </Box>
      {selected && (
        <Box sx={{ flex: { md: 1 }, width: '100%' }}>
          <SharedEnrollmentDetails
            title="Students By Grade"
            subtitle="As reported to the state"
            enrollmentRows={gradeRows}
            availableYears={enrollment.map(row => row.year).reverse()}
            selectedYear={selected.year}
            onYearChange={setSelectedYear}
          />
        </Box>
      )}
    </Box>
  );
};

// ---------------------------------------------------------------- Contact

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

// ---------------------------------------------------------------- The page

const PrivateSchoolProfile: React.FC<{ school: School; towns: Town[] }> = ({ school, towns }) => {
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const { data, status, retry } = usePrivateSchoolData(school.id);
  const hosts = useHostDistricts(school);
  const tuition = data && latestTuition(data.tuition);
  const students = data ? studentsByYear(data.enrollment, data.reports) : [];
  const groups = data ? privateSchoolTileGroups(data) : [];
  return (
    <>
      <OverviewTitle
        title={<PlaceName>{school.name}</PlaceName>}
        facts={privateFacts(school, towns, hosts, isPhone)}
        // Everything on the page, and every year of it, once its figures have loaded
        onDownload={data ? () => downloadWorkbook(entityFileName('school', school.name, 'data'), privateSchoolWorkbook(school.name, data)) : undefined}
        downloadReady={status === 'loaded'}
      />
      <PrivateSchoolNote />
      {status === 'loading' && <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}><CircularProgress /></Box>}
      {status === 'failed' && <LoadErrorAlert message="This school's figures could not be loaded." onRetry={retry} />}
      {data && (
        <>
          {groups.length > 0 && (
            <OverviewSection id="key-figures-heading" title="Key School Figures" wide>
              <KeyFigures groups={groups} />
            </OverviewSection>
          )}
          {students.length > 0 && (
            <OverviewSection id="enrollment-heading" title="Enrollment" wide>
              <Enrollment students={students} enrollment={enrollmentYears(data.enrollment)} />
            </OverviewSection>
          )}
          {tuition && (
            <OverviewSection id="tuition-heading" title="Tuition" wide>
              <Tuition school={school} tuition={tuition} />
            </OverviewSection>
          )}
        </>
      )}
      <OverviewSection id="contact-heading" title="Contact">
        <Contact school={school} />
      </OverviewSection>
    </>
  );
};

export default PrivateSchoolProfile;
