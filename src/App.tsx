import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AccessibilityProvider } from './contexts/AccessibilityContext';
import { ToastProvider } from './contexts/ToastContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastContainer } from './components/ui/ToastContainer';
import { TackiDesktopCat, TackiPageLoader } from './components/ui/Logo';
import { NotificationRealtimeListener } from './components/layout/NotificationsMenu';
import { UserProfileModalHost } from './components/profile/UserProfileModal';

const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const WorkspaceShell = lazy(() =>
  import('./components/layout/WorkspaceShell').then((m) => ({
    default: m.WorkspaceShell,
  }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const JoinWorkspacePage = lazy(() =>
  import('./pages/JoinWorkspacePage').then((m) => ({
    default: m.JoinWorkspacePage,
  }))
);
const BoardWorkspacePage = lazy(() =>
  import('./pages/BoardWorkspacePage').then((m) => ({
    default: m.BoardWorkspacePage,
  }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);
const WelcomeOnboardingHost = lazy(() =>
  import('./components/onboarding/WelcomeOnboardingModal').then((m) => ({
    default: m.WelcomeOnboardingHost,
  }))
);
const TermsConsentHost = lazy(() =>
  import('./components/legal/TermsPrivacyModal').then((m) => ({
    default: m.TermsConsentHost,
  }))
);
const TermsPage = lazy(() =>
  import('./pages/TermsPage').then((m) => ({ default: m.TermsPage }))
);

const PageLoader: React.FC = () => <TackiPageLoader />;

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { profile, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!profile) return <Navigate to="/" replace />;
  return <>{children}</>;
};

const PublicAuthRoute: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { profile, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (profile) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
};

export function App() {
  return (
    <AccessibilityProvider>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <NotificationRealtimeListener />
              <Suspense fallback={null}>
                <TermsConsentHost />
                <WelcomeOnboardingHost />
              </Suspense>
              <UserProfileModalHost />
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route
                    path="/"
                    element={
                      <PublicAuthRoute>
                        <AuthPage />
                      </PublicAuthRoute>
                    }
                  />
                  <Route path="/auth" element={<Navigate to="/" replace />} />
                  <Route path="/explore" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/join/:token" element={<JoinWorkspacePage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route
                    element={
                      <ProtectedRoute>
                        <WorkspaceShell />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/analytics" element={<AnalyticsPage />} />
                    <Route path="/settings" element={<Navigate to="/dashboard?tab=settings" replace />} />
                  </Route>
                  <Route path="/board/:boardId" element={<BoardWorkspacePage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
            <ToastContainer />
            <TackiDesktopCat />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </AccessibilityProvider>
  );
}

export default App;

