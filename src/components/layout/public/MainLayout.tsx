import { Box, Container } from "@mui/material";
import Footer from "./Footer/index";
import BackToDistrict from "./BackToDistrict";
import PageOutlet from "../PageOutlet";
import { APP_BAR, SECTION_TABS } from "./headerHeight";
import { useHasSectionTabs } from "./useSectionTabs";

interface MainLayoutProps {
  children?: React.ReactNode;
}

/**
 * Main content layout that includes page content and footer
 */
const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  // Room for the section tabs only where the page has them
  const needsSecondaryNav = useHasSectionTabs();
  
  // Calculate padding based on whether secondary nav is needed
  const topPadding = needsSecondaryNav ? APP_BAR + SECTION_TABS : APP_BAR;
  
  return (
    <Box
      component="main"
      sx={{
        flexGrow: 1,
        width: '100%',
      }}
    >
      {/* Spacing for fixed AppBar */}
      <Box sx={{ height: APP_BAR }} />
      
      {/* Extra spacing for SecondaryNav on desktop (only if needed) */}
      {needsSecondaryNav && <Box sx={{ height: SECTION_TABS }} />}
      
      {/* Page Content */}
      <Container 
        maxWidth="xl"
        sx={{ 
          minHeight: `calc(100vh - ${topPadding}px - 100px)`,
          px: { xs: 2, md: 3 },
          py: 3,
        }}
      >
        {/* School pages: a link back to the school's district */}
        <BackToDistrict />
        {children || <PageOutlet />}
      </Container>
      
      {/* Footer */}
      <Container maxWidth="xl" disableGutters>
        <Footer />
      </Container>
    </Box>
  );
};

export default MainLayout; 