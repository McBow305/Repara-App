/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { SplashScreen } from './components/SplashScreen';
import { AnimatePresence, motion } from 'motion/react';

// Route-level code splitting: each dashboard/page ships in its own chunk so a
// first-time visitor (often on 2G/3G) only downloads the screen they land on.
const AuthPage = lazy(() => import('./pages/AuthPage').then(m => ({ default: m.AuthPage })));
const MarketplaceLayout = lazy(() => import('./pages/MarketplaceLayout').then(m => ({ default: m.MarketplaceLayout })));
const BusinessDashboard = lazy(() => import('./pages/BusinessDashboard').then(m => ({ default: m.BusinessDashboard })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.LandingPage })));

const RouteFallback = () => (
  <div className="h-screen w-screen flex items-center justify-center bg-cream">
    <div className="w-10 h-10 border-[3px] border-coffee/15 border-t-coffee rounded-full animate-spin" role="status" aria-label="Loading" />
  </div>
);

const Gatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/auth" />;
  }
  return <>{children}</>;
};

const RoleRedirect = () => {
  const { user } = useAuth();

  if (!user) return <LandingPage />;

  if (user.role === 'admin') return <Navigate to="/admin" />;
  if (user.role === 'business') return <Navigate to="/business-dashboard" />;

  return <Navigate to="/marketplace" />;
};

const AnimatedRoutes = () => {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      {/* @ts-ignore */}
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/auth" element={
          <motion.div initial={{ opacity: 0, y: 15, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.5, ease: "easeOut" } }} exit={{ opacity: 0, y: -15, filter: "blur(4px)", transition: { duration: 0.3, ease: "easeIn" } }} className="h-full">
            <AuthPage />
          </motion.div>
        } />
        <Route
          path="/marketplace/*"
          element={
            <Gatekeeper>
              <motion.div initial={{ opacity: 0, scale: 0.98, filter: "blur(4px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)", transition: { duration: 0.5, ease: "easeOut" } }} exit={{ opacity: 0, scale: 0.98, filter: "blur(4px)", transition: { duration: 0.3, ease: "easeIn" } }} className="h-full">
                <MarketplaceLayout />
              </motion.div>
            </Gatekeeper>
          }
        />
        <Route
          path="/business-dashboard"
          element={
            <Gatekeeper>
              <motion.div initial={{ opacity: 0, scale: 0.98, filter: "blur(4px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)", transition: { duration: 0.5, ease: "easeOut" } }} exit={{ opacity: 0, scale: 0.98, filter: "blur(4px)", transition: { duration: 0.3, ease: "easeIn" } }} className="h-full">
                <BusinessDashboard />
              </motion.div>
            </Gatekeeper>
          }
        />
        <Route
          path="/admin"
          element={
            <Gatekeeper>
              <motion.div initial={{ opacity: 0, scale: 0.98, filter: "blur(4px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)", transition: { duration: 0.5, ease: "easeOut" } }} exit={{ opacity: 0, scale: 0.98, filter: "blur(4px)", transition: { duration: 0.3, ease: "easeIn" } }} className="h-full">
                <AdminDashboard />
              </motion.div>
            </Gatekeeper>
          }
        />
      </Routes>
    </AnimatePresence>
  );
};

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <BrowserRouter>
      <AnimatePresence>
        {showSplash ? (
          <SplashScreen key="splash" onComplete={() => setShowSplash(false)} />
        ) : null}
      </AnimatePresence>

      {!showSplash && (
        <Suspense fallback={<RouteFallback />}>
          <AnimatedRoutes />
        </Suspense>
      )}
    </BrowserRouter>
  );
}
