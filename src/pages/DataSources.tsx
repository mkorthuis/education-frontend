import React from 'react';
import { Box, Typography, Container, Link, Divider } from '@mui/material';
import SectionTitle from '@/components/ui/SectionTitle';

// The example in How to Cite: a real page, viewed today
const citationDate = () => new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** How to cite the site: the page the figures come from */
const HowToCite: React.FC = () => (
  <Box sx={{ mt: 6 }}>
    <SectionTitle displayName="How to Cite" component="h2" />
    <Typography variant="body1" sx={{ mb: 2 }}>
      When you use figures from NH Education Facts, please cite the page they come from.
    </Typography>
    <Typography variant="body1" sx={{ mb: 1 }}>Cite a page as:</Typography>
    <Box sx={{ bgcolor: 'grey.100', border: 1, borderColor: 'grey.300', borderRadius: 1, px: 2, py: 1.5 }}>
      <Typography variant="body1">NH Education Facts. &ldquo;[Page title].&rdquo; [Page address]. Accessed [date].</Typography>
      <Typography variant="body1" sx={{ mt: 1, color: 'text.secondary' }}>
        For example: NH Education Facts. &ldquo;Financials – Concord School District.&rdquo;
        https://www.nhfacts.com/district/111/financials. Accessed {citationDate()}.
      </Typography>
    </Box>
  </Box>
);

/**
 * Data Sources page component
 */
