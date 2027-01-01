import { BASE_API_URL } from '../config/constants';
import { buildUrl, fetchData } from '../utils/apiUtils';

const BASE_ENDPOINT_URL = BASE_API_URL + 'finance/';

// Define base interface for finance options
interface BaseFinanceOptions {
    year?: string;
}

interface DistrictFinanceOptions extends BaseFinanceOptions {
    district_id: number;
}

interface RevenueOptions extends BaseFinanceOptions {
    revenue_entry_type_id?: string;
}

interface ExpenditureOptions extends BaseFinanceOptions {
    expenditure_entry_type_id?: string;
}

// Helper function specific to finance endpoints
const buildFinanceUrl = (endpoint: string, options: Record<string, any> = {}): string => {
    return buildUrl(BASE_ENDPOINT_URL, endpoint, options);
};

export const financeApi = {
    // Type endpoints
    getEntryTypes: (forceRefresh = false) => 
        fetchData(buildFinanceUrl('entry-types'), forceRefresh),
    
    getFundTypes: (forceRefresh = false) => 
        fetchData(buildFinanceUrl('fund-types'), forceRefresh),
    
    // Data endpoints
    getFinanceData: (options: DistrictFinanceOptions, forceRefresh = false) => 
        fetchData(buildFinanceUrl('report', options), forceRefresh),
    
    getPerPupilExpendituresForDistrict: (options: DistrictFinanceOptions, forceRefresh = false) => 
        fetchData(buildFinanceUrl('per-pupil/district', options), forceRefresh),
    
    getPerPupilExpendituresForState: (options: BaseFinanceOptions = {}, forceRefresh = false) => 
        fetchData(buildFinanceUrl('per-pupil/state', options), forceRefresh),
    
    getStateExpenditureRollups: (options: BaseFinanceOptions = {}, forceRefresh = false) => 
        fetchData(buildFinanceUrl('state-expenditure-rollup', options), forceRefresh),
    
    getStateRevenue: (options: RevenueOptions = {}, forceRefresh = false) => 
        fetchData(buildFinanceUrl('state-revenue', options), forceRefresh),
    
    getStateExpenditure: (options: ExpenditureOptions = {}, forceRefresh = false) => 
        fetchData(buildFinanceUrl('state-expenditure', options), forceRefresh),

    getStateADM: (options: BaseFinanceOptions = {}, forceRefresh = false) =>
        fetchData(buildFinanceUrl('state-adm', options), forceRefresh),

    // Adequacy aid: a district's state aid each year, with each member town's calculation
    getDistrictAdequacyAid: (districtId: number, forceRefresh = false) =>
        fetchData(buildFinanceUrl(`adequacy-aid/district/${districtId}/calculation`), forceRefresh),

    // A year's rates and steps, and the names and units of the parts its calculation uses
    getAdequacyAidFormula: (year: number, forceRefresh = false) =>
        fetchData(buildFinanceUrl('adequacy-aid/formula', { year }), forceRefresh),

    // Special education aid: each year's threshold, proration and bands, and a district's costs and aid
    getSpecialEducationAidYears: (forceRefresh = false) =>
        fetchData(buildFinanceUrl('special-education-aid/years'), forceRefresh),

    getDistrictSpecialEducationAid: (districtId: number, forceRefresh = false) =>
        fetchData(buildFinanceUrl('special-education-aid/district', { district_id: districtId }), forceRefresh),

    // Property tax: a town's tax rates and school taxes each tax year, with the cooperative it shares them with
    getTownPropertyTax: (options: { town_id?: number; year?: string }, forceRefresh = false) =>
        fetchData(buildFinanceUrl('property-tax/town', options), forceRefresh),

    // Cost per student as districts' own DOE-25 forms work it out, for years the state hasn't published yet
    getFormCostPerPupilForDistrict: (options: DistrictFinanceOptions, forceRefresh = false) =>
        fetchData(buildFinanceUrl('per-pupil/form/district', options), forceRefresh),

    getFormCostPerPupilForState: (options: BaseFinanceOptions = {}, forceRefresh = false) =>
        fetchData(buildFinanceUrl('per-pupil/form/state', options), forceRefresh),

    // What a district, or every one, pays other districts and schools for its students, from fiscal year 2016 on
    getDistrictTuitionPaid: (options: DistrictFinanceOptions, forceRefresh = false) =>
        fetchData(buildFinanceUrl('tuition-paid/district', options), forceRefresh),

    getStateTuitionPaid: (options: BaseFinanceOptions = {}, forceRefresh = false) =>
        fetchData(buildFinanceUrl('tuition-paid/state', options), forceRefresh),

    // What a district's report can't say about its spending, written by hand
    getSpendingNotes: (options: DistrictFinanceOptions, forceRefresh = false) =>
        fetchData(buildFinanceUrl('spending-notes', options), forceRefresh),

    // Where school money comes from each year: property tax with SWEPT, state and federal, and the rest
    getDistrictRevenueSources: (options: DistrictFinanceOptions, forceRefresh = false) =>
        fetchData(buildFinanceUrl('revenue-sources/district', options), forceRefresh),

    getStateRevenueSources: (options: BaseFinanceOptions = {}, forceRefresh = false) =>
        fetchData(buildFinanceUrl('revenue-sources/state', options), forceRefresh),

    // The typical home's market value by month, from Zillow's Home Value Index (credit Zillow wherever it's shown)
    getTownHomeValues: (options: { town_id?: number; year?: string } = {}, forceRefresh = false) =>
        fetchData(buildFinanceUrl('home-value/town', options), forceRefresh),

    getStateHomeValues: (forceRefresh = false) =>
        fetchData(buildFinanceUrl('home-value/state'), forceRefresh),

    // The state share page's model: the state's school revenue, every state's share, each town's school taxes
    getStateShareModel: (forceRefresh = false) =>
        fetchData(buildFinanceUrl('state-share/model'), forceRefresh)
};  