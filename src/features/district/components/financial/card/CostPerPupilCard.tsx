import React, { useMemo, useCallback, useState } from 'react';
import { Typography, Box, Card, CardContent, useMediaQuery, useTheme, Button, Divider, Tooltip, Chip } from '@mui/material';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import { useAppSelector } from '@/store/hooks';
import {
  PerPupilExpenditure,
  selectLatestPerPupilExpenditureDetails,
  selectLatestStatePerPupilExpenditureDetails,
  selectPerPupilExpenditureAllData,
  selectStatePerPupilExpenditureAllData,
  selectAdjustForInflation
} from '@/store/slices/financeSlice';
import { formatCompactNumber } from '@/utils/formatting';
import PerPupilExpenditureTrendChart from './PerPupilExpenditureTrendChart';
import PerPupilCostBreakdownTable from './PerPupilCostBreakdownTable';
import { calculateInflationAdjustedAmount } from '@/utils/calculations';
import { FISCAL_YEAR } from '@/utils/environment';
import { comparisonStartYear, formatFiscalYear, yearsLabel } from '../../../utils/financialDataProcessing';

interface CostPerPupilCardProps {
  className?: string;
}

const rowForYear = (rows: PerPupilExpenditure[], year: number | null) =>
  year === null ? null : rows.find(row => row.year === year) ?? null;

