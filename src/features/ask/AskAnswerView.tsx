import React, { useId, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Box, Button, CircularProgress, List, ListItem, ListItemButton, Skeleton, Typography, useMediaQuery } from '@mui/material';
import HourglassEmptyOutlinedIcon from '@mui/icons-material/HourglassEmptyOutlined';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { AskAnswer, AskChart, AskSource, AskTable } from '@/services/api/endpoints/ask';
import { visuallyHidden } from '@/components/ds';
import { READING_WIDTH, type } from '@/theme/tokens';
import TrendChart, { SERIES_COLORS } from '@/features/state/components/TrendChart';
import StateTable from '@/features/state/components/StateTable';
import { keepYearsTogether } from '@/features/state/components/chartText';
import { ASSESSMENT_CHANGE_YEARS, ASSESSMENT_MARKERS, assessmentNote, formatSchoolYear, NO_TEST_YEAR, withEmptyYears } from '@/features/state/utils/stateMetrics';
import CategoryBars from './CategoryBars';
import { chartShape, formatAxis, formatCell, formatValue, slug, yearOf, yearRows } from './askFormat';
import QuestionButtons from './QuestionButtons';

const TABLE_PREVIEW_ROWS = 10;

const AnswerChart: React.FC<{ chart: AskChart }> = ({ chart }) => {
  if (chartShape(chart) === 'categories') return <CategoryBars chart={chart} />;
  const labels = new Map(chart.points.map(point => [yearOf(point.label) as number, point.label]));
  const classes = chart.points.every(point => /^Class of/i.test(point.label));
  const compact = chart.unit === 'dollars' && chart.points.some(point => point.values.some(value => value !== null && Math.abs(value) >= 1e6));
  const series = chart.series.map((name, index) => ({ key: `s${index}`, name, color: SERIES_COLORS[index % SERIES_COLORS.length] }));
  const rows = yearRows(chart);
  // The state test's results, marked as on the academic pages: the years within the chart's that the test changed,
  // and the year with no test, left empty with the line drawn through it
  const years = rows.map(row => row.year);
  const markers = chart.state_test
    ? ASSESSMENT_MARKERS.filter(marker => marker.year > Math.min(...years) && marker.year <= Math.max(...years))
    : [];
  // The year with no test has no point of its own: a school year, as the others are written
  const yearLabel = (year: number) => (classes ? String(year) : labels.get(year) ?? formatSchoolYear(year));
  return (
    <TrendChart
      title={chart.title}
      titleComponent="h3"
      data={chart.state_test ? withEmptyYears(rows, [NO_TEST_YEAR], series.map(entry => entry.key)) : rows}
      series={series}
      format={value => formatValue(chart.unit, value, compact)}
      axisFormat={value => formatAxis(chart.unit, value)}
      // A line over years starts near the data; a "bar" over years keeps its zero
      axis={chart.kind === 'bar' ? 'zero' : 'fit'}
      yearLabel={yearLabel}
      yearHeader={classes ? 'Class of' : chart.x_label}
      breaks={chart.state_test ? ASSESSMENT_CHANGE_YEARS : undefined}
      connectGaps={chart.state_test}
      markers={markers}
      csvName={`${slug(chart.title)}.csv`}
      // Only the state test's results have a note under the chart: the years it changed and the year with no test
      note={assessmentNote(yearLabel, markers.map(marker => marker.year)) || undefined}
      showAxisNote={false}
    />
  );
};

const AnswerTable: React.FC<{ table: AskTable }> = ({ table }) => {
  const [showAll, setShowAll] = useState(false);
  const rows = table.rows.map(row => Object.fromEntries(row.map((value, index) => [`c${index}`, value])));
  const long = rows.length > TABLE_PREVIEW_ROWS;
  return (
    <Box>
      <StateTable
        title={table.title}
        titleComponent="h3"
        columns={table.columns.map((label, index) => ({
          key: `c${index}`,
          label,
          align: index === 0 ? 'left' as const : 'right' as const,
          format: (row: Record<string, string | number | null>) => (index === 0 ? String(row[`c${index}`] ?? '') : formatCell(table.units?.[index] ?? table.unit, row[`c${index}`])),
        }))}
        rows={long && !showAll ? rows.slice(0, TABLE_PREVIEW_ROWS) : rows}
        csvName={`${slug(table.title)}.csv`}
      />
      {long && (
        <Button onClick={() => setShowAll(open => !open)} sx={{ textTransform: 'none', mt: 1, minHeight: 40 }}>
          {showAll ? 'Show Fewer Rows' : `Show All ${rows.length} Rows`}
        </Button>
      )}
    </Box>
  );
};

interface AskAnswerViewProps {
  answer: AskAnswer;
  onAsk: (question: string) => void;
}

/**
 * One answer: its text and follow-up questions, and the pages to check it on with its charts and
 * tables. On wide screens the text and follow-ups are on the left and the rest on the right; narrower,
 * the follow-ups come last.
 */
