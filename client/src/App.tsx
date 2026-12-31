import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/NotFound';
import { Route, Switch } from 'wouter';
import ErrorBoundary from './components/ErrorBoundary';
import { LangProvider } from './contexts/LangContext';
import { ThemeProvider } from './contexts/ThemeContext';
import SecureFamilySchool from './pages/SecureFamilySchool';
import AccountSchool from './pages/AccountSchool';

function Router() {
  return (
    <Switch>
      <Route path="/" component={SecureFamilySchool} />
      <Route path="/account" component={AccountSchool} />
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <LangProvider>
        <ThemeProvider defaultTheme="light">
          <TooltipProvider>
            <Toaster />
            <Router />
          </TooltipProvider>
        </ThemeProvider>
      </LangProvider>
    </ErrorBoundary>
  );
}

export default App;
