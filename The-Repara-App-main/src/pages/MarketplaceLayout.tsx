import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { Search, Bell, LogOut, Verified , Settings, User as UserIcon } from 'lucide-react';
import { BuyerHome } from './BuyerHome';
import { SellerDashboard } from './SellerDashboard';
import { ProfileModal } from '../components/ProfileModal';
import { PredictiveSearch } from '../components/PredictiveSearch';
import { backend } from '../services/backend';
import { AppNotification } from '../services/types';
import { motion, AnimatePresence } from 'motion/react';
import appLogo from '../assets/images/app_icon_logo_1780138992119.png';

export const MarketplaceLayout = () => {
  const { user, mode, setMode, logout } = useAuth();
  const { t, locale, setLocale } = useLanguage();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [acceptingHireRequest, setAcceptingHireRequest] = useState<AppNotification | null>(null);
  const [hireDetails, setHireDetails] = useState({ name: '', phone: '', address: '', startDate: '' });
  const [navSearchQuery, setNavSearchQuery] = useState('');

  useEffect(() => {
    if (!user) return;
    const fetchNotifs = async () => {
      const data = await backend.getUserNotifications(user.id);
      setNotifications(data);
    };
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 3000);
    return () => clearInterval(interval);
  }, [user]);

  if (!user) return null;

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const handleNotificationClick = async (notifId: string) => {
    await backend.markNotificationRead(notifId);
    setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, isRead: true } : n));
  };

  const handleRejectHire = async (e: React.MouseEvent, n: AppNotification) => {
    e.stopPropagation();
    await backend.deleteNotification(n.id);
    setNotifications(prev => prev.filter(notif => notif.id !== n.id));
  };

  const handleAcceptHire = async (e: React.MouseEvent, n: AppNotification) => {
    e.stopPropagation();
    setAcceptingHireRequest(n);
    setDropdownOpen(false);
  };

  const submitHireAccept = async () => {
    if (!acceptingHireRequest || !acceptingHireRequest.metadata) return;
    
    // Notify buyer
    await backend.triggerNotification(
      acceptingHireRequest.metadata.buyerId,
      'system',
      `Offer Accepted! ${hireDetails.name} will start on ${hireDetails.startDate}. Contact: ${hireDetails.phone}, Address: ${hireDetails.address}`,
      `Offre acceptée! ${hireDetails.name} commencera le ${hireDetails.startDate}. Contact: ${hireDetails.phone}, Adresse: ${hireDetails.address}`
    );

    // Delete original notification
    await backend.deleteNotification(acceptingHireRequest.id);
    setNotifications(prev => prev.filter(n => n.id !== acceptingHireRequest.id));
    
    setAcceptingHireRequest(null);
    setHireDetails({ name: '', phone: '', address: '', startDate: '' });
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
        className="bg-white border-b border-coffee/10 sticky top-0 z-40 shadow-sm"
      >
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between overflow-hidden">
          
          {/* Brand & Left */}
          <div className="flex items-center gap-1.5 sm:gap-8 min-w-0 shrink">
             <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="flex items-center gap-2 sm:gap-3 cursor-pointer shrink-0" onClick={() => navigate('/marketplace')}>
              <div className="w-8 h-8 rounded-lg bg-coffee flex items-center justify-center shadow-md overflow-hidden relative shrink-0">
                 <img
                   src={appLogo}
                   alt="Repara"
                   className="w-full h-full object-cover"
                 />
              </div>
              <span className="font-display font-bold text-xl tracking-tight text-coffee hidden sm:block">
                Repara<span className="font-light">App</span>
              </span>
            </motion.div>

            {/* Mode Switcher */}
            <div className="flex bg-cream-alt p-1 rounded-full border border-coffee/10 relative shrink-0">
              {['buyer', 'seller'].map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m as any)}
                  className={`relative px-2.5 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold z-10 transition-colors whitespace-nowrap ${
                    mode === m ? 'text-cream' : 'text-coffee/60 hover:text-coffee'
                  }`}
                >
                  {m === 'buyer' ? (locale === 'en' ? 'Buy' : 'Acheter') : (locale === 'en' ? 'Sell' : 'Vendre')}
                  {mode === m && (
                    <motion.div
                      layoutId="navModePill"
                      className="absolute inset-0 bg-coffee rounded-full -z-10 shadow-md"
                      transition={{ type: "spring", stiffness: 300, damping: 20 }}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 max-w-xl mx-8 hidden lg:block">
            {mode === 'buyer' && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <PredictiveSearch onSearch={(q) => { setNavSearchQuery(q); if (q) setMode('buyer'); }} />
              </motion.div>
            )}
          </div>

            {/* Right Section */}
            <div className="flex items-center gap-1 sm:gap-6 shrink-0">
            
            {/* Language */}
            <div className="flex items-center gap-1 border-r border-coffee/10 pr-1.5 sm:pr-4">
              <button 
                onClick={() => setLocale('en')}
                className={`text-[10px] sm:text-xs font-bold transition-colors ${locale === 'en' ? 'text-coffee' : 'text-coffee/40 hover:text-coffee/80'}`}
              >
                EN
              </button>
              <span className="text-coffee/20 text-[10px] sm:text-xs">|</span>
              <button 
                onClick={() => setLocale('fr')}
                className={`text-[10px] sm:text-xs font-medium transition-colors ${locale === 'fr' ? 'text-coffee' : 'text-coffee/40 hover:text-coffee/80'}`}
              >
                FR
              </button>
            </div>

            {/* Notifications */}
            <div className="relative group">
              <motion.button 
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.95 }}
                onClick={toggleDropdown}
                className={`relative transition-colors flex items-center justify-center p-1.5 sm:p-2 ${unreadCount > 0 ? 'text-coffee' : 'text-coffee/40 hover:text-coffee/80'}`}
              >
                <Bell size={18} className="sm:w-5 sm:h-5" />
                {unreadCount > 0 && (
                  <motion.span 
                    initial={{ scale: 0 }} animate={{ scale: 1 }}
                    className="absolute top-0 right-0 bg-gold text-coffee text-[8px] sm:text-[10px] w-3 h-3 rounded-full flex items-center justify-center font-bold"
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
                    className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-coffee/10 transform origin-top-right z-50 overflow-hidden"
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

            {/* Avatar & Profile */}
            <div className="flex items-center gap-1.5 sm:gap-4 border-l border-coffee/10 pl-1.5 sm:pl-6">
              <motion.button whileHover={{ scale: 1.05 }} onClick={() => setProfileOpen(true)} className="flex items-center gap-2 group shrink-0">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 border-coffee p-0.5 relative shrink-0">
                  <img src={user.profilePic} alt="Avatar" className="w-full h-full rounded-full object-cover" />
                  {user.isVerified && (
                    <Verified className="absolute -bottom-1 -right-1 text-gold fill-coffee" size={14} />
                  )}
                </div>
                <span className="hidden lg:flex flex-col items-start gap-0.5 group-hover:text-coffee/80 transition-colors">
                  <span className="text-sm font-medium leading-none">{user.username}</span>
                  <span className="text-[10px] text-coffee/60 leading-none capitalize">{user.role}</span>
                </span>
              </motion.button>
              
              <motion.button
                whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={logout}
                title={locale === 'en' ? 'Log Out' : 'Déconnexion'}
                className="flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 bg-red-50 text-red-500 border border-red-100 hover:bg-red-500 hover:text-white rounded-xl transition-colors shadow-sm shrink-0"
              >
                <LogOut size={15} className="shrink-0" />
                <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">{locale === 'en' ? 'Log Out' : 'Déconnexion'}</span>
              </motion.button>
            </div>

          </div>
        </div>
      </motion.nav>

      {/* Main Content Area */}
      <main className="flex-1 overflow-x-hidden relative">
        <AnimatePresence mode="wait">
          <motion.div
             key={mode}
             initial={{ opacity: 0, x: mode === 'buyer' ? -20 : 20 }}
             animate={{ opacity: 1, x: 0 }}
             exit={{ opacity: 0, x: mode === 'buyer' ? 20 : -20 }}
             transition={{ duration: 0.3 }}
             className="h-full"
          >
            {mode === 'buyer' ? <BuyerHome initialQuery={navSearchQuery} /> : <SellerDashboard />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}
      </AnimatePresence>

      {/* Hire Accept Modal */}
      <AnimatePresence>
        {acceptingHireRequest && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex justify-center items-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10"
            >
              <h2 className="text-xl font-bold font-display text-coffee mb-1">
                {locale === 'en' ? 'Accept Offer' : 'Accepter l\'offre'}
              </h2>
              <p className="text-coffee/60 text-xs mb-5">
                {locale === 'en' ? 'Please provide the following details to the buyer.' : 'Veuillez fournir ces informations à l\'acheteur.'}
              </p>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Full Name' : 'Nom Complet'}</label>
                  <input 
                    type="text" 
                    value={hireDetails.name}
                    onChange={e => setHireDetails({...hireDetails, name: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Mobile Number' : 'Numéro de Mobile'}</label>
                  <input 
                    type="text" 
                    value={hireDetails.phone}
                    onChange={e => setHireDetails({...hireDetails, phone: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Address' : 'Adresse'}</label>
                  <input 
                    type="text" 
                    value={hireDetails.address}
                    onChange={e => setHireDetails({...hireDetails, address: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Start Date' : 'Date de début'}</label>
                  <input 
                    type="date" 
                    value={hireDetails.startDate}
                    onChange={e => setHireDetails({...hireDetails, startDate: e.target.value})}
                    className="w-full bg-cream-alt border border-coffee/10 rounded-xl px-3 py-2 text-coffee text-sm focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
              </div>

              <div className="flex gap-4 mt-8">
                <button 
                  onClick={() => setAcceptingHireRequest(null)}
                  className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
                >
                  {locale === 'en' ? 'Cancel' : 'Annuler'}
                </button>
                <button 
                  onClick={submitHireAccept}
                  disabled={!hireDetails.name || !hireDetails.phone || !hireDetails.address || !hireDetails.startDate}
                  className="flex-1 py-2 bg-coffee hover:bg-coffee-dark text-cream font-bold rounded-xl transition-colors text-sm disabled:opacity-50"
                >
                  {locale === 'en' ? 'Submit' : 'Soumettre'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