const DataSources: React.FC = () => {
  return (
    <Container maxWidth="lg">
      <SectionTitle displayName="Data Sources" />
      
      <Box sx={{ mb: 5 }}>
        <Typography variant="body1"  sx={{ fontSize: '1.1rem', mb: 3 }}>
          The NH Education Facts website aggregates data from various official sources.
          Below are the data sources we use to provide accurate and reliable information about New Hampshire's education system.
        </Typography> 
        <Typography variant="body1" sx={{ fontSize: '1.1rem', mb: 6 }}>
          To simplify processing, each report has been saved as a CSV, XLS or JSON file in our GitHub repository.
        </Typography>

        <SectionTitle displayName="Sources" component="h2" />
        
        <DataSourceItem
          title="Adequacy Aid Calculation"
          description="The state's calculation of each town's adequacy aid, its main aid for schools: the cost of an adequate education for the town's students, with more for students who need extra support, less what the statewide education property tax (SWEPT) raises in the town. Includes each step of the calculation and each cooperative district's share of a town's aid, for fiscal years 2020 to 2027."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-education-and-analytic-resources/bureau-school-finance/state-adequacy-aid-funding"
          originalSourceText="NH DOE State Adequacy Aid Funding"
          additionalSourceInfo="Each year's municipal summary workbook, and the split of towns among cooperative districts"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/adequacy-aid"
          loadedFromText="Adequacy Aid Workbooks (XLSX)"
          additionalLoadedInfo="Fiscal year 2027 is the state's October 1, 2026 calculation."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="American Community Survey"
          description="U.S. Census Bureau estimates for every New Hampshire town, school district and the state: population and age, children and births, households and families, race, origin and language, education, income and earnings, poverty and assistance, work and commuting, health, disability and internet access, and housing. Five-year estimates for 2015-2019 and 2020-2024, each with its margin of error."
          originalSource="https://www2.census.gov/programs-surveys/acs/summary_file/"
          originalSourceText="Census Bureau ACS Summary Files"
          additionalSourceInfo="New Hampshire's rows of 64 detailed tables"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/acs"
          loadedFromText="ACS Estimates (JSON)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Assessment Data"
          description="The results of the state assessment are summarized for each school and each grade. The disaggregated files provide the percent of students who scored at each level on the assessment L4 and L3 being proficient (and above proficient), Level 2 and 1 being below proficient."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/assessment-data"
          originalSourceText="NH DOE Diaggregated Data (CSV)"
          additionalSourceInfo="For 2018-2026, the disaggregated data files were used. 'Prior years' data used before 2017/2018"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/assessments"
          loadedFromText="Assessment Results (CSV)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Average Class Size By District"
          description="This is a district level report. The average class size is reported for grades 1&2, 3&4, and 5-8."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnvironment%20Data%2FAverage%20Class%20Size%2FAverage%20Class%20Size%20By%20District&name=Average%20Class%20Size%20By%20District&categoryName=Average%20Class%20Size&categoryId=26"
          originalSourceText="NH DOE Avg. Class Size Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/average-class-size/district"
          loadedFromText="Average Class Size By District Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Average Class Size By School"
          description="This is a school level report. The average class size is reported for grades 1&2, 3&4, and 5-8."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnvironment%20Data%2FAverage%20Class%20Size%2FAverage%20Class%20Size%20By%20School&name=Average%20Class%20Size%20By%20School&categoryName=Average%20Class%20Size&categoryId=26"
          originalSourceText="NH DOE Avg. Class Size Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/average-class-size/school"
          loadedFromText="Average Class Size By School Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="State Average Class Size"
          description="New Hampshire's average class size for all grades, one figure per year from 2015-16. NH DOE publishes it only in iExplore's Compare view, not in the class size reports, which give the state average for grades 1&2, 3&4, and 5-8."
          originalSource="https://jwt.nh.gov/?src_route=/iExplore/Explore-Dashboard"
          originalSourceText="NH DOE iExplore"
          additionalSourceInfo="Compare view with State of New Hampshire selected, Average Class Size downloaded as CSV; each download holds three years"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/average-class-size/state"
          loadedFromText="State Average Class Size Downloads (CSV)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Child Care Programs"
          description="Every licensed child care program in New Hampshire: its type, the ages it serves, its capacity and openings, hours, rates, quality rating, Head Start, whether it accepts child care scholarships, and its licensing visits, from the state's Child Care Search."
          originalSource="https://new-hampshire.my.site.com/nhccis/NH_ChildCareSearch"
          originalSourceText="NH DHHS Child Care Search"
          additionalSourceInfo="The search's provider list and each program's own page"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/child-care"
          loadedFromText="Child Care Programs (JSON)"
          additionalLoadedInfo="Downloaded November 13, 2026: 735 programs."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Cohort Counts By School"
          description="Beginning with 2009-2010, the Department will report the NH Annual Graduate Rate based on a cohort model using US Department of Education established parameters. This report identifies the number of students who graduated in four years with a regular high school diploma or an adult high school diploma and the graduation rate by school and district."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FPerformance%20Data%2FDropouts%20and%20Completers%2FCohort%20Counts%20By%20School&name=Cohort%20Counts%20By%20School&categoryName=Dropouts%20and%20Completers&categoryId=23"
          originalSourceText="NH DOE Cohort Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/cohort-graduation"
          loadedFromText="Cohort Reports (XLSX)"
          additionalLoadedInfo="2024-2025 is preliminary data; it will be replaced when the state finalizes it."
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Completers By Status By School"
          description="Summary of the status of high school graduates & other completers by school"
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FPerformance%20Data%2FDropouts%20and%20Completers%2FCompleters%20By%20Status%20By%20School&name=Completers%20By%20Status%20By%20School&categoryName=Dropouts%20and%20Completers&categoryId=23"
          originalSourceText="NH DOE Completers Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/completers"
          loadedFromText="Completers Reports (XLSX)"
          additionalLoadedInfo="2024-2025 is preliminary data; it will be replaced when the state finalizes it."
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Cost Per Pupil By District"
          description="Cost per Pupil is based on current expenditures as reported on each school district's Annual Financial Report (DOE-25). Cost per pupil represents current expenditures less tuition and transportation costs. Any food service revenue is deducted from current expenditures before dividing by ADM in attendance. Capital and debt service are not current expenditures and are not included."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/financial-reports"
          originalSourceText="NH DOE Cost Per Pupil Report (XLSX)"
          additionalSourceInfo="Found under the 'Cost Per Pupil By District' heading"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/cost-per-pupil"
          loadedFromText="Cost Per Pupil Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="District List"
          description="Mapping of district id's, their related names, the towns that are encompased by them, the grades their schools support, as well as the SAU they belong to."
          originalSource="https://my.doe.nh.gov/myNHDOE/Help/PublicReports.aspx?ReportName=DistrictTown"
          originalSourceText="NH DOE District / Town Report"
          additionalSourceInfo="Only districts and schools on the state's current lists are shown"
          loadedFrom="https://github.com/mkorthuis/education-backend/blob/main/backend/app/alembic/assets/2026-district-list.csv"
          loadedFromText="2026 District List (CSV)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Early Exit and Dropout Rates Grades 9-12 (2020 or later)"
          description="Dropout numbers and rates are reported by districts operating high schools and for the two public academies."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FPerformance%20Data%2FDropouts%20and%20Completers%2FEarly%20Exit%20and%20Dropout%20Rates%20for%20Grades%209%20-%2012%20(2020%20or%20later)&name=Early%20Exit%20and%20Dropout%20Rates%20for%20Grades%209%20-%2012%20(2020%20or%20later)&categoryName=Dropouts%20and%20Completers&categoryId=23"
          originalSourceText="NH DOE Exit Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/early-exit-dropout"
          loadedFromText="Exit And Dropout Reports (XLSX)"
          additionalLoadedInfo="Loaded through 2023-2024."
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="EFA Grants"
          description="The calculation of the Education Freedom Accounts pursuant to RSA 194 F:2, I. The data is categorized by municipality where the EFA student resides."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/other-state-aid-programs#EdFreedomAccounts"
          originalSourceText="NH DOE EFA Grant Reports (XLSX)"
          additionalSourceInfo="Found under the 'Education Freedom Accounts' heading"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/education-freedom-account"
          loadedFromText="EFA Grants (XLSX)"
          additionalLoadedInfo="2026-2027 is the state's preliminary count as of August 2, 2026."
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="EFA Payments and Students By Provider"
          description="What Education Freedom Account families paid each school and provider, by category such as tuition, curriculum and tutoring, for 2021-2022 to 2024-2025, and the number of EFA students each private school served in 2025, from the Children's Scholarship Fund, which runs the EFA program."
          originalSource="https://nh.scholarshipfund.org/efa-reporting-and-fact-sheets/"
          originalSourceText="Children's Scholarship Fund EFA Reports"
          additionalSourceInfo="The EFA Expenditure Reports, years 1 to 4, and 'Number Served Last Year', copied from the reports' PDFs"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/education-freedom-account-provider"
          loadedFromText="EFA Payments By Provider (CSV)"
          additionalLoadedInfo="The Children's Scholarship Fund marks these reports as drafts."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="English Learners"
          description="October 1st counts of English learners for each school district and the state: students eligible for English language services (receiving them, or eligible but not served), and former English learners monitored for four years after reaching proficiency. Reported by district only."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FDemographic%20Data%2FEnrollments%20-%20Demographic%20Categories%2FLimited%20English%20Proficiency%20Enrollment&name=Limited%20English%20Proficiency%20Enrollment&categoryName=Enrollments%20-%20Demographic%20Categories&categoryId=19"
          originalSourceText="NH DOE Limited English Proficiency Enrollment"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/english-learner"
          loadedFromText="English Learner Reports (XLSX)"
          additionalLoadedInfo="Loaded from 2013-2014; the earlier reports have no English learner counts."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Financial Reports"
          description="DOE-25 Financial Documents for districts and public charter schools by year. Statewide totals cover school districts only."
          originalSource="https://my.doe.nh.gov/iPlatform/DOE25/DOE25Reports"
          originalSourceText="NH DOE iPlatform DOE-25 Reports (XLSX)"
          additionalSourceInfo="One form downloaded for each district or charter school for each fiscal year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/finance"
          loadedFromText="DOE-25 Forms (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Free and Reduced School Lunch Eligibility"
          description="October 1st counts of kindergarten through grade 12 students, and those eligible for free or reduced-price lunch, for each school. District figures add up the district's schools; the state figure covers every public school, including academies, charter and interstate schools."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FDemographic%20Data%2FFree%20and%20Reduced%20School%20Lunch%20Eligibility%2FFree%20Reduced%20K-12%20School%20Lunch%20Eligibility%20Rates%20by%20School&name=Free%20Reduced%20K-12%20School%20Lunch%20Eligibility%20Rates%20by%20School&categoryName=Free%20and%20Reduced%20School%20Lunch%20Eligibility&categoryId=18"
          originalSourceText="NH DOE Free Reduced K-12 School Lunch Eligibility Rates by School"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/reduced-lunch"
          loadedFromText="Free and Reduced Lunch Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Full Time Staff Count By District"
          description="Reported for each school district is the full time equivalent staff count."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnvironment%20Data%2FStaff%20Reports%2FFull%20Time%20Equivalent%20Staff%20Count%20by%20District&name=Full%20Time%20Equivalent%20Staff%20Count%20by%20District&categoryName=Staff%20Reports&categoryId=27"
          originalSourceText="NH DOE Staff Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/staff/staff-count"
          loadedFromText="Staff Counts By District Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="NAEP Equivalents of State Proficiency Standards"
          description="Where each state's own test sets its bar for proficient, placed on the NAEP scale, for reading and math in grades 4 and 8, from 2005 to 2022. This shows how demanding New Hampshire's standard is compared with other states'. From the National Center for Education Statistics' state mapping studies."
          originalSource="https://nces.ed.gov/nationsreportcard/studies/statemapping/data_tables.aspx"
          originalSourceText="NCES State Mapping Study Data Tables"
          additionalSourceInfo="Each year's table downloaded as Excel; the 2005-2009 study's tables from its findings pages"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/naep-state-mapping"
          loadedFromText="State Mapping Tables (XLSX, HTML)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="NAEP: The Nation's Report Card"
          description="Reading and math results in grades 4 and 8 for every state, Washington, D.C., the Department of Defense schools and the nation's public schools, 2003 to 2024, from the National Assessment of Educational Progress, which the National Center for Education Statistics runs. Includes NAEP's own tests of whether New Hampshire differs from each place and from its earlier years, and results by student group for New Hampshire and the nation."
          originalSource="https://www.nationsreportcard.gov/ndecore/xplore/NDE"
          originalSourceText="NAEP Data Explorer (NCES)"
          additionalSourceInfo="Downloaded from NCES's NAEP Data Service, the data behind the NAEP Data Explorer. New Hampshire's comparisons with other states are NAEP's, adjusted for comparing every state at once, as in NAEP's state reports."
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/naep"
          loadedFromText="NAEP Results (JSON)"
          additionalLoadedInfo="Groups with too few New Hampshire students for NAEP to report are marked as not reported."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Private School Enrollment By Grade"
          description="October 1st enrollment by grade for each private (nonpublic) school, as reported to the state."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnrollment%20Data%2FHome%20Education%20and%20NonPublic%20Enrollments%2FNonPublic%20School%20Enrollments%20by%20Grade&name=NonPublic%20School%20Enrollments%20by%20Grade&categoryName=Home%20Education%20and%20NonPublic%20Enrollments&categoryId=11"
          originalSourceText="NH DOE NonPublic School Enrollments by Grade"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/private-enrollments"
          loadedFromText="Private School Enrollment Reports (XLSX)"
          additionalLoadedInfo="Loaded from 2011-2012 to 2025-2026. The state's 2026-2027 report lists no schools yet."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Private School Form 990 Filings"
          description="Revenue, spending, staff pay, assets and debts from the federal tax returns (IRS Form 990) of the nonprofit organizations that run New Hampshire's private schools, mostly for fiscal years 2022 to 2025."
          originalSource="https://www.irs.gov/charities-non-profits/form-990-series-downloads"
          originalSourceText="IRS Form 990 Series Downloads"
          additionalSourceInfo="Each return's e-filed data, read from the GivingTuesday copy of the IRS data. Which organization files for each school was matched in our research."
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/private-990"
          loadedFromText="Form 990 Returns (JSON)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Private School Restraints and Seclusions"
          description="The number of restraints and seclusions reported at each private (nonpublic) school, with its enrollment, from the state's annual restraint and seclusion reports, 2018-2019 to 2025-2026."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/school-safety-data-collection/restraint-and-seclusion-data"
          originalSourceText="NH DOE Restraint and Seclusion Reports (PDF)"
          additionalSourceInfo="The nonpublic school pages of each year's report, copied from the PDFs and checked against each report's totals"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/private-safety"
          loadedFromText="Private School Restraints and Seclusions (CSV)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Private School Survey"
          description="The National Center for Education Statistics' survey of every private school, taken every two years: its students and teachers, religious affiliation, type and level of school, the length of its school day, its students' race and ethnicity, and the share of its seniors who went on to four-year colleges. For New Hampshire's private schools in 2017-2018, 2019-2020, 2021-2022 and 2023-2024."
          originalSource="https://nces.ed.gov/surveys/pss/pssdata.asp"
          originalSourceText="NCES Private School Survey Data"
          additionalSourceInfo="New Hampshire's rows of each survey's public-use file"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/private-school-survey"
          loadedFromText="Private School Survey (CSV)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Property Tax Rates By Town"
          description="Each town's property tax rate and its parts (town, county, local school and state education), its equalization ratio and full value tax rate, and its assessed valuation, for tax years 2014 to 2026, from the NH Department of Revenue Administration."
          originalSource="https://www.revenue.nh.gov/about-dra/municipal-and-property-division/municipal-and-property-reports/municipal-and-village"
          originalSourceText="NH DRA Municipal and Village District Tax Rates"
          additionalSourceInfo="Earlier years' files from the Internet Archive's copies of the department's site"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/property-tax"
          loadedFromText="Property Tax Rate Files (XLSX, PDF)"
          additionalLoadedInfo="2026 has the 231 towns whose rates were set by December 28, 2026. The other six, and the 2026 equalization ratios, will be added when the department publishes them."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Public School Enrollment By Grade"
          description="October 1st enrollments by school by grade are reported for each of the New Hampshire school districts by school."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnrollment%20Data%2FEnrollments%20By%20Grade%2FPublic%20School%20Enrollments%20by%20Grade&name=Public%20School%20Enrollments%20by%20Grade&categoryName=Enrollments%20by%20Grade&categoryId=10"
          originalSourceText="NH DOE Enrollment Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/enrollments"
          loadedFromText="Enrollment Reports (XLSX)"
          additionalLoadedInfo="Loaded through 2024-2025."
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Question 2 Ballot Results"
          description="Results of Question 2 on the November 3, 2026 ballot, required by HB 1300: whether each school district caps its school property tax, and each SAU caps its central-office spending at 6%. Each needs at least 60% of the votes in its towns. Votes for every school district, SAU and town."
          originalSource="https://www.wmur.com/article/town-district-question-2-results-nh-110926/74379244"
          originalSourceText="WMUR: Question 2 Results by Town and School District"
          additionalSourceInfo="Unofficial results, updated November 9, 2026. WMUR lists each town under one SAU, so a few SAU totals leave towns out; our files note them."
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/question-two"
          loadedFromText="Question 2 Results (CSV)"
          additionalLoadedInfo="A district's result is final once its school board ratifies it. Certified results will replace these when they're published."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="SAU List"
          description="List of SAU's, key officials, and their contact information"
          originalSource="https://my.doe.nh.gov/myNHDOE/Help/PublicReports.aspx?ReportName=SAUListCSV"
          originalSourceText="NH DOE SAU List (XLS)"
          loadedFrom="https://github.com/mkorthuis/education-backend/raw/refs/heads/main/backend/app/alembic/assets/2026-sau-list.xls"
          loadedFromText="2026 SAU List (XLS)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="School List"
          description="Name of each school, Contact information include the principal, their type, and grade level."
          originalSource="https://my.doe.nh.gov/myNHDOE/Help/PublicReports.aspx?ReportName=SchoolListCSV"
          originalSourceText="NH DOE School List (XLS)"
          additionalSourceInfo="Schools no longer on the state's list keep their history but are not listed. Public charter schools are listed with the public schools; each is run by its own board, so it belongs to no district. Private schools on the list have pages of their own, with the figures from the private school sources on this page"
          loadedFrom="https://github.com/mkorthuis/education-backend/raw/refs/heads/main/backend/app/alembic/assets/2026-school-list.xls"
          loadedFromText="2026 School List (XLS)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="School Metrics"
          description="Multiple metrics to compare schools against."
          originalSource="https://jwt.nh.gov/?src_route=/iExplore/Explore-Dashboard&debug_session=false&toolbar=Hidden&Width=1300px&Height=1600px"
          originalSourceText="NH DOE iExplore Dashboard"
          additionalSourceInfo="Pulled using the download function on the iExplore dashboard."
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets"
          loadedFromText="School Metrics Files"
          additionalLoadedInfo="Files include: 2025-school-metrics.xlsx, 2024-school-metrics.xlsx, 2021-school-metrics.xlsx, and 2018-school-metrics.xlsx"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="School Safety"
          description="The School Safety Data Collection is completed by the school principal or designee and certified by the superintendent at the end of each school year. It includes data concerning restraints and seclusions, harassment, bullying, student discipline, school safety and truancy. The data is used for state and federal reporting and is required under many state and federal laws"
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/school-safety-data-collection"
          originalSourceText="Safety Data (XLSX)"
          additionalSourceInfo="Found under the yearly headings"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/safety"
          loadedFromText="Safety Data Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="School System Finances By State"
          description="Revenue of every state's public school systems from federal, state and local sources, and the programs and taxes within them, such as Title I, special education and property taxes, for fiscal years 2010 to 2024, from the U.S. Census Bureau. Includes the fall enrollment the Census Bureau uses for per-pupil amounts; the site calculates shares and revenue per pupil from these figures."
          originalSource="https://www2.census.gov/programs-surveys/school-finances/tables/"
          originalSourceText="Census Bureau Annual Survey of School System Finances"
          additionalSourceInfo="Each year's school-system data file added up by state and checked against the Census Bureau's own state totals"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/census-finance"
          loadedFromText="State Revenue and Enrollment (JSON)"
          additionalLoadedInfo="2019 and 2021 come from the Census Bureau's revised Excel files. Its 2024 summary table shows Nebraska's local revenue in error; the school-system data is used instead."
        />
        <Divider sx={{ my: 2 }} />


        <DataSourceItem
          title="Special Education Aid"
          description="The state's aid to each school district for students whose special education costs more than three and a half times the state average cost per pupil (called catastrophic aid until 2017): each district's costs for those students, the share the state owed, and the aid it paid, which is less when the state's appropriation falls short. For fiscal years 2021 to 2026."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/other-state-aid-programs"
          originalSourceText="NH DOE Other State Aid Programs"
          additionalSourceInfo="Each year's special education aid table; fiscal year 2024's copied from the state's PDF"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/special-education-aid"
          loadedFromText="Special Education Aid (CSV)"
          additionalLoadedInfo="The state leaves each district's number of students out, so it isn't shown."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="State Proficiency Targets"
          description="The state's interim targets for the percent of students proficient in English language arts and math, from New Hampshire's ESSA Consolidated State Plan. A 2022 amendment approved by the U.S. Department of Education moved the targets two years later because of COVID-19; the final (long-term goal) year is 2026-2027."
          originalSource="https://www.education.nh.gov/sites/g/files/ehbemt326/files/files/inline-documents/essaconsolidatednhstateplan.pdf"
          originalSourceText="NH ESSA Consolidated State Plan (PDF)"
          additionalSourceInfo="Table 1, 'Long-term goals and interim targets for all students in NH', shifted two years"
          loadedFrom="https://github.com/mkorthuis/education-backend/blob/main/backend/app/alembic/assets/state_targets.csv"
          loadedFromText="State Targets (CSV)"
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="State Revenue By Source"
          description="The State of New Hampshire's General Fund and Education Trust Fund revenue from each tax and other source, such as the business profits tax, the meals and rooms tax and the Lottery Commission, for fiscal years 2024 and 2025, with each tax's current rate from the law that sets it. Used by the State Share of School Funding page."
          originalSource="https://www.das.nh.gov/accounting/FY%2025/FY_2025_Annual_Comprehensive_Financial_Report.pdf"
          originalSourceText="State of New Hampshire Annual Comprehensive Financial Report, FY2025"
          additionalSourceInfo="The audited Schedule of Unrestricted Revenue and the Education Trust Fund's schedule; rates from the RSAs"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/state-revenue"
          loadedFromText="State Revenue and Sources (CSV)"
          additionalLoadedInfo="Each year's sources add up to the report's own total. Meals and rooms revenue is after towns' 30% share; the gross is kept for figuring a rate change."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="State Total Expenditures"
          description="Compilation of each school district's Annual Financial Report (DOE-25) data indicating expenditures and costs at each grade level."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/financial-reports"
          originalSourceText="NH DOE State Expenditure Files (CSV)"
          additionalSourceInfo="Can be found under the heading 'State Average Cost Per Pupil and Total Expenditures'"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/state-expenditure"
          loadedFromText="State Expenditure Reports (CSV)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="State Totals: Public and Private Fall Enrollments"
          description="Statewide October 1 enrollment by grade for each type of school: public district schools, public academies and joint maintenance agreement schools, public charter schools, interstate schools and nonpublic (private) schools. Education Freedom Account students aren't included."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnrollment%20Data%2FState%20Totals%2FState%20Totals%20Ten%20Years%20Public%20and%20Private%20Fall%20Enrollments&name=State%20Totals%20Ten%20Years%20Public%20and%20Private%20Fall%20Enrollments&categoryName=State%20Totals&categoryId=12"
          originalSourceText="NH DOE State Totals Ten Years Public and Private Fall Enrollments"
          additionalSourceInfo="Each export covers ten school years; two exports cover 2007-2008 through 2026-2027"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/state-enrollment-type"
          loadedFromText="State Enrollment Totals Reports (XLSX)"
          additionalLoadedInfo="Readiness (a class between kindergarten and grade 1) is counted as grade 1, as the report does."
        />
        <Divider sx={{ my: 2 }} />

        <DataSourceItem
          title="Teacher Attainment By District"
          description="Reported for each district are the percent of individuals who hold a Bachelor's, Master's and beyond Master's Degrees. This data has been collected for full and part-time teachers of grades kindergarten through high school (preschool teachers are not included). This data does not include administrators and non-teacher professionals."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnvironment%20Data%2FStaff%20Reports%2FTeacher%20Attainment&name=Teacher%20Attainment&categoryName=Staff%20Reports&categoryId=27"
          originalSourceText="NH DOE Teacher Attainment Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/staff/teacher-attainment"
          loadedFromText="Teacher Attainment By District Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Teacher Average Salary By District"
          description="By district, the number of full-time classroom teachers and their average salary is reported."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FFinancial%20Data%2FStaff%20Salary%20Reports%2FTeacher%20Average%20Salary&name=Teacher%20Average%20Salary&categoryName=Staff%20Salary%20Reports&categoryId=15"
          originalSourceText="NH DOE Teacher Average Salary Report"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/staff/teacher-average-salary"
          loadedFromText="Teacher Average Salary (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Teacher Salary Schedule"
          description="Reported for each school district, the minimum and maximum salary and number of steps for each degree band (Bachelors, Bachelors + 15 and + 30 credits, Masters, Masters + 15, + 30 and + 45 credits), from the teacher salary schedules districts submit each year. Districts that did not report a schedule have no salary band data."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FFinancial%20Data%2FStaff%20Salary%20Reports%2FTeacher%20Salary%20Schedule&name=Teacher%20Salary%20Schedule&categoryName=Staff%20Salary%20Reports&categoryId=15"
          originalSourceText="NH DOE Teacher Salary Schedule Report"
          additionalSourceInfo="Export function used to download a report for each year, from 2023-2024"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/staff/teacher-starting-salary"
          loadedFromText="Teacher Salary Schedule Reports (XLSX)"
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Town Enrollments"
          description="Number of public school students by the town they live in, as of October 1. Home-schooled students and students at private or out-of-state schools are not included."
          originalSource="https://my.doe.nh.gov/iPlatform/Report/Report?path=%2FBDMQ%2FiPlatform%20Reports%2FEnrollment%20Data%2FEnrollments%20by%20Grade%2FTown%20Level%20Enrollment%20By%20Grade&name=Town%20Enrollment%20By%20Grade&categoryName=Enrollments%20by%20Grade&categoryId=10"
          originalSourceText="NH DOE Town Enrollment By Grade"
          additionalSourceInfo="Export function used to download a report for each year"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/town-enrollments"
          loadedFromText="Town Enrollments Reports (XLSX)"
          additionalLoadedInfo="Loaded from 2013-2014; the 2011-2012 and 2012-2013 reports list every town with no students."
        />
        <Divider sx={{ my: 2 }} />
        
        <DataSourceItem
          title="Valuations, Property Tax Assessments, and School Rates"
          description="For districts, and towns within districts, the following items are reported: assessed valuation, equalized valuation, total tax assessment, school tax assessment, the portion of revenue returned to towns (BPT) to be applied to the school assessment, assessed total tax rate, assessed school tax rate, equalized total tax rate, equalized school tax rates, and the percentage which school tax is of total tax. For more detailed information see the NH School District Profiles."
          originalSource="https://www.education.nh.gov/who-we-are/division-of-educator-and-analytic-resources/bureau-of-education-statistics/financial-reports"
          originalSourceText="NH DOE Assessment Reports (XLSX)"
          additionalSourceInfo="Found under the 'Valuations, Property Tax Assessments, and School Tax Rates' heading"
          loadedFrom="https://github.com/mkorthuis/education-backend/tree/main/backend/app/alembic/assets/equalized-value"
          loadedFromText="Assessments Reports (XLSX)"
        />

        <HowToCite />
      </Box>
    </Container>
  );
};

