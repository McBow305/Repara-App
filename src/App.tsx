/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { MotionConfig } from 'motion/react';
import { DirectionalSlide } from './components/MotionPrimitives';
import { RouteSkeleton, AdminTableSkeleton, AuthBootstrapSkeleton } from './components/Skeletons';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const LegalPage = lazy(() =>
  import('./pages/LegalPage').then((m) => ({ default: m.LegalPage }))
);
const MarketplaceLayout = lazy(() =>
  import('./pages/MarketplaceLayout').then((m) => ({ default: m.MarketplaceLayout }))
);
const BusinessDashboard = lazy(() =>
  import('./pages/BusinessDashboard').then((m) => ({ default: m.BusinessDashboard }))
);
const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const CookieConsent = lazy(() =>
  import('./components/CookieConsent').then((m) => ({ default: m.CookieConsent }))
);

function getRouteDepth(pathname: string): number {
  if (pathname === '/') return 0;
  if (pathname.startsWith('/legal') || pathname === '/terms' || pathname === '/privacy' || pathname === '/cookies' || pathname === '/refund') return 1;
  if (pathname.startsWith('/auth')) return 2;
  if (pathname.startsWith('/marketplace')) return 3;
  if (pathname.startsWith('/business-dashboard')) return 3;
  if (pathname.startsWith('/admin')) return 4;
  return 1;
}

const Gatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <AuthBootstrapSkeleton />;
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
};

const AdminGatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <AdminTableSkeleton />;
  if (!user || user.role !== 'admin') return <Navigate to="/auth" replace />;
  return <>{children}</>;
};

const BusinessGatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <RouteSkeleton />;
  if (!user || (user.role !== 'business' && user.role !== 'admin')) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
};

const RoleRedirect = () => {
  const { user } = useAuth();

  if (!user) return <LandingPage />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role === 'business') return <Navigate to="/business-dashboard" replace />;
  return <Navigate to="/marketplace" replace />;
};

const AnimatedRoutes = () => {
  const location = useLocation();
  const prevDepthRef = useRef<number>(getRouteDepth(location.pathname));
  const currentDepth = getRouteDepth(location.pathname);
  const direction = currentDepth >= prevDepthRef.current ? 1 : -1;
  prevDepthRef.current = currentDepth;

  return (
    <DirectionalSlide
      slideKey={location.pathname}
      direction={direction}
      distance={36}
      className="min-h-screen w-full"
    >
      <Routes location={location}>
        <Route
          path="/"
          element={
            <Suspense fallback={<RouteSkeleton />}>
              <RoleRedirect />
            </Suspense>
          }
        />
        <Route
          path="/auth"
          element={
            <Suspense fallback={<AuthBootstrapSkeleton />}>
              <AuthPage />
            </Suspense>
          }
        />
        <Route
          path="/legal"
          element={
            <Suspense fallback={<RouteSkeleton />}>
              <LegalPage />
            </Suspense>
          }
        />
        <Route path="/terms" element={<Navigate to="/legal?tab=terms" replace />} />
        <Route path="/privacy" element={<Navigate to="/legal?tab=privacy" replace />} />
        <Route path="/cookies" element={<Navigate to="/legal?tab=cookies" replace />} />
        <Route path="/refund" element={<Navigate to="/legal?tab=refund" replace />} />
        <Route
          path="/marketplace/*"
          element={
            <Gatekeeper>
              <Suspense fallback={<RouteSkeleton />}>
                <MarketplaceLayout />
              </Suspense>
            </Gatekeeper>
          }
        />
        <Route
          path="/business-dashboard"
          element={
            <BusinessGatekeeper>
              <Suspense fallback={<RouteSkeleton />}>
                <BusinessDashboard />
              </Suspense>
            </BusinessGatekeeper>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminGatekeeper>
              <Suspense fallback={<AdminTableSkeleton />}>
                <AdminDashboard />
              </Suspense>
            </AdminGatekeeper>
          }
        />
      </Routes>
    </DirectionalSlide>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AnimatedRoutes />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </BrowserRouter>
    </MotionConfig>
  );
}