const CHECKED = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/** The laws, studies and organizations an answer draws on, as links that open in a new tab */
const OutsideSources: React.FC<{ sources: AskSource[] }> = ({ sources }) => (
  <Box>
    <Typography component="h3" sx={{ ...type.chartTitle, m: 0 }}>Sources Outside This Site</Typography>
    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>The laws, studies and organizations this answer draws on, and what each one supports.</Typography>
    <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
      {sources.map((source, index) => (
        <ListItem key={source.url} disablePadding>
          <ListItemButton
            component="a"
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            divider={index < sources.length - 1}
            sx={{ minHeight: 44, gap: 1, alignItems: 'flex-start' }}
          >
            <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
              <Box component="span" sx={{ display: 'block', color: 'primary.dark', textDecoration: 'underline', overflowWrap: 'anywhere' }}>
                {source.label}
              </Box>
              {(source.reasons ?? []).map(reason => (
                // Plain text only: the reasons are written by AI
                <Box key={reason} component="span" sx={{ display: 'block', typography: 'body2', color: 'text.primary', mt: 0.25 }}>{reason}</Box>
              ))}
              <Box component="span" sx={{ display: 'block', typography: 'body2', color: 'text.secondary' }}>
                {source.site}{source.as_of ? ` · checked ${CHECKED.format(new Date(`${source.as_of}T00:00:00`))}` : ''}
              </Box>
            </Box>
            <OpenInNewIcon aria-hidden fontSize="small" sx={{ mt: 0.25, color: 'action.active' }} />
            <Box component="span" sx={visuallyHidden}>(opens in a new tab)</Box>
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  </Box>
);

/** The answer's text beside its charts and links (under them on smaller screens), then follow-ups */
const answerLayout = (hasSide: boolean) => ({
  display: 'grid',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: hasSide ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' },
  gridTemplateAreas: hasSide ? { xs: '"text" "side" "followUps"', lg: '"text side" "followUps side"' } : '"text" "followUps"',
  // The follow-ups sit right under the text, however tall the right column runs
  gridTemplateRows: { lg: 'auto 1fr' },
  columnGap: 6,
  rowGap: 4,
  alignItems: 'start',
});

/** Plain text only: the answer is written by AI, so it's never rendered as markup */
const AnswerText: React.FC<{ paragraphs: string[] }> = ({ paragraphs }) => (
  <>
    {paragraphs.map((paragraph, index) => (
      <Typography key={index} component="p" variant="body1" sx={{ mb: 2, '&:last-of-type': { mb: 0 }, ...(index === 0 && { fontSize: '1.125rem' }) }}>
        {keepYearsTogether(paragraph)}
      </Typography>
    ))}
  </>
);

/** An answer being written: its text so far where the answer's text goes, and room for its charts and links */
export const AnswerInProgress: React.FC<{ paragraphs: string[]; onCancel: () => void }> = ({ paragraphs, onCancel }) => {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  return (
    <Box sx={answerLayout(true)}>
      <Box sx={{ gridArea: 'text', maxWidth: READING_WIDTH }}>
        <AnswerText paragraphs={paragraphs} />
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1.5, mt: 2, color: 'text.secondary' }}>
          {reduceMotion ? <HourglassEmptyOutlinedIcon aria-hidden fontSize="small" color="action" /> : <CircularProgress size={16} aria-hidden />}
          <Typography variant="body2">Writing the answer. Charts and links come next.</Typography>
          <Button onClick={onCancel} sx={{ textTransform: 'none' }}>Cancel</Button>
        </Box>
      </Box>
      <Box aria-hidden sx={{ gridArea: 'side' }}>
        <Skeleton variant="text" width="55%" animation={reduceMotion ? false : 'pulse'} />
        <Skeleton variant="rounded" height={200} animation={reduceMotion ? false : 'pulse'} sx={{ mt: 1 }} />
      </Box>
    </Box>
  );
};

const AskAnswerView: React.FC<AskAnswerViewProps> = ({ answer, onAsk }) => {
  const followUpsId = useId();
  // A general explanation isn't from the site's data, so it says so and its links aren't "the numbers"
  const general = answer.status === 'general';
  const sources = answer.sources ?? [];
  const hasSide = answer.references.length > 0 || sources.length > 0 || answer.charts.length > 0 || answer.tables.length > 0;
  return (
    <Box sx={answerLayout(hasSide)}>
      <Box sx={{ gridArea: 'text', maxWidth: READING_WIDTH }}>
        {general && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, color: 'text.secondary' }}>
            <InfoOutlinedIcon aria-hidden fontSize="small" />
            <Typography variant="body2">General information, not from this site's data.</Typography>
          </Box>
        )}
        <AnswerText paragraphs={answer.answer} />
      </Box>

      {hasSide && (
        <Box sx={{ gridArea: 'side', display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
          {answer.references.length > 0 && (
            <Box>
              <Typography component="h3" sx={{ ...type.chartTitle, m: 0 }}>{general ? 'Related Pages on This Site' : 'Check the Numbers on These Pages'}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {general ? 'This answer was written by AI.' : 'This answer was written by AI. These pages show the numbers it used.'}
              </Typography>
              <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
                {answer.references.map((reference, index) => (
                  <ListItem key={reference.path} disablePadding>
                    <ListItemButton
                      component={RouterLink}
                      to={reference.path}
                      divider={index < answer.references.length - 1}
                      sx={{ minHeight: 44, gap: 1, color: 'primary.dark', textDecoration: 'underline' }}
                    >
                      <Box component="span" sx={{ flex: 1 }}>{reference.label}</Box>
                      <ChevronRightIcon aria-hidden fontSize="small" />
                    </ListItemButton>
                  </ListItem>
                ))}
              </List>
            </Box>
          )}

          {sources.length > 0 && <OutsideSources sources={sources} />}

          {answer.charts.map((chart, index) => <AnswerChart key={`chart-${index}`} chart={chart} />)}
          {answer.tables.map((table, index) => <AnswerTable key={`table-${index}`} table={table} />)}
        </Box>
      )}

      {answer.follow_ups.length > 0 && (
        <Box sx={{ gridArea: 'followUps', maxWidth: READING_WIDTH }}>
          <Typography component="h3" id={followUpsId} sx={{ ...type.chartTitle, m: 0, mb: 1 }}>You Could Also Ask</Typography>
          <QuestionButtons labelledBy={followUpsId} questions={answer.follow_ups} onAsk={onAsk} />
        </Box>
      )}
    </Box>
  );
};

export default AskAnswerView;