interface DataSourceItemProps {
  title: string;
  description: string;
  originalSource: string;
  originalSourceText: string;
  additionalSourceInfo?: string;
  loadedFrom?: string;
  loadedFromText?: string;
  additionalLoadedInfo?: string;
}

const DataSourceItem: React.FC<DataSourceItemProps> = ({
  title,
  description,
  originalSource,
  originalSourceText,
  additionalSourceInfo,
  loadedFrom,
  loadedFromText,
  additionalLoadedInfo
}) => {
  return (
    <>
      <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
        {title}
      </Typography>
      
      <Typography variant="body1">
        {description}
      </Typography>
      
      <Box sx={{ 
        display: 'flex', 
        flexDirection: { xs: 'column', md: 'row' }, 
        mt: 1,
        mb: 2
      }}>
        <Box sx={{ flex: 1, mb: { xs: 2, md: 0 }, mr: { xs: 0, md: 2 } }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
            Original Source:
          </Typography>
          <Link href={originalSource} target="_blank" rel="noopener noreferrer">
            {originalSourceText}
          </Link>
          {additionalSourceInfo && (
            <Typography variant="body2" sx={{ mt: 1, fontSize: '0.85rem', color: 'text.secondary' }}>
              {additionalSourceInfo}
            </Typography>
          )}
        </Box>
        
        <Box sx={{ flex: 1 }}>
          {loadedFrom && loadedFromText && (
            <>
              <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                Loaded From:
              </Typography>
              <Link href={loadedFrom} target="_blank" rel="noopener noreferrer">
                {loadedFromText}
              </Link>
              {additionalLoadedInfo && (
                <Typography variant="body2" sx={{ mt: 1, fontSize: '0.85rem', color: 'text.secondary' }}>
                  {additionalLoadedInfo}
                </Typography>
              )}
            </>
          )}
        </Box>
      </Box>
    </>
  );
};

export default DataSources; 