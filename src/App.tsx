/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { AuthPage } from './pages/AuthPage';
import { MarketplaceLayout } from './pages/MarketplaceLayout';
import { BusinessDashboard } from './pages/BusinessDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { LandingPage } from './pages/LandingPage';
import { SplashScreen } from './components/SplashScreen';
import { AnimatePresence, motion } from 'motion/react';

import { LegalPage } from './pages/LegalPage';
import { CookieConsent } from './components/CookieConsent';

const Gatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/auth" />;
  }
  return <>{children}</>;
};

const AdminGatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  if (!user || user.role !== 'admin') {
    return <Navigate to="/auth" />;
  }
  return <>{children}</>;
};

const BusinessGatekeeper = ({ children }: { children: React.ReactNode }) => {
  const { user } = useAuth();
  if (!user || (user.role !== 'business' && user.role !== 'admin')) {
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
    <Routes location={location} key={location.pathname}>
      <Route path="/" element={<RoleRedirect />} />
      <Route path="/auth" element={
        <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: "easeOut" }} className="h-full">
          <AuthPage />
        </motion.div>
      } />
      <Route path="/legal" element={<LegalPage />} />
      <Route path="/terms" element={<Navigate to="/legal?tab=terms" replace />} />
      <Route path="/privacy" element={<Navigate to="/legal?tab=privacy" replace />} />
      <Route path="/cookies" element={<Navigate to="/legal?tab=cookies" replace />} />
      <Route path="/refund" element={<Navigate to="/legal?tab=refund" replace />} />
      <Route 
        path="/marketplace/*" 
        element={
          <Gatekeeper>
            <motion.div initial={{ opacity: 0, scale: 0.99 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: "easeOut" }} className="h-full">
              <MarketplaceLayout />
            </motion.div>
          </Gatekeeper>
        } 
      />
      <Route 
        path="/business-dashboard" 
        element={
          <BusinessGatekeeper>
            <motion.div initial={{ opacity: 0, scale: 0.99 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: "easeOut" }} className="h-full">
              <BusinessDashboard />
            </motion.div>
          </BusinessGatekeeper>
        } 
      />
      <Route 
        path="/admin" 
        element={
          <AdminGatekeeper>
            <motion.div initial={{ opacity: 0, scale: 0.99 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease: "easeOut" }} className="h-full">
              <AdminDashboard />
            </motion.div>
          </AdminGatekeeper>
        } 
      />
    </Routes>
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
        <>
          <AnimatedRoutes />
          <CookieConsent />
        </>
      )}
    </BrowserRouter>
  );
}
