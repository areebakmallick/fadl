import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, Redirect, useLocation, Router as WouterRouter } from 'wouter';
import { useAuth } from '@/lib/fadl';
import { Crescent } from '@/components/brand';
import { AppShell } from '@/components/app-shell';
import Landing from '@/pages/landing';
import Login from '@/pages/login';
import Signup from '@/pages/signup';
import Tonight from '@/pages/tonight';
import PostFood from '@/pages/post';
import Find from '@/pages/find';
import Account from '@/pages/account';
import OpenTables from '@/pages/open-tables';
import Insights from '@/pages/insights';
import About from '@/pages/about';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } });

function Splash() {
  return <div className="night-sky grid min-h-[100dvh] place-items-center"><Crescent className="h-12 w-12 pulse-dot" /></div>;
}

function Router() {
  const { user, isLoading } = useAuth();
  const [loc] = useLocation();
  if (isLoading) return <Splash />;
  const home = user ? (user.role === 'receiver' ? '/find' : '/tonight') : '/';

  if (loc === '/open-tables') {
    return (
      <RoutedErrorBoundary>
        <OpenTables />
      </RoutedErrorBoundary>
    );
  }

  if (loc === '/about') {
    return (
      <RoutedErrorBoundary>
        <About />
      </RoutedErrorBoundary>
    );
  }

  if (!user) {
    return (
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={Landing} />
          <Route path="/login" component={Login} />
          <Route path="/signup" component={Signup} />
          {['/tonight', '/post', '/insights', '/find', '/account'].includes(loc) ? <Route><Redirect to="/login" /></Route> : <Route component={NotFound} />}
        </Switch>
      </RoutedErrorBoundary>
    );
  }
  const isHost = user.role !== 'receiver';
  const isRecv = user.role !== 'host';

  if (loc === '/') {
    return (
      <RoutedErrorBoundary>
        <Landing />
      </RoutedErrorBoundary>
    );
  }

  return (
    <AppShell user={user}>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/login"><Redirect to={home} /></Route>
          <Route path="/signup"><Redirect to={home} /></Route>
          <Route path="/tonight">{isHost ? <Tonight /> : <Redirect to={home} />}</Route>
          <Route path="/post">{isHost ? <PostFood /> : <Redirect to={home} />}</Route>
          <Route path="/insights">{isHost ? <Insights /> : <Redirect to={home} />}</Route>
          <Route path="/find">{isRecv ? <Find /> : <Redirect to={home} />}</Route>
          <Route path="/account" component={Account} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </AppShell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
