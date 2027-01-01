import { lazy } from 'react';
import { matchPath } from 'react-router-dom';
import { noDataYet, noDataYetReason } from '@/features/school/utils/labels';

// Define the types for the page registry
export type PageEntry = {
  id: string;
  component: any;
  urlPatterns: string[];
  displayName: string;
  shortName?: string;
  order: number;
  requiresId?: boolean;
  paramExtraction?: {
    districtIdParam?: string;
    schoolIdParam?: string;
  };
  dataRequirements?: {
    district?: string[];
    school?: string[];
  };
  enabled: boolean | ((entity: any) => boolean);
  tooltip?: string | ((entity: any) => string);
  /**
   * False for a page not written at build time (the Ask page about a district or school): the server
   * serves its place's overview page at its address, and the app shows the page
   */
  prerender?: boolean;
  /** A general page with a town to pick: it has the tabs of the town's district (see useTownLinks) */
  townTabs?: boolean;
};

export type PageCategory = {
  [key: string]: PageEntry;
};

export type PageRegistry = {
  [key: string]: PageCategory;
};

// Import components lazily for better performance
const Home = lazy(() => import('@/pages/Home'));
const DistrictList = lazy(() => import('@/pages/DistrictList'));
const SchoolList = lazy(() => import('@/pages/SchoolList'));
const AskPage = lazy(() => import('@/features/ask/AskPage'));
const District = lazy(() => import('@/features/district/pages/District'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const Terms = lazy(() => import('@/pages/Terms'));
const Contact = lazy(() => import('@/pages/Contact'));
const FAQ = lazy(() => import('@/pages/FAQ'));
const About = lazy(() => import('@/pages/About'));
const DataSources = lazy(() => import('@/pages/DataSources'));
const PropertyTaxes = lazy(() => import('@/features/taxes/pages/PropertyTaxes'));
// District components
const AcademicAchievement = lazy(() => import('@/features/district/components/AcademicAchievement'));
const Outcomes = lazy(() => import('@/features/district/components/Outcomes'));
const Financials = lazy(() => import('@/features/district/components/Financials'));
const Safety = lazy(() => import('@/features/district/components/Safety'));
const Staff = lazy(() => import('@/features/district/components/Staff'));
const EducationFreedomAccount = lazy(() => import('@/features/district/components/EducationFreedomAccount'));
const ContactInformation = lazy(() => import('@/features/district/components/ContactInformation'));
const Enrollment = lazy(() => import('@/features/district/components/Enrollment'));

// State components
const StateOverview = lazy(() => import('@/features/state/pages/StateOverview'));
const StateAcademics = lazy(() => import('@/features/state/pages/StateAcademics'));
const StateOutcomes = lazy(() => import('@/features/state/pages/StateOutcomes'));
const StateFinancials = lazy(() => import('@/features/state/pages/StateFinancials'));
const StateStaff = lazy(() => import('@/features/state/pages/StateStaff'));
const StateEnrollment = lazy(() => import('@/features/state/pages/StateEnrollment'));
const StateSafety = lazy(() => import('@/features/state/pages/StateSafety'));
const StateEfa = lazy(() => import('@/features/state/pages/StateEfa'));
const StateShare = lazy(() => import('@/features/state/pages/StateShare'));

// School components
const School = lazy(() => import('@/features/school/pages/School'));
const SchoolAcademic = lazy(() => import('@/features/school/components/AcademicAchievement'));
const SchoolOutcomes = lazy(() => import('@/features/school/components/Outcomes'));
const SchoolSafety = lazy(() => import('@/features/school/components/Safety'));
const SchoolContact = lazy(() => import('@/features/school/components/ContactInformation'));
const SchoolEnrollment = lazy(() => import('@/features/school/components/Enrollment'));

// Create the page registry
export const PAGE_REGISTRY: PageRegistry = {
  general: {
    home: {
      id: 'general.home',
      component: Home,
      urlPatterns: ['/'],
      displayName: 'NH Education Facts',
      order: 1,
      enabled: true,
    },
    about: {
      id: 'general.about',
      component: About,
      urlPatterns: ['/about'],
      displayName: 'About Us',
      order: 2,
      enabled: true,
    },
    districts: {
      id: 'general.districts',
      component: DistrictList,
      urlPatterns: ['/districts'],
      displayName: 'All Districts',
      order: 3,
      enabled: true,
    },
    schools: {
      id: 'general.schools',
      component: SchoolList,
      urlPatterns: ['/schools'],
      displayName: 'All Schools',
      order: 4,
      enabled: true,
    },
    ask: {
      id: 'general.ask',
      component: AskPage,
      // A shared conversation's link carries its last answer's id: /ask/k3J9xQ2mWb (see askRoute)
      urlPatterns: ['/ask', '/ask/:chat'],
      displayName: 'Ask a Question',
      order: 5,
      enabled: true,
    },
    propertyTaxes: {
      id: 'general.propertyTaxes',
      component: PropertyTaxes,
      urlPatterns: ['/property-taxes'],
      displayName: 'How Your Property Taxes Fund Local Schools',
      shortName: 'Property Taxes',
      order: 5,
      enabled: true,
      townTabs: true,
    },
    datasources: {
      id: 'general.datasources',
      component: DataSources,
      urlPatterns: ['/datasources'],
      displayName: 'Data Sources',
      order: 5,
      enabled: true,
    },
    privacy: {
      id: 'general.privacy',
      component: Privacy,
      urlPatterns: ['/privacy'],
      displayName: 'Privacy Policy',
      order: 6,
      enabled: true,
    },
    terms: {
      id: 'general.terms',
      component: Terms,
      urlPatterns: ['/terms'],
      displayName: 'Terms of Use',
      order: 7,
      enabled: true,
    },
    contact: {
      id: 'general.contact',
      component: Contact,
      urlPatterns: ['/contact'],
      displayName: 'Contact Us',
      order: 8,
      enabled: true,
    },
    faq: {
      id: 'general.faq',
      component: FAQ,
      urlPatterns: ['/faq'],
      displayName: 'FAQ',
      order: 9,
      enabled: true,
    },
  },

  state: {
    overview: {
      id: 'state.overview',
      component: StateOverview,
      urlPatterns: ['/state'],
      displayName: 'Explore Statewide Data',
      shortName: 'Overview',
      order: 1,
      enabled: true,
    },
    academic: {
      id: 'state.academic',
      component: StateAcademics,
      // The second form names the test the chart shows, e.g. /state/academic/math
      urlPatterns: ['/state/academic', '/state/academic/:subjectName'],
      displayName: 'Academic Performance',
      shortName: 'Academics',
      order: 2,
      enabled: true,
    },
    outcomes: {
      id: 'state.outcomes',
      component: StateOutcomes,
      urlPatterns: ['/state/outcomes'],
      displayName: 'Graduation / College',
      shortName: 'Graduation',
      order: 3,
      enabled: true,
    },
    financials: {
      id: 'state.financials',
      component: StateFinancials,
      urlPatterns: ['/state/financials'],
      displayName: 'Financials',
      shortName: 'Financials',
      order: 4,
      enabled: true,
    },
    share: {
      id: 'state.share',
      component: StateShare,
      urlPatterns: ['/state/state-share'],
      displayName: 'What Happens When the State of New Hampshire Pays More for Schools?',
      shortName: 'State Share',
      order: 5,
      enabled: true,
    },
    safety: {
      id: 'state.safety',
      component: StateSafety,
      urlPatterns: ['/state/safety'],
      displayName: 'Safety',
      shortName: 'Safety',
      order: 6,
      enabled: true,
    },
    staff: {
      id: 'state.staff',
      component: StateStaff,
      urlPatterns: ['/state/staff'],
      displayName: 'Staff',
      shortName: 'Staff',
      order: 7,
      enabled: true,
    },
    enrollment: {
      id: 'state.enrollment',
      component: StateEnrollment,
      urlPatterns: ['/state/enrollment'],
      displayName: 'Enrollment',
      shortName: 'Enrollment',
      order: 8,
      enabled: true,
    },
    efa: {
      id: 'state.efa',
      component: StateEfa,
      urlPatterns: ['/state/efa'],
      displayName: 'Education Freedom Accounts',
      shortName: 'EFAs',
      order: 9,
      enabled: true,
    },
  },
  
  district: {
    overview: {
      id: 'district.overview',
      component: District,
      urlPatterns: ['/district/:id'],
      displayName: 'District Overview',
      shortName: 'Overview',
      order: 1,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'schools', 'towns', 'sau']
      },
      enabled: true,
    },
    academic: {
      id: 'district.academic',
      component: AcademicAchievement,
      urlPatterns: ['/district/:id/academic/:subjectName?'],
      displayName: 'Academic Performance',
      shortName: 'Academics',
      order: 2,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'schools']
      },
      enabled: (district) => district && district.schools && district.schools.length > 0,
      tooltip: (district) => district.schools && district.schools.length === 0 
        ? 'Your town does not operate schools. Please view the districts who receive your students for information' 
        : '',
    },
    outcomes: {
      id: 'district.outcomes',
      component: Outcomes,
      urlPatterns: ['/district/:id/outcomes'],
      displayName: 'Graduation / College',
      shortName: 'Graduation',
      order: 3,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'schools', 'grades']
      },
      enabled: (district) => {
        const hasSchools = district && district.schools && district.schools.length > 0;
        const hasGraduationGrade = district && district.grades && 
          district.grades.some((grade: any) => grade.name === import.meta.env.VITE_GRADUATION_GRADE);
        return hasSchools && hasGraduationGrade;
      },
      tooltip: (district) => {
        const hasSchools = district && district.schools && district.schools.length > 0;
        const hasGraduationGrade = district && district.grades && 
          district.grades.some((grade: any) => grade.name === import.meta.env.VITE_GRADUATION_GRADE);
        
        if (!hasSchools) {
          return 'Your town does not operate schools. Please view the districts who receive your students for information';
        } else if (!hasGraduationGrade) {
          return `This district does not educate ${import.meta.env.VITE_GRADUATION_GRADE} students. Please view the districts who receive your ${import.meta.env.VITE_GRADUATION_GRADE} students for information.`;
        }
        return '';
      },
    },
    financials: {
      id: 'district.financials',
      component: Financials,
      urlPatterns: ['/district/:id/financials/:tab?'],
      displayName: 'Financials',
      shortName: 'Financials',
      order: 4,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic']
      },
      enabled: true,
    },
    safety: {
      id: 'district.safety',
      component: Safety,
      urlPatterns: ['/district/:id/safety/:category?'],
      displayName: 'Safety',
      shortName: 'Safety',
      order: 6,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'schools']
      },
      enabled: (district) => district && district.schools && district.schools.length > 0,
      tooltip: (district) => district.schools && district.schools.length === 0 
        ? 'Your town does not operate schools. Please view the districts who receive your students for information' 
        : '',
    },
    staff: {
      id: 'district.staff',
      component: Staff,
      urlPatterns: ['/district/:id/staff'],
      displayName: 'Staff',
      shortName: 'Staff',
      order: 7,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'schools']
      },
      enabled: (district) => district && district.schools && district.schools.length > 0,
      tooltip: (district) => district.schools && district.schools.length === 0 
        ? 'Your town does not operate schools. Please view the districts who receive your students for information' 
        : '',
    },
    enrollment: {
      id: 'district.enrollment',
      component: Enrollment,
      urlPatterns: ['/district/:id/enrollment'],
      displayName: 'Enrollment',
      shortName: 'Enrollment',
      order: 8,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'schools']
      },
      enabled: true,
    },
    efa: {
      id: 'district.efa',
      component: EducationFreedomAccount,
      urlPatterns: ['/district/:id/efa'],
      displayName: 'Education Freedom Accounts',
      shortName: 'EFAs',
      order: 9,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic']
      },
      enabled: true,
    },
    ask: {
      id: 'district.ask',
      component: AskPage,
      urlPatterns: ['/district/:id/ask/:chat?'],
      displayName: 'Ask a Question',
      shortName: 'Ask',
      order: 10,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic']
      },
      enabled: true,
      prerender: false,
    },
    contact: {
      id: 'district.contact',
      component: ContactInformation,
      urlPatterns: ['/district/:id/contact'],
      displayName: 'Contact Information',
      shortName: 'Contact',
      order: 11,
      requiresId: true,
      paramExtraction: {
        districtIdParam: 'id'
      },
      dataRequirements: {
        district: ['basic', 'sau']
      },
      enabled: true,
    },
  },
  
  school: {
    overview: {
      id: 'school.overview',
      component: School,
      urlPatterns: ['/school/:id'],
      displayName: 'School Overview',
      shortName: 'Overview',
      order: 1,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic'],
        district: ['basic', 'sau']
      },
      enabled: true,
    },
    academic: {
      id: 'school.academic',
      component: SchoolAcademic,
      urlPatterns: ['/school/:id/academic/:subjectName?'],
      displayName: 'Academic Performance',
      shortName: 'Academics',
      order: 2,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic'],
        district: ['basic']
      },
      // Greyed out for a new school the state hasn't reported on yet (as are its safety and enrollment)
      enabled: (school) => !noDataYet(school, 'academic'),
      tooltip: (school) => noDataYetReason(school, 'academic') ?? '',
    },
    outcomes: {
      id: 'school.outcomes',
      component: SchoolOutcomes,
      urlPatterns: ['/school/:id/outcomes'],
      displayName: 'Graduation / College',
      shortName: 'Graduation',
      order: 3,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic', 'grades']
      },
      enabled: (school) => {
        const hasGraduationGrade = school && school.grades && 
          school.grades.some((grade: any) => grade.name === import.meta.env.VITE_GRADUATION_GRADE);
        return hasGraduationGrade && !noDataYet(school, 'outcomes');
      },
      tooltip: (school) => {
        const hasGraduationGrade = school && school.grades && 
          school.grades.some((grade: any) => grade.name === import.meta.env.VITE_GRADUATION_GRADE);
        
        if (!hasGraduationGrade) {
          return `This school does not educate ${import.meta.env.VITE_GRADUATION_GRADE} students.`;
        }
        return noDataYetReason(school, 'outcomes') ?? '';
      },
    },
    safety: {
      id: 'school.safety',
      component: SchoolSafety,
      urlPatterns: ['/school/:id/safety/:category?'],
      displayName: 'Safety',
      shortName: 'Safety',
      order: 6,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic'],
        district: ['basic']
      },
      enabled: (school) => !noDataYet(school, 'safety'),
      tooltip: (school) => noDataYetReason(school, 'safety') ?? '',
    },
    enrollment: {
      id: 'school.enrollment',
      component: SchoolEnrollment,
      urlPatterns: ['/school/:id/enrollment'],
      displayName: 'Enrollment',
      shortName: 'Enrollment',
      order: 7,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic'],
        district: ['basic']
      },
      enabled: (school) => !noDataYet(school, 'enrollment'),
      tooltip: (school) => noDataYetReason(school, 'enrollment') ?? '',
    },
    ask: {
      id: 'school.ask',
      component: AskPage,
      urlPatterns: ['/school/:id/ask/:chat?'],
      displayName: 'Ask a Question',
      shortName: 'Ask',
      order: 8,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic'],
        district: ['basic']
      },
      // A school no longer in the state's list has no data in the Ask
      enabled: (school) => school?.is_current !== false,
      tooltip: (school) => school?.is_current === false ? "This school is no longer in the state's list, so there's nothing to ask about it" : '',
      prerender: false,
    },
    contact: {
      id: 'school.contact',
      component: SchoolContact,
      urlPatterns: ['/school/:id/contact'],
      displayName: 'Contact Information',
      shortName: 'Contact',
      order: 9,
      requiresId: true,
      paramExtraction: {
        schoolIdParam: 'id'
      },
      dataRequirements: {
        school: ['basic'],
        district: ['basic']
      },
      enabled: true,
    },
  },
  
  admin: {
    root: {
      id: 'admin.root',
      component: lazy(() => import('@/pages/Admin')),
      urlPatterns: ['/admin'],
      displayName: 'Admin Dashboard',
      order: 1,
      enabled: true,
    },
  }
};

