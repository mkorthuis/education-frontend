import { CssBaseline, ThemeProvider } from "@mui/material";
import ErrorBoundary from "./components/ErrorBoundary/ErrorBoundary";
import { RouterProvider } from "react-router-dom";
import router from "@routes/index";
import theme from './theme';

const App = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <div className="App" style={{ width: '100%' }}>
          <RouterProvider 
            router={router} 
            future={{
              v7_startTransition: true
            }}
          />
        </div>
      </ThemeProvider>
    </ErrorBoundary>
  )
}

export default App