const CostPerPupilCard: React.FC<CostPerPupilCardProps> = ({ className }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [showTrendChart, setShowTrendChart] = useState(false);
  const [showCostBreakdown, setShowCostBreakdown] = useState(false);
  
  // Get inflation adjustment state from Redux
  const adjustForInflation = useAppSelector(selectAdjustForInflation);
  
  // Finance data from Redux
  const latestPerPupilExpenditureDetails = useAppSelector(selectLatestPerPupilExpenditureDetails);
  const latestStatePerPupilExpenditureDetails = useAppSelector(selectLatestStatePerPupilExpenditureDetails);
  
  const perPupilRows = useAppSelector(selectPerPupilExpenditureAllData);
  const statePerPupilRows = useAppSelector(selectStatePerPupilExpenditureAllData);

  // The longest comparison starts ten years before the district's latest year, or at its earliest
  // year since then
  const latestYear = latestPerPupilExpenditureDetails?.year ?? null;
  const startYear = latestYear !== null ? comparisonStartYear(perPupilRows.map(row => row.year), latestYear) : null;
  const yearsCompared = latestYear !== null && startYear !== null ? latestYear - startYear : null;

  // The district's latest year, the year before and the start year
  const perPupilExpenditureData = useMemo(() => ({
    current: latestPerPupilExpenditureDetails,
    previousYear: rowForYear(perPupilRows, latestYear !== null ? latestYear - 1 : null),
    start: rowForYear(perPupilRows, startYear),
  }), [perPupilRows, latestPerPupilExpenditureDetails, latestYear, startYear]);

  // The state's in the same years
  const statePerPupilExpenditureData = useMemo(() => ({
    current: rowForYear(statePerPupilRows, latestYear),
    start: rowForYear(statePerPupilRows, startYear),
  }), [statePerPupilRows, latestYear, startYear]);
  
  // Helper to calculate change between two values, accounting for inflation
  const calculateChange = useCallback((currentValue: number, previousValue: number, previousYear: number) => {
    if (!previousValue) return null;
    
    // If adjusting for inflation, adjust previousValue to current dollars
    const adjustedPreviousValue = adjustForInflation 
      ? calculateInflationAdjustedAmount(
          previousValue, 
          previousYear, 
          latestPerPupilExpenditureDetails?.year || parseInt(FISCAL_YEAR)
        )
      : previousValue;
    
    const difference = currentValue - adjustedPreviousValue;
    const percentChange = (difference / adjustedPreviousValue) * 100;
    
    return {
      difference,
      percentChange,
      previousValue: adjustedPreviousValue,
      originalPreviousValue: previousValue
    };
  }, [adjustForInflation, latestPerPupilExpenditureDetails]);
  
  // Calculate year-over-year change for district per pupil expenditure
  const perPupilYearOverYearChange = useMemo(() => {
    const { current, previousYear } = perPupilExpenditureData;
    if (!current || !previousYear) return null;
    
    return calculateChange(current.total, previousYear.total, previousYear.year);
  }, [perPupilExpenditureData, calculateChange]);
  
  // Calculate the change since the start year for district per pupil expenditure
  const perPupilLongTermChange = useMemo(() => {
    const { current, start } = perPupilExpenditureData;
    if (!current || !start) return null;

    return calculateChange(current.total, start.total, start.year);
  }, [perPupilExpenditureData, calculateChange]);

  // Calculate the change over the same years for state average per pupil expenditure
  const statePerPupilLongTermChange = useMemo(() => {
    const { current, start } = statePerPupilExpenditureData;
    if (!current || !start) return null;

    return calculateChange(current.total, start.total, start.year);
  }, [statePerPupilExpenditureData, calculateChange]);
  
  // Calculate percentage difference between district and state values
  const calculateDifference = useCallback((districtValue: number, stateValue: number): number => {
    if (!stateValue) return 0;
    return ((districtValue - stateValue) / stateValue) * 100;
  }, []);

  // Handle chart toggle for mobile view
  const handleToggleChart = () => {
    setShowTrendChart(prevState => !prevState);
  };

  // Handle cost breakdown toggle for mobile view
  const handleToggleCostBreakdown = () => {
    setShowCostBreakdown(prevState => !prevState);
  };

  // Common button style to ensure consistent width
  const toggleButtonStyle = { 
    minWidth: 320,
    backgroundColor: 'grey.100',
    color: 'text.primary',
    borderColor: 'divider',
    '&:hover': {
      backgroundColor: 'grey.300',
    }
  };

  // Render Per Pupil Cost details
  const renderPerPupilDetails = () => {
    if (!latestPerPupilExpenditureDetails || !latestStatePerPupilExpenditureDetails) return null;
    
    return (
      <Box>
        <Box component="ul" sx={{ mt: 1, pl: 2 }}>
          {/* Comparison to state average */}
          <Typography component="li" variant="body2">
            <Typography
              component="span"
              variant="body2"
              sx={{ 
                fontWeight: 'bold',
                color: latestPerPupilExpenditureDetails.total > latestStatePerPupilExpenditureDetails.total 
                  ? 'error.main' 
                  : 'success.main' 
              }}
            >
              {Math.abs(calculateDifference(
                latestPerPupilExpenditureDetails.total, 
                latestStatePerPupilExpenditureDetails.total
              )).toFixed(1)}%
              {latestPerPupilExpenditureDetails.total > latestStatePerPupilExpenditureDetails.total 
                ? ' Higher' 
                : ' Lower'}
            </Typography>
            {' than the State\'s '}
            {formatCompactNumber(latestStatePerPupilExpenditureDetails.total)}
            {' Average'}
          </Typography>
          
          {/* Year over year change */}
          {perPupilYearOverYearChange && (
            <Typography component="li" variant="body2">
              <Typography
                component="span"
                variant="body2"
                sx={{ 
                  fontWeight: 'bold',
                  color: perPupilYearOverYearChange.difference > 0 ? 'error.main' : 'success.main' 
                }}
              >
                {perPupilYearOverYearChange.difference > 0 ? 'Increased' : 'Decreased'} {Math.abs(perPupilYearOverYearChange.percentChange).toFixed(1)}%
              </Typography>
              {' Year over Year ('}
              {formatCompactNumber(perPupilYearOverYearChange.previousValue)}
              {').'}
            </Typography>
          )}
          
          {/* Changes since the start year */}
          {renderLongTermComparison()}
        </Box>
      </Box>
    );
  };
  
  // Render the comparison since the start year
  const renderLongTermComparison = () => {
    if (!perPupilLongTermChange || !statePerPupilLongTermChange || yearsCompared === null) return null;

    return (
      <>
        <Typography component="li" variant="body2">
          Over {yearsLabel(yearsCompared)}, it {' '}
          <Typography
            component="span"
            variant="body2"
            sx={{
              fontWeight: 'bold',
              color: Math.abs(perPupilLongTermChange.difference) > Math.abs(statePerPupilLongTermChange.difference)
                ? 'error.main'
                : 'success.main'
            }}
          >
            {perPupilLongTermChange.difference > 0 ? 'Increased' : 'Decreased'}
            {Math.abs(perPupilLongTermChange.difference) > Math.abs(statePerPupilLongTermChange.difference)
              ? ' Faster '
              : ' Slower '}
          </Typography>
          than the State Average.
        </Typography>
        <Typography component="li" sx={{ ml: 3, listStyleType: 'circle' }}>
          <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
            {formatCompactNumber(Math.abs(perPupilLongTermChange.difference))} District
            {perPupilLongTermChange.difference > 0 ? ' Increase' : ' Decrease'} vs. {' '}
            {formatCompactNumber(Math.abs(statePerPupilLongTermChange.difference))} State
            {statePerPupilLongTermChange.difference > 0 ? ' Increase' : ' Decrease'}.
          </Typography>
        </Typography>
      </>
    );
  };
  
  // Render Cost Breakdown table
  const renderCostBreakdownTable = () => {
    if (!latestPerPupilExpenditureDetails || !latestStatePerPupilExpenditureDetails) return null;
    
    if (isMobile) {
      return (
        <Box sx={{ mt: 3 }}>
          {showCostBreakdown ? (
              <PerPupilCostBreakdownTable
                districtData={latestPerPupilExpenditureDetails}
                stateData={latestStatePerPupilExpenditureDetails}
              />
          ) : (
            <Box sx={{ textAlign: 'center' }}>
              <Button 
                variant="outlined" 
                size="small"
                onClick={handleToggleCostBreakdown}
                sx={toggleButtonStyle}
              >
                See Cost Breakdown By School Level
              </Button>
            </Box>
          )}
        </Box>
      );
    }
    
    return (
      <PerPupilCostBreakdownTable
        districtData={latestPerPupilExpenditureDetails}
        stateData={latestStatePerPupilExpenditureDetails}
      />
    );
  };
  
  return (
    <Card 
      sx={{ 
        flex: isMobile ? 1 : 2,
        border: '1px solid',
        borderColor: 'divider',
        boxShadow: 3
      }} 
      className={className}
    >
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <Tooltip 
            title={
              <Typography variant="body2">
                The Cost per Pupil represents, with certain adjustments, current expenditures for schools daily operations. Payments to other school districts and private schools are subtracted. Revenues from the sales of lunches are excluded.
                <br /><br />
                Cost per Pupil is calculated by subtracting tuition and transportation from the K-12 current operating expenditures, and then dividing by the average daily membership in attendance (ADM-A).
              </Typography>
            }
            arrow
          >
            <Box sx={{ display: 'flex', alignItems: 'center', cursor: 'help' }}>
              <Typography variant="h6">
                {/* Its year, which can be before the reports' on the cards beside it: NH DOE figures it later */}
                {latestYear !== null && `${formatFiscalYear(latestYear)} `}Cost Per Pupil: {latestPerPupilExpenditureDetails?.total 
                  ? formatCompactNumber(latestPerPupilExpenditureDetails.total) 
                  : ''}
              </Typography>
              <HelpOutlineIcon 
                fontSize="small" 
                sx={{ ml: 1, color: 'primary.main' }} 
              />
            </Box>
          </Tooltip>
        </Box>
        
        {latestPerPupilExpenditureDetails?.total 
          ? (
            <>
              {renderPerPupilDetails()}
              
              {!isMobile && <Divider sx={{ my: 1 }} />}

              <Box sx={{ mt: 2 }}>
                {isMobile ? (
                  <>
                    {showTrendChart ? (
                        <PerPupilExpenditureTrendChart />
                    ) : (
                      <Box sx={{ textAlign: 'center' }}>
                        <Button 
                          variant="outlined" 
                          size="small"
                          onClick={handleToggleChart}
                          sx={toggleButtonStyle}
                        >
                          See Cost Per Pupil Trend Chart
                        </Button>
                      </Box>
                    )}
                  </>
                ) : (
                  <PerPupilExpenditureTrendChart />
                )}
              </Box>
              
              {!isMobile && <Divider sx={{ my: 1 }} />}
              
              {renderCostBreakdownTable()}
            </>
          ) 
          : (
            <Typography variant="body1">
              This school district does not have cost per pupil data
            </Typography>
          )
        }
      </CardContent>
    </Card>
  );
};

export default CostPerPupilCard;