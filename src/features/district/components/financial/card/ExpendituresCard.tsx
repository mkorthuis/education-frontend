import React, { useMemo, useState } from 'react';
import { Typography, Card, CardContent, Box, Divider, Button, useTheme, useMediaQuery, Chip } from '@mui/material';
import { useAppSelector } from '@/store/hooks';
import { selectFinancialReports, selectStateExpenditureRollupsByYear, selectTotalExpendituresByYear, selectAdjustForInflation } from '@/store/slices/financeSlice';
import { formatCompactNumber } from '@/utils/formatting';
import { comparisonStartYear, formatFiscalYear, yearsLabel } from '../../../utils/financialDataProcessing';
import { FISCAL_YEAR } from '@/utils/environment';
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

  const currentYear = parseInt(FISCAL_YEAR);
  const previousYear = (currentYear - 1).toString();
  // The longest comparison starts ten years back, or at the district's earliest report since then
  const financialReports = useAppSelector(selectFinancialReports);
  const hasPreviousYear = Boolean(financialReports[previousYear]);
  const startYear = comparisonStartYear(Object.keys(financialReports), currentYear);
  const yearsCompared = startYear !== null ? currentYear - startYear : null;
  // Get the total expenditures for the current fiscal year
  const totalCurrentExpenditures = useAppSelector(state => selectTotalExpendituresByYear(state, FISCAL_YEAR));
  const rawPreviousExpenditures = useAppSelector(state => selectTotalExpendituresByYear(state, previousYear));
  // The state's spending in the same two years
  const currentStateExpenditureRollupData = useAppSelector(state => selectStateExpenditureRollupsByYear(state, currentYear));
  const startStateExpenditureRollupData = useAppSelector(state => startYear !== null ? selectStateExpenditureRollupsByYear(state, startYear) : null);
  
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

  // Calculate the state's average change over the same years
  const stateComparisonText = useMemo(() => {
    if (!currentStateExpenditureRollupData?.total || !startStateExpenditureRollupData?.total ||
        !longTermChange || !yearsCompared || startYear === null) {
      return null;
    }

    // Get state data with inflation adjustment if needed
    const latestStateTotal = currentStateExpenditureRollupData.total;
    const previousStateTotal = adjustForInflation
      ? calculateInflationAdjustedAmount(
          startStateExpenditureRollupData.total,
          startYear,
          currentYear
        )
      : startStateExpenditureRollupData.total;

    // Calculate state average annual change over the same years
    const stateAverageAnnualChange = (Math.pow(
      latestStateTotal / previousStateTotal,
      1/yearsCompared
    ) - 1) * 100;
    
    // Compare district growth to state growth
    const comparison = longTermChange.averageAnnualChange > stateAverageAnnualChange ? 'Faster' : 'Slower';
    const districtRate = Math.abs(longTermChange.averageAnnualChange).toFixed(1);
    const stateRate = Math.abs(stateAverageAnnualChange).toFixed(1);
    
    return {
      comparison,
      isFaster: comparison === 'Faster',
      districtRate,
      stateRate
    };
  }, [currentStateExpenditureRollupData, startStateExpenditureRollupData, longTermChange, adjustForInflation, startYear, yearsCompared, currentYear]);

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
            {formatFiscalYear(FISCAL_YEAR)} Expenditures: {formatCompactNumber(totalCurrentExpenditures || 0)}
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
          {stateComparisonText && yearsCompared !== null && (
            <>
              <Typography component="li" variant="body2">
                Over {yearsLabel(yearsCompared)}, Costs{' '}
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
                  District Annual Increase of {stateComparisonText.districtRate}% vs. State Avg. {stateComparisonText.stateRate}%.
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