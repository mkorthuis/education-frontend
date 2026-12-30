import React, { useMemo, useState } from 'react';
import { Typography, Card, CardContent, Box, Divider, Button, useTheme, useMediaQuery, Chip } from '@mui/material';
import { useAppSelector } from '@/store/hooks';
import { selectFinancialReports, selectLatestStateExpenditureRollupDetails, selectStateExpenditureRollupsByYear, selectTotalExpendituresByYear, selectAdjustForInflation, selectReportYear } from '@/store/slices/financeSlice';
import { formatCompactNumber } from '@/utils/formatting';
import { comparisonStartYear, formatFiscalYear, yearsLabel } from '../../../utils/financialDataProcessing';
import InstructionalVsSupportTrendChart from './InstructionalVsSupportTrendChart';
import CostBreakdownTable from './CostBreakdownTable';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';

interface ExpendituresCardProps {
  className?: string;
  districtName?: string;
}

const ExpendituresCard: React.FC<ExpendituresCardProps> = ({ className, districtName = 'District' }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [showTrendChart, setShowTrendChart] = useState(false);
  const [showCostTable, setShowCostTable] = useState(false);
  
  // Get inflation adjustment state from Redux
  const adjustForInflation = useAppSelector(selectAdjustForInflation);

  // The district's newest report's year
  const currentYear = useAppSelector(selectReportYear);
  const previousYear = (currentYear - 1).toString();
  // The longest comparison starts ten years back, or at the district's earliest report since then
  const financialReports = useAppSelector(selectFinancialReports);
  const hasPreviousYear = Boolean(financialReports[previousYear]);
  const startYear = comparisonStartYear(Object.keys(financialReports), currentYear);
  const yearsCompared = startYear !== null ? currentYear - startYear : null;
  // Get the total expenditures for the current year
  const totalCurrentExpenditures = useAppSelector(state => selectTotalExpendituresByYear(state, currentYear.toString()));
  const rawPreviousExpenditures = useAppSelector(state => selectTotalExpendituresByYear(state, previousYear));
  // Growth beside the state's. The state's total spending comes out after districts' reports, so both are
  // compared through the latest year it covers, over the ten years to it
  const latestStateYear = useAppSelector(selectLatestStateExpenditureRollupDetails)?.year ?? currentYear;
  const compareYear = Math.min(currentYear, latestStateYear);
  const compareStartYear = comparisonStartYear(Object.keys(financialReports), compareYear);
  const compareExpenditures = useAppSelector(state => selectTotalExpendituresByYear(state, compareYear.toString()));
  const compareExpendituresAtStart = useAppSelector(state => selectTotalExpendituresByYear(state, compareStartYear?.toString() ?? ''));
  const compareStateRollup = useAppSelector(state => selectStateExpenditureRollupsByYear(state, compareYear));
  const compareStateRollupAtStart = useAppSelector(state => compareStartYear !== null ? selectStateExpenditureRollupsByYear(state, compareStartYear) : null);
  
  // Apply inflation adjustment if needed
  const totalPreviousExpenditures = useMemo(() => {
    if (!rawPreviousExpenditures) return 0;
    
    return adjustForInflation 
      ? calculateInflationAdjustedAmount(
          rawPreviousExpenditures, 
          currentYear - 1, 
          currentYear
        )
      : rawPreviousExpenditures;
  }, [rawPreviousExpenditures, adjustForInflation, currentYear]);
  
  // Calculate year-over-year percentage change
  const percentageChange = totalPreviousExpenditures 
    ? ((totalCurrentExpenditures - totalPreviousExpenditures) / totalPreviousExpenditures) * 100
    : 0;
  
  // Determine if it's an increase or decrease
  const changeDirection = percentageChange >= 0 ? 'Increased' : 'Decreased';
  
  // Get expenditures in the start year
  const rawExpendituresAtStart = useAppSelector(state =>
    selectTotalExpendituresByYear(state, startYear?.toString() ?? '')
  );

  // Apply inflation adjustment to the start year's data if needed
  const expendituresAtStart = useMemo(() => {
    if (!rawExpendituresAtStart || startYear === null) return 0;

    return adjustForInflation
      ? calculateInflationAdjustedAmount(
          rawExpendituresAtStart,
          startYear,
          currentYear
        )
      : rawExpendituresAtStart;
  }, [rawExpendituresAtStart, adjustForInflation, startYear, currentYear]);

  // Calculate the average change a year since the start year
  const longTermChange = useMemo(() => {
    if (!expendituresAtStart || !yearsCompared) return null;

    // Calculate total percentage change since the start year
    const totalPercentChange = ((totalCurrentExpenditures - expendituresAtStart) / expendituresAtStart) * 100;

    // Calculate average annual percentage change
    // Using the formula: (final/initial)^(1/n) - 1 where n is the number of years
    const averageAnnualChange = (Math.pow(totalCurrentExpenditures / expendituresAtStart, 1/yearsCompared) - 1) * 100;

    return {
      totalPercentChange,
      averageAnnualChange,
      direction: averageAnnualChange >= 0 ? 'Increased' : 'Decreased',
      startValue: expendituresAtStart
    };
  }, [totalCurrentExpenditures, expendituresAtStart, yearsCompared]);

  // The district's and the state's average change a year, over the same years
  const stateComparisonText = useMemo(() => {
    if (!compareStateRollup?.total || !compareStateRollupAtStart?.total || !compareExpenditures ||
        !compareExpendituresAtStart || compareStartYear === null) {
      return null;
    }

    const years = compareYear - compareStartYear;
    const averageAnnualChange = (total: number, totalAtStart: number) => {
      const start = adjustForInflation ? calculateInflationAdjustedAmount(totalAtStart, compareStartYear, compareYear) : totalAtStart;
      return (Math.pow(total / start, 1 / years) - 1) * 100;
    };
    const districtChange = averageAnnualChange(compareExpenditures, compareExpendituresAtStart);
    const stateChange = averageAnnualChange(compareStateRollup.total, compareStateRollupAtStart.total);
    const comparison = districtChange > stateChange ? 'Faster' : 'Slower';

    return {
      years,
      comparison,
      isFaster: comparison === 'Faster',
      // Signed: after inflation, either can have gone down
      districtRate: districtChange.toFixed(1),
      stateRate: stateChange.toFixed(1)
    };
  }, [compareStateRollup, compareStateRollupAtStart, compareExpenditures, compareExpendituresAtStart, compareStartYear, compareYear, adjustForInflation]);

  // Handle chart toggle for mobile view
  const handleToggleChart = () => {
    setShowTrendChart((prevState: boolean) => {
      return !prevState;
    });
  };

  // Handle cost table toggle for mobile view
  const handleToggleCostTable = () => {
    setShowCostTable((prevState: boolean) => {
      return !prevState;
    });
  };

  // Common button style to ensure consistent width
  const toggleButtonStyle = { 
    minWidth: 320, 
    mb: 1,
    backgroundColor: 'grey.100',
    color: 'text.primary',
    borderColor: 'divider',
    '&:hover': {
      backgroundColor: 'grey.300',
    }
  };
  
  return (
    <Card 
      sx={{ 
        flex: 1,
        border: '1px solid',
        borderColor: 'divider',
      }} 
      className={className}
    >
      <CardContent>
          <Typography variant="h6">
            {formatFiscalYear(currentYear)} Expenditures: {formatCompactNumber(totalCurrentExpenditures || 0)}
          </Typography>
        
        <Box component="ul" sx={{ mt: 1, pl: 2 }}>
          {hasPreviousYear && (
            <Typography component="li" variant="body2">
              <Typography
                component="span"
                variant="body2"
                sx={{
                  fontWeight: 'bold',
                  color: percentageChange > 0 ? 'error.main' : 'success.main'
                }}
              >
                {changeDirection} {Math.abs(percentageChange).toFixed(1)}%
              </Typography>
              {' Last Year ('}
              {formatCompactNumber(totalPreviousExpenditures || 0)}
              {').'}
            </Typography>
          )}

          {longTermChange && yearsCompared !== null && (
            <Typography component="li" variant="body2">
              <Typography
                component="span"
                variant="body2"
                sx={{
                  fontWeight: 'bold',
                  color: longTermChange.averageAnnualChange > 0 ? 'error.main' : 'success.main'
                }}
              >
                {longTermChange.direction} {Math.abs(longTermChange.averageAnnualChange).toFixed(1)}%
              </Typography>
              {` Annually Over ${yearsLabel(yearsCompared)} (`}
              {formatCompactNumber(longTermChange.startValue)}
              {' → '}
              {formatCompactNumber(totalCurrentExpenditures || 0)}
              {').'}
            </Typography>
          )}
          {stateComparisonText && (
            <>
              <Typography component="li" variant="body2">
                Over {yearsLabel(stateComparisonText.years)}{compareYear !== currentYear && ` to ${formatFiscalYear(compareYear)}`}, Costs{' '}
                <Typography
                  component="span"
                  variant="body2"
                  sx={{ 
                    fontWeight: 'bold',
                    color: stateComparisonText.isFaster ? 'error.main' : 'success.main' 
                  }}
                >
                  Increased {stateComparisonText.comparison}
                </Typography>
                {' than the State Average.'}
              </Typography>
              <Typography component="li" sx={{ ml: 3, listStyleType: 'circle' }}>
                <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
                  District Annual Change of {stateComparisonText.districtRate}% vs. State Avg. {stateComparisonText.stateRate}%.
                </Typography>
              </Typography>
            </>
          )}
        </Box>
        
        {!isMobile && <Divider sx={{ my: 2 }} />}
        
        <Box sx={{ mt: 2 }}>
          {isMobile ? (
            <>
              <Box sx={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 1 }}>
                {!showTrendChart ?(
                  <Button 
                    variant="outlined" 
                    size="small"
                    onClick={handleToggleChart}
                    sx={toggleButtonStyle}
                  >
                    Instructional & Support Costs Chart
                  </Button>) : (<InstructionalVsSupportTrendChart />)
                }

                {!showCostTable ?(
                <Button 
                  variant="outlined" 
                  size="small"
                  onClick={handleToggleCostTable}
                  sx={toggleButtonStyle}
                >
                  District Costs Breakdown Table'
                </Button>) : (<CostBreakdownTable districtName={districtName} />)
                }
              </Box>
            </>
          ) : (
            <>
              <InstructionalVsSupportTrendChart />
              <Divider sx={{ my: 2 }} />
              <CostBreakdownTable districtName={districtName} />
            </>
          )}
        </Box>
      </CardContent>
    </Card>
  );
};

export default ExpendituresCard;