/** Whether the place has the page, as its tabs decide */
export const isPageAvailable = (page: PageEntry, place: unknown) =>
  typeof page.enabled === 'function' ? page.enabled(place) : page.enabled;

// Helper function to get a flat list of all pages
export const getAllPages = (): PageEntry[] => {
  return Object.values(PAGE_REGISTRY).flatMap(category => 
    Object.values(category)
  );
};

// Helper function to extract IDs from URL
export const extractIdsFromUrl = (url: string): { districtId?: number, schoolId?: number } => {
  const result: { districtId?: number, schoolId?: number } = { };
  
  // Direct pattern matching for common URLs to avoid regex issues
  if (url.match(/^\/district\/(\d+)(\/.*)?$/)) {
    const match = url.match(/^\/district\/(\d+)(\/.*)?$/);
    if (match && match[1]) {
      result.districtId = parseInt(match[1]);
      return result;
    }
  }
  
  if (url.match(/^\/school\/(\d+)(\/.*)?$/)) {
    const match = url.match(/^\/school\/(\d+)(\/.*)?$/);
    if (match && match[1]) {
      result.schoolId = parseInt(match[1]);
      return result;
    }
  }
  
  // Continue with the more detailed pattern matching as a fallback
  for (const category of Object.values(PAGE_REGISTRY)) {
    for (const pageKey of Object.keys(category)) {
      const pageEntry = category[pageKey];
      // Skip if no param extraction defined
      if (!pageEntry.paramExtraction) continue;
      
      // Try to match URL with each pattern
      for (const pattern of pageEntry.urlPatterns) {
        // Convert route pattern to regex for matching
        const regexPattern = pattern
          .replace(/:\w+\?/g, '([^/]*)') // Optional parameters
          .replace(/:\w+/g, '([^/]+)');  // Required parameters
        
        // Create regex with the properly converted pattern - no escaping needed
        const regex = new RegExp(`^${regexPattern}$`);
        
        const match = regex.exec(url);
        
        if (match) {
          // Extract parameter values
          const paramNames = (pattern.match(/:\w+(\?)?/g) || [])
            .map(param => param.replace(/^:/, '').replace(/\?$/, ''));
          
          // Create params object from match groups
          const params: Record<string, string> = {};
          paramNames.forEach((name, index) => {
            params[name] = match[index + 1];
          });
          
          // Extract district ID if configured
          if (pageEntry.paramExtraction.districtIdParam && 
              params[pageEntry.paramExtraction.districtIdParam]) {
            result.districtId = parseInt(params[pageEntry.paramExtraction.districtIdParam]);
          }
          
          // Extract school ID if configured
          if (pageEntry.paramExtraction.schoolIdParam && 
              params[pageEntry.paramExtraction.schoolIdParam]) {
            result.schoolId = parseInt(params[pageEntry.paramExtraction.schoolIdParam]);
          }
          
          // Return early once we find a match
          return result;
        }
      }
    }
  }
  
  return result;
}; 

/** Whether a path is the home page */
export const isHomePath = (pathname: string): boolean => pathname === '/' || pathname === '/home';

/** Whether a path is a general page's with the tabs of the district of the town picked on it */
export const hasTownTabs = (pathname: string): boolean =>
  Object.values(PAGE_REGISTRY.general).some(page => page.townTabs && page.urlPatterns.some(pattern => matchPath(pattern, pathname)));

/** Whether a path is one of the general pages (About, the lists, Ask and the like), which, like the
 * home page, have no secondary navigation bar (but for the one above) */
export const isGeneralPath = (pathname: string): boolean =>
  Object.values(PAGE_REGISTRY.general).some(page => page.urlPatterns[0] !== '/' && page.urlPatterns.some(pattern => matchPath(pattern, pathname)));
