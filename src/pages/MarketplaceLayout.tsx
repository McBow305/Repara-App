import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { Bell, LogOut, Settings, X } from 'lucide-react';
import { SmartDiagnoseSearch } from '../components/SmartDiagnoseSearch';
import { backend } from '../services/backend';
import { AppNotification } from '../services/types';
import { GoldenTick } from '../components/GoldenTick';
import { motion, AnimatePresence } from 'motion/react';
import { HoneypotField, useSpamGuard } from '../utils/spamProtection';
import { usePageSeo } from '../utils/seo';
import { usePageVisible } from '../utils/usePerformance';
import { OptimizedImage } from '../components/OptimizedImage';
import { MarketplaceGridSkeleton } from '../components/Skeletons';
import {
  DirectionalSlide,
  ExpandableButton,
  MorphIcon,
  SlidingTabs,
  SPRING_TACTILE,
} from '../components/MotionPrimitives';

const BuyerHome = lazy(() => import('./BuyerHome').then((m) => ({ default: m.BuyerHome })));
const SellerDashboard = lazy(() =>
  import('./SellerDashboard').then((m) => ({ default: m.SellerDashboard }))
);
const ProfileModal = lazy(() =>
  import('../components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);

export const MarketplaceLayout = () => {
  const { user, mode, setMode, logout } = useAuth();
  const { t, locale, setLocale } = useLanguage();
  const navigate = useNavigate();

  usePageSeo({
    title:
      mode === 'seller'
        ? locale === 'fr'
          ? 'Espace Prestataire — Repara Cameroun'
          : 'Seller Workspace & Gigs — Repara Cameroon'
        : locale === 'fr'
        ? 'Place de Marché Artisans — Repara Cameroun'
        : 'Browse Verified Service Pros — Repara Cameroon',
    description:
      mode === 'seller'
        ? 'Manage your service gigs, active bookings, delivery status, and direct client inquiries on the Repara workspace.'
        : 'Compare verified plumbers, electricians, AC techs, carpenters, and repair pros across Cameroon and request fast direct quotes.',
    canonicalPath: '/marketplace',
    locale,
  });

  const hireSpamGuard = useSpamGuard();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [acceptingHireRequest, setAcceptingHireRequest] = useState<AppNotification | null>(null);
  const [hireDetails, setHireDetails] = useState({ name: '', phone: '', address: '', startDate: '' });
  const [hireError, setHireError] = useState('');

  const isVisible = usePageVisible();

  const fetchNotifs = useCallback(async () => {
    if (!user) return;
    const data = await backend.getUserNotifications(user.id);
    setNotifications(data);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetchNotifs();
    if (!isVisible) return;
    const interval = setInterval(fetchNotifs, 15000);
    return () => clearInterval(interval);
  }, [user, isVisible, fetchNotifs]);

  if (!user) return null;

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const handleNotificationClick = async (notifId: string) => {
    const prevNotifs = notifications;
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, isRead: true } : n));
    try {
      await backend.markNotificationRead(notifId);
    } catch {
      setNotifications(prevNotifs);
    }
  };

  const handleRejectHire = async (e: React.MouseEvent, n: AppNotification) => {
    e.stopPropagation();
    const prevNotifs = notifications;
    setNotifications(prev => prev.filter(notif => notif.id !== n.id));
    try {
      await backend.deleteNotification(n.id);
    } catch {
      setNotifications(prevNotifs);
    }
  };

  const handleAcceptHire = async (e: React.MouseEvent, n: AppNotification) => {
    e.stopPropagation();
    setAcceptingHireRequest(n);
    setHireError('');
    hireSpamGuard.resetTimer();
    setDropdownOpen(false);
  };

  const submitHireAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptingHireRequest || !acceptingHireRequest.metadata) return;
    const spamCheck = hireSpamGuard.validateBeforeSubmit([hireDetails.name, hireDetails.address], locale);
    if (!spamCheck.ok) {
      setHireError(spamCheck.reason);
      return;
    }

    const targetOrderId = acceptingHireRequest.metadata.orderId;
    try {
      if (targetOrderId) {
        await backend.updateOrderStatus(targetOrderId, { status: 'ongoing' });
      }

      await backend.triggerNotification(
        acceptingHireRequest.metadata.buyerId,
        'system',
        `Offer Accepted! ${hireDetails.name} will start on ${hireDetails.startDate}. Contact: ${hireDetails.phone}, Address: ${hireDetails.address}`,
        `Offre acceptée! ${hireDetails.name} commencera le ${hireDetails.startDate}. Contact: ${hireDetails.phone}, Adresse: ${hireDetails.address}`,
        targetOrderId ? { orderId: targetOrderId } : undefined,
        spamCheck.spamMeta
      );

      await backend.deleteNotification(acceptingHireRequest.id);
      setNotifications(prev => prev.filter(n => n.id !== acceptingHireRequest.id));

      setAcceptingHireRequest(null);
      setHireDetails({ name: '', phone: '', address: '', startDate: '' });
      setHireError('');
    } catch (err: any) {
      setHireError(
        err?.message ||
          (locale === 'en'
            ? 'Could not accept this order right now. Please try again.'
            : 'Impossible d’accepter cette commande pour le moment.')
      );
    }
  };

  const toggleDropdown = () => {
    setDropdownOpen(!dropdownOpen);
  };

  return (
    <div className="min-h-screen bg-cream text-coffee flex flex-col font-sans">
      {/* Navbar */}
      <motion.nav 
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="bg-white border-b border-coffee/10 sticky top-0 z-40 shadow-sm w-full max-w-[100vw]"
      >
        <div className="max-w-[1600px] mx-auto px-2.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-1 sm:gap-4">
          
          {/* Brand & Left */}
          <div className="flex items-center gap-1.5 sm:gap-8 shrink-0">
             <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="flex items-center gap-1.5 sm:gap-3 cursor-pointer shrink-0" onClick={() => navigate('/marketplace')}>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-coffee flex items-center justify-center shadow-md overflow-hidden relative shrink-0">
                 <OptimizedImage
                   src="/app-icon.webp"
                   webpSrc="/app-icon.webp"
                   avifSrc="/app-icon.avif"
                   priority
                   fallbackName="Repara"
                   alt="Repara Logo"
                   className="w-full h-full object-cover"
                   width={32}
                   height={32}
                 />
              </div>
              <span className="font-display font-bold text-lg sm:text-xl tracking-tight text-coffee hidden md:block">
                Repara<span className="font-light">App</span>
              </span>
            </motion.div>

            {/* Mode Switcher */}
            <SlidingTabs<'buyer' | 'seller'>
              layoutId="navModePill"
              value={mode}
              onChange={(m) => setMode(m)}
              items={[
                { value: 'buyer', label: locale === 'en' ? 'Buy' : 'Acheter' },
                { value: 'seller', label: locale === 'en' ? 'Sell' : 'Vendre' },
              ]}
              containerClassName="bg-cream-alt p-0.5 sm:p-1 rounded-full border border-coffee/10 shrink-0"
              tabClassName="px-2.5 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-semibold"
              activeTabClassName="text-cream"
              inactiveTabClassName="text-coffee/60 hover:text-coffee"
              indicatorClassName="bg-coffee rounded-full shadow-md"
            />
          </div>

          <div className="flex-1 max-w-xl mx-4 lg:mx-8 hidden lg:block">
            {mode === 'buyer' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <SmartDiagnoseSearch />
              </motion.div>
            )}
          </div>

          {/* Right Section */}
          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            
            {/* Language */}
            <div className="border-r border-coffee/10 pr-1.5 sm:pr-3">
              <SlidingTabs<'en' | 'fr'>
                layoutId="marketLocalePill"
                value={locale}
                onChange={setLocale}
                items={[
                  { value: 'en', label: 'EN', ariaLabel: 'English' },
                  { value: 'fr', label: 'FR', ariaLabel: 'Français' },
                ]}
                containerClassName="bg-cream-alt p-0.5 rounded-full border border-coffee/10"
                tabClassName="px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-bold"
                activeTabClassName="text-cream"
                inactiveTabClassName="text-coffee/50 hover:text-coffee"
                indicatorClassName="bg-coffee rounded-full shadow-xs"
              />
            </div>

            {/* Notifications with Morphing Icon */}
            <div className="relative group shrink-0">
              <motion.button 
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.92 }}
                transition={SPRING_TACTILE}
                onClick={toggleDropdown}
                className={`relative transition-colors flex items-center justify-center p-1 sm:p-2 rounded-full cursor-pointer ${dropdownOpen || unreadCount > 0 ? 'text-coffee' : 'text-coffee/45 hover:text-coffee/85'}`}
                aria-label="Notifications"
              >
                <MorphIcon
                  active={dropdownOpen}
                  defaultIcon={<Bell size={17} className="sm:w-5 sm:h-5" />}
                  activeIcon={<X size={17} className="sm:w-5 sm:h-5" />}
                />
                {unreadCount > 0 && !dropdownOpen && (
                  <motion.span 
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    transition={SPRING_TACTILE}
                    className="absolute top-0 right-0 bg-gold text-coffee text-[8px] sm:text-[10px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold tabular-nums"
                  >
                    {unreadCount}
                  </motion.span>
                )}
              </motion.button>
              
              <AnimatePresence>
                {dropdownOpen && (
                  <motion.div 
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 300, damping: 25 }}
                    className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-xl border border-coffee/10 transform origin-top-right z-50 overflow-hidden"
                  >
                    <div className="p-3 border-b border-coffee/5 font-bold text-coffee text-sm flex justify-between items-center bg-cream-alt">
                      {locale === 'en' ? 'Notifications' : 'Notifications'}
                      <button onClick={() => setDropdownOpen(false)} className="text-coffee/40 hover:text-coffee text-xs">Close</button>
                    </div>
                    <div className="max-h-64 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-coffee/50">
                          {locale === 'en' ? 'No notifications yet.' : 'Aucune notification.'}
                        </div>
                      ) : (
                        notifications.map(n => (
                          <div 
                            key={n.id} 
                            onClick={() => handleNotificationClick(n.id)}
                            className={`p-3 border-b border-coffee/5 cursor-pointer transition-colors ${n.isRead ? 'opacity-60 bg-white hover:bg-cream-alt' : 'bg-cream-alt hover:bg-cream'}`}
                          >
                            <p className="text-xs text-coffee font-medium">{locale === 'en' ? n.text_en : n.text_fr}</p>
                            <p className="text-[10px] text-coffee/40 mt-1">{new Date(n.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                            {n.type === 'hire_request' && (
                              <div className="flex gap-2 mt-2">
                                <motion.button 
                                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  onClick={(e) => handleAcceptHire(e, n)}
                                  className="flex-1 bg-green-500/10 hover:bg-green-500/20 text-green-600 text-[10px] font-bold py-1.5 rounded transition-colors"
                                >
                                  {locale === 'en' ? 'Accept' : 'Accepter'}
                                </motion.button>
                                <motion.button 
                                  whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                                  onClick={(e) => handleRejectHire(e, n)}
                                  className="flex-1 bg-red-500/10 hover:bg-red-500/20 text-red-600 text-[10px] font-bold py-1.5 rounded transition-colors"
                                >
                                  {locale === 'en' ? 'Reject' : 'Refuser'}
                                </motion.button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Avatar & Profile Settings Button */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 border-l border-coffee/10 pl-1.5 sm:pl-3 shrink-0">
              <motion.button 
                whileHover={{ scale: 1.03 }} 
                whileTap={{ scale: 0.97 }}
                onClick={() => setProfileOpen(true)} 
                className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1 bg-cream-alt hover:bg-cream border border-coffee/15 hover:border-coffee/30 rounded-xl group cursor-pointer shrink-0 transition-all shadow-xs"
                title={locale === 'en' ? 'Account & Profile Settings' : 'Paramètres du compte & profil'}
                aria-label="Profile settings"
              >
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full border border-coffee/30 p-0.5 relative shrink-0 bg-white">
                  <OptimizedImage
                    src={user.profilePic}
                    fallbackName={user.username || 'User'}
                    priority
                    alt="Avatar"
                    className="w-full h-full rounded-full object-cover"
                    width={32}
                    height={32}
                  />
                  {Boolean(user.isVerified || user.verificationLabel === 'verified') && (
                    <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                      <GoldenTick size={11} />
                    </span>
                  )}
                </div>
                <div className="flex flex-col items-start text-left">
                  <span className="text-[11px] sm:text-xs font-bold leading-tight flex items-center gap-1 text-coffee">
                    <span className="max-w-[65px] sm:max-w-[105px] truncate">{user.username}</span>
                    {Boolean(user.isVerified || user.verificationLabel === 'verified') && <GoldenTick size={11} />}
                  </span>
                  <span className="text-[9px] sm:text-[10px] text-coffee/60 leading-none capitalize flex items-center gap-0.5 font-medium">
                    <Settings size={9} className="text-coffee/50 group-hover:text-coffee transition-colors" />
                    <span>{locale === 'en' ? 'Settings' : 'Profil'}</span>
                  </span>
                </div>
              </motion.button>
              
              <ExpandableButton
                icon={<LogOut size={14} className="sm:w-4 sm:h-4" />}
                label={locale === 'en' ? 'Log Out' : 'Déconnexion'}
                onClick={logout}
                className="p-2 bg-red-50 text-red-500 border border-red-100 hover:bg-red-500 hover:text-white rounded-xl transition-colors shadow-sm shrink-0 text-[11px] sm:text-xs font-bold"
              />
            </div>

          </div>
        </div>
      </motion.nav>

      {/* Main Content Area — Interruptible Directional Slide */}
      <main className="flex-1 overflow-x-hidden relative w-full max-w-[100vw]">
        <DirectionalSlide
          slideKey={mode}
          direction={mode === 'seller' ? 1 : -1}
          distance={42}
          className="h-full"
        >
          <Suspense fallback={<div className="max-w-7xl mx-auto p-6"><MarketplaceGridSkeleton /></div>}>
            {mode === 'buyer' ? <BuyerHome /> : <SellerDashboard />}
          </Suspense>
        </DirectionalSlide>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {profileOpen && (
          <Suspense fallback={null}>
            <ProfileModal onClose={() => setProfileOpen(false)} />
          </Suspense>
        )}
      </AnimatePresence>

      {/* Hire Accept Modal */}
      <AnimatePresence>
        {acceptingHireRequest && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex justify-center items-center p-4"
          >
            <motion.form 
              onSubmit={submitHireAccept}
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10"
            >
              <HoneypotField value={hireSpamGuard.honeypot} onChange={hireSpamGuard.setHoneypot} />
              <h2 className="text-xl font-bold font-display text-coffee mb-1">
                {locale === 'en' ? 'Accept Offer' : 'Accepter l\'offre'}
              </h2>
              <p className="text-coffee/60 text-xs mb-5">
                {locale === 'en' ? 'Please provide the following details to the buyer.' : 'Veuillez fournir ces informations à l\'acheteur.'}
              </p>

              {hireError && (
                <div className="mb-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
                  {hireError}
                </div>
              )}
              
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Full Name' : 'Nom Complet'}</label>
                  <input 
                    type="text" 
                    required
                    value={hireDetails.name}
                    onChange={e => setHireDetails({...hireDetails, name: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Mobile Number' : 'Numéro de Mobile'}</label>
                  <input 
                    type="text" 
                    required
                    value={hireDetails.phone}
                    onChange={e => setHireDetails({...hireDetails, phone: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Address' : 'Adresse'}</label>
                  <input 
                    type="text" 
                    required
                    value={hireDetails.address}
                    onChange={e => setHireDetails({...hireDetails, address: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Start Date' : 'Date de début'}</label>
                  <input 
                    type="date" 
                    required
                    value={hireDetails.startDate}
                    onChange={e => setHireDetails({...hireDetails, startDate: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
              </div>

              <div className="flex gap-4 mt-8">
                <button 
                  type="button"
                  onClick={() => setAcceptingHireRequest(null)}
                  className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
                >
                  {locale === 'en' ? 'Cancel' : 'Annuler'}
                </button>
                <button 
                  type="submit"
                  disabled={!hireDetails.name || !hireDetails.phone || !hireDetails.address || !hireDetails.startDate}
                  className="flex-1 py-2 bg-coffee hover:bg-coffee-dark text-cream font-bold rounded-xl transition-colors text-sm disabled:opacity-50"
                >
                  {locale === 'en' ? 'Submit' : 'Soumettre'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Marketplace Legal Footer */}
      <footer className="bg-white border-t border-coffee/10 py-6 px-6 mt-auto">
        <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-coffee/60">
          <div className="flex items-center gap-2">
            <span className="font-bold text-coffee">Repara App</span>
            <span>•</span>
            <span>{locale === 'en' ? 'P2P Blue-Collar & Service Marketplace' : 'Place de marché de services de gré à gré'}</span>
            <span>•</span>
            <span className="text-[11px] bg-coffee/5 px-2 py-0.5 rounded text-coffee/70 font-mono">Douala & Yaoundé, CM</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 font-medium">
            <button onClick={() => navigate('/legal?tab=terms')} className="hover:text-coffee transition-colors">
              {locale === 'en' ? 'Terms & Conditions' : 'Conditions Générales'}
            </button>
            <span>•</span>
            <button onClick={() => navigate('/legal?tab=privacy')} className="hover:text-coffee transition-colors">
              {locale === 'en' ? 'Privacy Policy' : 'Confidentialité'}
            </button>
            <span>•</span>
            <button onClick={() => navigate('/legal?tab=cookies')} className="hover:text-coffee transition-colors">
              {locale === 'en' ? 'Cookie Policy' : 'Gestion des Témoins'}
            </button>
            <span>•</span>
            <button onClick={() => navigate('/legal?tab=refund')} className="hover:text-coffee transition-colors">
              {locale === 'en' ? 'Refund Policy' : 'Remboursements'}
            </button>
            <span>•</span>
            <button onClick={() => navigate('/legal?tab=company')} className="hover:text-coffee transition-colors">
              {locale === 'en' ? 'Legal Details' : 'Mentions Légales'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
