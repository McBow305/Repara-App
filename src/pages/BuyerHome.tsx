import React, { useEffect, useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { ServiceGig, User, Order } from '../services/types';
import { Search, MapPin, Star, Verified, CheckCircle, Clock, X, Settings } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SmartDiagnoseSearch } from '../components/SmartDiagnoseSearch';
import { RatingModal } from '../components/RatingModal';
import { ActivityLogModal } from '../components/ActivityLogModal';
import { ServiceReviewsDisplay } from '../components/ServiceReviewsDisplay';
import { GoldenTick, GoldenTickBadge } from '../components/GoldenTick';
import { ProfileModal } from '../components/ProfileModal';
import { getLocalizedGig } from '../services/gigTranslator';
import { CAMEROON_REGIONS } from '../services/cameroonRegions';
import { useNavigate } from 'react-router-dom';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';

export const BuyerHome = () => {
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const navigate = useNavigate();
  const [gigs, setGigs] = useState<ServiceGig[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null);
  
  const [activityOrder, setActivityOrder] = useState<Order | null>(null);
  
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);

  // Modals for confirmation to avoid blocked window.confirm
  const [hireConfirmGig, setHireConfirmGig] = useState<ServiceGig | null>(null);
  const [completeOrderConfirm, setCompleteOrderConfirm] = useState<string | null>(null);
  const [authConfirmOpen, setAuthConfirmOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  
  const [animatingGig, setAnimatingGig] = useState<ServiceGig | null>(null);
  const [animationTarget, setAnimationTarget] = useState({ x: 0, y: 0, w: 0, h: 0 });

  const [hireError, setHireError] = useState('');
  const hireSpam = useSpamGuard({ minDwellMs: 300, cooldownMs: 1200 });

  const usersById = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  const getSellerInfo = (sellerId: string, joinedSeller?: ServiceGig['seller']) => {
    if (user && user.id === sellerId) return user;
    return joinedSeller || usersById.get(sellerId);
  };

  useEffect(() => {
    const fetchMarketplace = async () => {
      const g = await backend.getGigs();
      const u = await backend.getUsers();
      if(user) {
        const o = await backend.getOrdersByUser(user.id);
        setOrders(o.filter(x => x.buyerId === user.id).reverse());
      }
      setGigs(g);
      setUsers(u);
      setLoading(false);
    };
    fetchMarketplace();

    const interval = setInterval(async () => {
      try {
        const freshUsers = await backend.getUsers();
        setUsers(prev => {
          if (JSON.stringify(prev) !== JSON.stringify(freshUsers)) return freshUsers;
          return prev;
        });
      } catch {
        // ignore
      }

      if(user) {
        const o = await backend.getOrdersByUser(user.id);
        const filtered = o.filter(x => x.buyerId === user.id).reverse();
        setOrders(prev => {
          if (prev.length !== filtered.length) return filtered;
          for (let i = 0; i < prev.length; i++) {
            if (prev[i].status !== filtered[i].status) return filtered;
          }
          return prev;
        });
      }
    }, 20000);

    const onProfileChanged = async () => {
      try {
        const u = await backend.getUsers();
        setUsers(u);
      } catch {
        // ignore
      }
    };

    const onGigsChanged = async () => {
      try {
        const g = await backend.getGigs();
        setGigs(g);
      } catch {
        // ignore
      }
    };

    window.addEventListener('repara_verification_changed', onProfileChanged);
    window.addEventListener('repara_profile_updated', onProfileChanged);
    window.addEventListener('repara_gigs_updated', onGigsChanged);

    return () => {
      clearInterval(interval);
      window.removeEventListener('repara_verification_changed', onProfileChanged);
      window.removeEventListener('repara_profile_updated', onProfileChanged);
      window.removeEventListener('repara_gigs_updated', onGigsChanged);
    };
  }, [user]);

  const handleWorkCompleted = (orderId: string) => {
    setCompleteOrderConfirm(orderId);
  };

  const executeWorkCompleted = async () => {
    if(!completeOrderConfirm) return;
    await backend.updateOrderStatus(completeOrderConfirm, { status: 'completed', isBuyerConfirmed: true });
    setOrders(orders.map(o => o.id === completeOrderConfirm ? { ...o, status: 'completed', isBuyerConfirmed: true } : o));
    
    setRatingOrderId(completeOrderConfirm);
    setRatingModalOpen(true);
    setCompleteOrderConfirm(null);
  };

  const handleHireService = (gig: ServiceGig) => {
    if (!user) {
      setAuthConfirmOpen(true);
      return;
    }
    setHireError('');
    hireSpam.resetTimer();
    setHireConfirmGig(gig);
  };
  
  const executeHireService = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const gig = hireConfirmGig;
    if(!gig || !user) return;

    const spamCheck = hireSpam.validateBeforeSubmit([gig.title_en], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setHireError(spamCheck.reason);
      return;
    }
    
    setHireConfirmGig(null);
    
    const ordersEl = document.getElementById('my-orders-table');
    if (ordersEl) {
        const rect = ordersEl.getBoundingClientRect();
        setAnimationTarget({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
    } else {
        setAnimationTarget({ x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0 });
    }
    
    setAnimatingGig(gig);
    setSelectedSellerId(null);
    
    setTimeout(async () => {
      try {
        const expectedDelivery = new Date();
        expectedDelivery.setDate(expectedDelivery.getDate() + 2);
        
        const newOrder = await backend.createOrder(
          user.id,
          gig.sellerId,
          gig.id,
          expectedDelivery.toISOString(),
          'pending',
          'basic',
          gig.price,
          spamCheck.spamMeta
        );
        
        const buyerName = user.username || user.companyName;
        
        await backend.triggerNotification(
          gig.sellerId,
          'hire_request',
          `New Hire Request: ${buyerName} wants to hire your service "${gig.title_en}".`,
          `Nouvelle demande: ${buyerName} souhaite vous engager pour "${gig.title_fr}".`,
          { 
            orderId: newOrder.id, 
            gigId: gig.id, 
            buyerId: user.id,
            buyerName: buyerName 
          },
          spamCheck.spamMeta
        );
        
        setOrders(prev => [newOrder, ...prev]);
      } finally {
        setAnimatingGig(null);
      }
    }, 1200);
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories(prev => 
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const handleSearch = (query: string, aiCategory?: string) => {
    setSearchQuery(query.toLowerCase());
    if (aiCategory) setSearchCategory(aiCategory.toLowerCase());
  };

  const filteredAndSortedGigs = useMemo(() => {
    return gigs.filter(gig => {
      const seller = getSellerInfo(gig.sellerId, gig.seller);
      if (verifiedOnly && !seller?.isVerified) return false;

      if (selectedCategories.length > 0) {
        const enCat = gig.category_en;
        if (!selectedCategories.includes(enCat)) return false;
      }

      const q = searchQuery.toLowerCase();
      if (q) {
        const matchesTitle = gig.title_en.toLowerCase().includes(q) || gig.title_fr.toLowerCase().includes(q);
        const matchesCategory = gig.category_en.toLowerCase().includes(q) || gig.category_fr.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCategory) return false;
      }

      if (searchCategory) {
        const catQ = searchCategory.toLowerCase();
        const matchesCategory = gig.category_en.toLowerCase().includes(catQ) || gig.category_fr.toLowerCase().includes(catQ);
        if (!matchesCategory) return false;
      }

      if (selectedRegion !== 'all') {
        const reg = CAMEROON_REGIONS.find(r => r.id === selectedRegion);
        if (reg) {
          const sellerLoc = (seller?.hqLocation || '').toLowerCase();
          const gigText = ((gig.title_en || '') + ' ' + (gig.title_fr || '') + ' ' + (gig.description_en || '') + ' ' + (gig.description_fr || '')).toLowerCase();
          const matchesRegionName = sellerLoc.includes(reg.name_en.toLowerCase()) || 
            sellerLoc.includes(reg.name_fr.toLowerCase()) || 
            sellerLoc.includes(reg.capital_en.toLowerCase()) || 
            sellerLoc.includes(reg.capital_fr.toLowerCase()) ||
            gigText.includes(reg.capital_en.toLowerCase()) ||
            gigText.includes(reg.capital_fr.toLowerCase());
          
          const matchesAnyCity = reg.majorCities.some(c => 
            sellerLoc.includes(c.id) || sellerLoc.includes(c.name.toLowerCase().split(' ')[0]) ||
            gigText.includes(c.id) || gigText.includes(c.name.toLowerCase().split(' ')[0])
          );

          if (!matchesRegionName && !matchesAnyCity) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const sellerA = getSellerInfo(a.sellerId, a.seller);
      const sellerB = getSellerInfo(b.sellerId, b.seller);
      const isVerifiedA = Boolean(sellerA?.isVerified || sellerA?.verificationLabel === 'verified');
      const isVerifiedB = Boolean(sellerB?.isVerified || sellerB?.verificationLabel === 'verified');
      if (isVerifiedA && !isVerifiedB) return -1;
      if (!isVerifiedA && isVerifiedB) return 1;
      return 0;
    });
  }, [gigs, usersById, user, verifiedOnly, selectedCategories, selectedRegion, searchQuery, searchCategory]);


  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ staggerChildren: 0.1, duration: 0.4 }}
      className="w-full max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8 flex flex-col md:flex-row gap-6 md:gap-8 overflow-x-hidden"
    >
      
      {/* Left Sidebar Filters */}
      <aside className="w-full md:w-64 shrink-0 space-y-5">
        {/* User Quick Profile & Edit Card */}
        {user && (
          <div className="bg-white rounded-2xl p-4 shadow-[0_4px_20px_rgba(75,48,39,0.05)] border border-coffee/5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="relative w-11 h-11 rounded-full border-2 border-coffee p-0.5 shrink-0 bg-cream-alt">
                <img 
                  src={user.profilePic || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.username)}&background=5C3A24&color=FAF3E7`} 
                  alt="Avatar" 
                  className="w-full h-full rounded-full object-cover" 
                />
                {Boolean(user.isVerified || user.verificationLabel === 'verified') && (
                  <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                    <GoldenTick size={14} />
                  </span>
                )}
              </div>
              <div className="truncate">
                <p className="text-xs font-bold text-coffee truncate flex items-center gap-1">
                  {user.username}
                  {Boolean(user.isVerified || user.verificationLabel === 'verified') && <GoldenTick size={12} />}
                </p>
                <p className="text-[10px] text-coffee/60 truncate flex items-center gap-1 mt-0.5">
                  <MapPin size={10} className="shrink-0" /> {user.hqLocation || 'Cameroon'}
                </p>
              </div>
            </div>
            <button
              onClick={() => setProfileModalOpen(true)}
              className="text-xs bg-cream-alt hover:bg-cream text-coffee font-semibold px-2.5 py-1.5 rounded-xl border border-coffee/15 transition-all shrink-0 cursor-pointer flex items-center gap-1 shadow-xs"
              title={locale === 'en' ? 'Edit Profile & Details' : 'Modifier mon profil'}
            >
              <Settings size={12} className="text-coffee/70" />
              <span>{locale === 'en' ? 'Edit' : 'Modifier'}</span>
            </button>
          </div>
        )}

        <div className="bg-white rounded-2xl p-6 shadow-[0_4px_20px_rgba(75,48,39,0.05)] border border-coffee/5">
          <h3 className="font-display font-bold text-lg mb-4">{locale === 'en' ? 'Categories' : 'Catégories'}</h3>
          <ul className="space-y-3 text-sm">
            {[
              { id: 'Plumber', en: 'Plumber', fr: 'Plombier' },
              { id: 'Electrician', en: 'Electrician', fr: 'Électricien' },
              { id: 'AC Technician', en: 'AC Technician', fr: 'Technicien Climatisation' },
              { id: 'Cleaner', en: 'Cleaner', fr: 'Nettoyeur' },
              { id: 'General Helper', en: 'General Helper', fr: 'Aide Générale' }
            ].map(cat => (
              <li key={cat.id}>
                <label className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={selectedCategories.includes(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                    className="accent-coffee w-4 h-4 rounded border-coffee/20" 
                  />
                  <span className="text-coffee/80 group-hover:text-coffee transition-colors">{locale === 'en' ? cat.en : cat.fr}</span>
                </label>
              </li>
            ))}
          </ul>

          {/* Cameroon 10 Regions Filter */}
          <div className="mt-8 pt-6 border-t border-coffee/10">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-display font-bold text-base text-coffee flex items-center gap-1.5">
                <MapPin size={16} className="text-gold" />
                {locale === 'en' ? 'Cameroon Region' : 'Région (Cameroun)'}
              </h3>
              {selectedRegion !== 'all' && (
                <button 
                  onClick={() => setSelectedRegion('all')}
                  className="text-[11px] font-bold text-coffee/60 hover:text-coffee underline cursor-pointer"
                >
                  {locale === 'en' ? 'Reset' : 'Effacer'}
                </button>
              )}
            </div>

            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="w-full bg-cream-alt border border-coffee/20 rounded-xl px-3 py-2 text-xs font-bold text-coffee focus:outline-none focus:border-coffee shadow-sm cursor-pointer"
            >
              <option value="all">
                🇨🇲 {locale === 'en' ? 'All Cameroon (10 Regions)' : 'Tout le Cameroun (10 Régions)'}
              </option>
              {CAMEROON_REGIONS.map(reg => (
                <option key={reg.id} value={reg.id}>
                  {locale === 'en' ? reg.name_en : reg.name_fr} — {locale === 'en' ? reg.capital_en : reg.capital_fr}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-coffee/50 mt-1.5 leading-tight">
              {locale === 'en' ? 'Filter specialists across all 10 regions of Cameroon.' : 'Filtrez les artisans des 10 régions du Cameroun.'}
            </p>
          </div>

          <div className="mt-8">
             <h3 className="font-display font-bold text-lg mb-4">{locale === 'en' ? 'Trust & Safety' : 'Confiance & Sécurité'}</h3>
             <label className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    className="accent-gold w-4 h-4 rounded border-coffee/20" 
                  />
                  <span className="text-coffee/80 font-medium flex items-center gap-1">
                    <Verified size={16} className="text-gold" />
                    {locale === 'en' ? 'Verified Specialists' : 'Spécialistes Vérifiés'}
                  </span>
             </label>
          </div>
        </div>

        {/* My Orders Mini-dashboard for handshake */}
        <div id="my-orders-table" className="bg-white rounded-2xl p-6 shadow-[0_4px_20px_rgba(75,48,39,0.05)] border border-coffee/5 relative">
           <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
             <Clock size={18} /> {locale === 'en' ? 'My Orders' : 'Mes Commandes'}
           </h3>
           {orders.length === 0 && <p className="text-sm text-coffee/50">No active orders.</p>}
           <div className="space-y-4">
             {orders.map(order => (
               <div key={order.id} className="border border-coffee/10 rounded-xl p-3 text-sm relative group cursor-pointer hover:bg-cream-alt transition-colors" onClick={() => setActivityOrder(order)}>
                  <h4 className="font-bold text-coffee mb-1">Order #{order.id.slice(0,5)}</h4>
                  <div className="flex justify-between items-center mb-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${order.status === 'completed' ? 'bg-coffee text-cream' : 'bg-cream border border-coffee text-coffee'}`}>
                      {order.status === 'completed' ? 'Completed' : 'Ongoing'}
                    </span>
                    <span className="text-xs text-coffee/50 font-medium group-hover:text-coffee transition-colors">
                      {locale === 'en' ? 'Activity' : 'Activité'} &rarr;
                    </span>
                  </div>
                  {order.status !== 'completed' && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleWorkCompleted(order.id); }}
                      className="w-full bg-coffee text-white py-1.5 rounded-lg font-medium hover:bg-espresso transition-colors shadow-sm relative z-10"
                    >
                      {locale === 'en' ? 'Work Completed' : 'Travail Terminé'}
                    </button>
                  )}
               </div>
             ))}
           </div>
        </div>
      </aside>

      {/* Main Grid */}
      <div className="flex-1">
        
        {/* Search Hero Area */}
        <div className="bg-coffee-dark text-cream rounded-2xl sm:rounded-3xl p-4 sm:p-8 mb-6 sm:mb-8 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gold/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
          <div className="relative z-10 max-w-xl">
             <h2 className="text-xl sm:text-3xl font-display font-bold mb-2 sm:mb-3">
               {locale === 'en' ? 'Find the right specialist for your problem.' : 'Trouvez le bon spécialiste pour votre problème.'}
             </h2>
             <p className="text-cream/80 text-xs sm:text-base mb-4 sm:mb-6">
               {locale === 'en' ? 'AI-powered match-making for blue-collar services in Cameroon.' : 'Mise en relation intelligente pour les services techniques au Cameroun.'}
             </p>
             <div className="bg-white rounded-xl shadow-lg">
                <SmartDiagnoseSearch onSearch={handleSearch} />
             </div>
          </div>
        </div>

        {/* Cameroon 10 Regions Quick Filter Bar */}
        <div className="w-full max-w-full mb-6 overflow-x-auto pb-2 flex items-center gap-2 text-xs">
          <span className="font-bold text-coffee/60 text-[11px] whitespace-nowrap mr-1 flex items-center gap-1">
            <MapPin size={12} className="text-gold" />
            {locale === 'en' ? 'Regions (10):' : 'Régions (10) :'}
          </span>
          <button
            onClick={() => setSelectedRegion('all')}
            className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer ${
              selectedRegion === 'all'
                ? 'bg-coffee text-cream shadow-sm'
                : 'bg-white border border-coffee/15 text-coffee/70 hover:bg-coffee/5'
            }`}
          >
            🇨🇲 {locale === 'en' ? 'All Cameroon' : 'Tout le Cameroun'}
          </button>
          {CAMEROON_REGIONS.map(reg => (
            <button
              key={reg.id}
              onClick={() => setSelectedRegion(selectedRegion === reg.id ? 'all' : reg.id)}
              className={`px-3 py-1.5 rounded-full font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedRegion === reg.id
                  ? 'bg-gold text-coffee-dark shadow-sm'
                  : 'bg-white border border-coffee/15 text-coffee/70 hover:bg-coffee/5'
              }`}
            >
              {locale === 'en' ? reg.capital_en : reg.capital_fr}
            </button>
          ))}
        </div>

        {/* Gigs Grid */}
        <motion.div 
          initial="hidden" animate="show"
          variants={{ show: { transition: { staggerChildren: 0.1 } } }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6"
        >
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl overflow-hidden border border-coffee/10 animate-pulse flex flex-col">
                <div className="h-48 bg-coffee/10 w-full"></div>
                <div className="p-5 space-y-4">
                  <div className="flex gap-3 items-center">
                    <div className="w-8 h-8 rounded-full bg-coffee/10"></div>
                    <div className="h-4 w-24 bg-coffee/10 rounded-full"></div>
                  </div>
                  <div className="h-6 w-3/4 bg-coffee/10 rounded"></div>
                  <div className="space-y-2 pt-2">
                    <div className="h-4 w-1/2 bg-coffee/10 rounded"></div>
                  </div>
                  <div className="pt-4 border-t border-coffee/5 mt-auto flex justify-between">
                    <div className="h-8 w-24 bg-coffee/10 rounded-lg"></div>
                    <div className="h-8 w-32 bg-coffee/10 rounded-lg"></div>
                  </div>
                </div>
              </div>
            ))
          ) : filteredAndSortedGigs.length === 0 ? (
            <div className="col-span-full py-12 text-center text-coffee/50">
              {locale === 'en' ? 'No specialists found. Try another search.' : 'Aucun spécialiste trouvé. Essayez une autre recherche.'}
            </div>
          ) : (
          <AnimatePresence>
          {filteredAndSortedGigs.map(gig => {
            const seller = getSellerInfo(gig.sellerId, gig.seller);
            const localized = getLocalizedGig(gig, locale);
            return (
              <motion.div 
                layout
                initial={{ opacity: 0, y: 20 }} 
                animate={{ opacity: 1, y: 0 }} 
                exit={{ opacity: 0, scale: 0.9 }}
                whileHover={{ y: -4, transition: { duration: 0.3, ease: "easeOut" } }}
                key={gig.id} 
                className="bg-white rounded-2xl overflow-hidden border border-coffee/10 hover:shadow-[0_12px_40px_rgba(75,48,39,0.1)] transition-shadow group flex flex-col"
              >
                <div className="relative h-48 overflow-hidden bg-coffee/5">
                  <motion.img 
                    whileHover={{ scale: 1.05 }} transition={{ duration: 0.4 }}
                    src={gig.mediaUrl} alt={localized.title} className="w-full h-full object-cover" 
                  />
                  <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-coffee flex items-center gap-1 shadow-sm">
                    {gig.price.toLocaleString()} FCFA
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  {/* Seller Info */}
                  <div 
                    onClick={() => setSelectedSellerId(gig.sellerId)}
                    className="flex items-center gap-3 mb-3 cursor-pointer group/seller"
                    title={locale === 'en' ? 'View specialist profile & reviews' : 'Voir le profil & les avis du spécialiste'}
                  >
                    <div className="relative">
                       <img src={seller?.profilePic || 'https://via.placeholder.com/40'} alt="Seller" className="w-8 h-8 rounded-full object-cover group-hover/seller:ring-2 group-hover/seller:ring-gold transition-all" />
                       {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && (
                          <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                            <GoldenTick size={14} />
                          </span>
                       )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold leading-tight text-coffee group-hover/seller:text-gold transition-colors flex items-center gap-1">
                        {seller?.username}
                        {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && <GoldenTick size={13} />}
                      </p>
                      <p className="text-xs text-coffee/60 flex items-center gap-1">
                        <MapPin size={10} /> {seller?.hqLocation || 'Douala'}
                      </p>
                    </div>
                  </div>
                  
                  {/* Gig Info */}
                  <h4 className="font-medium text-coffee mb-2 line-clamp-2">
                    {localized.title}
                  </h4>
                  
                  <div className="mt-auto pt-4 border-t border-coffee/5 flex flex-col gap-3">
                     <div className="flex items-center justify-between">
                       <div className="flex items-center gap-1 text-gold">
                         <Star size={14} className="fill-gold" />
                         <span className="text-sm font-bold text-coffee">4.8</span>
                         <span className="text-xs text-coffee/50">(42)</span>
                       </div>
                       <span className="font-bold text-coffee">{gig.price.toLocaleString()} FCFA</span>
                     </div>
                     <motion.button 
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setSelectedSellerId(gig.sellerId)} 
                        className="w-full py-3 bg-gold text-coffee-dark font-bold text-sm rounded-xl hover:bg-yellow-400 shadow-[0_0_15px_rgba(255,215,0,0.3)] transition-colors"
                     >
                        {locale === 'en' ? 'Hire Now' : 'Engager maintenant'}
                     </motion.button>
                  </div>
                </div>
              </motion.div>
            );
          })}
          </AnimatePresence>
          )}
        </motion.div>
      </div>

      <AnimatePresence>
      {selectedSellerId && (() => {
        const seller = getSellerInfo(selectedSellerId);
        const sellerServices = gigs.filter(g => g.sellerId === selectedSellerId);
        
        return (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-coffee/80 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "spring", damping: 25 }}
              className="bg-cream w-full max-w-3xl rounded-2xl sm:rounded-[32px] overflow-hidden shadow-2xl flex flex-col relative max-h-[92vh]"
            >
              <button 
                onClick={() => setSelectedSellerId(null)}
                className="absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 sm:p-2 bg-black/50 text-white hover:bg-black/70 rounded-full transition-colors z-10 cursor-pointer"
                aria-label="Close"
              >
                <X size={18} className="sm:w-5 sm:h-5" />
              </button>
              
              <div className="h-36 sm:h-48 relative shrink-0">
                <img src="https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&q=80&w=1000" alt="Cover" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-coffee-dark/90 via-coffee-dark/40 to-transparent"></div>
              </div>

              <div className="p-4 sm:p-8 overflow-y-auto w-full relative">
                 <div className="-mt-14 sm:-mt-20 flex flex-col items-start mb-6 sm:mb-8 relative z-10">
                   <div className="relative mb-3 sm:mb-4">
                     <img src={seller?.profilePic || 'https://via.placeholder.com/120'} alt="Seller" className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-cream shadow-md" />
                     {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && (
                       <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                         <GoldenTick size={22} title="Golden Tick Verified Specialist" />
                       </span>
                     )}
                   </div>
                   <div className="flex items-center gap-2 sm:gap-3 mb-1 flex-wrap">
                     <h2 className="text-xl sm:text-3xl font-display font-bold text-coffee flex items-center gap-2">
                       {seller?.username || seller?.companyName}
                       {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && <GoldenTick size={20} />}
                     </h2>
                     {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && <GoldenTickBadge size="md" locale={locale as any} />}
                   </div>
                   <p className="text-coffee/80 max-w-xl text-xs sm:text-sm mb-4 leading-relaxed">
                     {seller?.bio || (locale === 'en' ? 'Experienced professional ready to help you with your tasks.' : 'Professionnel expérimenté prêt à vous aider dans vos tâches.')}
                   </p>
                   {seller?.skills && seller.skills.length > 0 && (
                     <div className="flex gap-2 flex-wrap mb-4">
                       {seller.skills.map((skill, i) => (
                         <span key={i} className="px-3 py-1 bg-coffee/10 text-coffee border border-coffee/20 text-xs font-bold rounded-full">{skill}</span>
                       ))}
                     </div>
                   )}
                 </div>

                 <h3 className="text-xl font-bold font-display text-coffee mb-6">
                   {locale === 'en' ? 'Available Services' : 'Services Disponibles'}
                 </h3>

                 <div className="space-y-4">
                   {sellerServices.map(gig => (
                     <div key={gig.id} className="bg-white rounded-2xl flex flex-col sm:flex-row overflow-hidden border border-coffee/10 shadow-sm transition-all hover:shadow-md">
                        <img src={gig.mediaUrl} alt={gig.title_en} className="w-full sm:w-48 h-32 object-cover shrink-0" />
                        <div className="p-5 flex flex-col flex-1 justify-between">
                            <div>
                              <div className="flex justify-between items-start mb-2">
                                <h4 className="font-bold text-coffee text-lg leading-tight line-clamp-2">
                                  {getLocalizedGig(gig, locale).title}
                                </h4>
                                <span className="font-bold text-coffee text-lg shrink-0 ml-4">{gig.price.toLocaleString()} FCFA</span>
                              </div>
                              <p className="text-sm text-coffee/60 line-clamp-2 mb-4">{getLocalizedGig(gig, locale).description}</p>
                            </div>
                            
                            <div className="flex items-center justify-between mt-auto">
                              <span className="text-xs font-bold text-coffee/50 px-2 py-1 bg-coffee/5 rounded">
                                {getLocalizedGig(gig, locale).category}
                              </span>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                handleHireService(gig);
                              }}
                              className="px-5 py-2 bg-gold text-coffee-dark font-bold text-sm rounded-lg hover:bg-yellow-400 shadow-[0_0_10px_rgba(255,215,0,0.3)] transition-colors"
                            >
                              {locale === 'en' ? 'Hire this service' : 'Engager ce service'}
                            </button>
                          </div>
                        </div>
                     </div>
                   ))}
                   {sellerServices.length === 0 && (
                     <p className="text-coffee/50 text-sm">{locale === 'en' ? 'No services available right now.' : 'Aucun service disponible pour le moment.'}</p>
                   )}
                 </div>

                 {/* Verified Client Reviews & Ratings Section */}
                 <div className="mt-10 pt-8 border-t border-coffee/10">
                   <ServiceReviewsDisplay
                     providerId={selectedSellerId}
                     providerName={seller?.username || seller?.companyName || 'Specialist'}
                     providerPic={seller?.profilePic}
                   />
                 </div>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
      </AnimatePresence>

      {ratingModalOpen && (
        <RatingModal 
          onClose={() => {
            setRatingModalOpen(false);
            setRatingOrderId(null);
          }} 
          onSubmit={(rating, review) => {
            console.log("Submitted Rating:", rating, review, "for order", ratingOrderId);
          }} 
        />
      )}

      {/* Modals */}
      {activityOrder && (
        <ActivityLogModal 
          order={activityOrder} 
          onClose={() => setActivityOrder(null)} 
        />
      )}

      {authConfirmOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10">
            <h2 className="text-xl font-bold font-display text-coffee mb-2">
              {locale === 'en' ? 'Login Required' : 'Connexion Requise'}
            </h2>
            <p className="text-coffee/70 text-sm mb-6">
              {locale === 'en' ? 'You must be logged in to place an order. Go to login?' : 'Vous devez être connecté pour passer une commande. Aller à la connexion ?'}
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => setAuthConfirmOpen(false)}
                className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button 
                onClick={() => navigate('/auth')}
                className="flex-1 py-2 bg-coffee hover:bg-coffee-dark text-cream font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Login' : 'Connexion'}
              </button>
            </div>
          </div>
        </div>
      )}

      {hireConfirmGig && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
          <form onSubmit={executeHireService} className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl relative border-2 border-coffee/10">
            <HoneypotField value={hireSpam.honeypot} onChange={hireSpam.setHoneypot} fieldName="hire_confirm_hp" />
            <h2 className="text-xl font-bold font-display text-coffee mb-2">
              {locale === 'en' ? 'Confirm Service Request' : 'Confirmer la Demande de Service'}
            </h2>
            <p className="text-coffee/80 text-sm mb-4">
              {locale === 'en' 
                ? `Request to hire for "${hireConfirmGig.title_en}" (${hireConfirmGig.price.toLocaleString()} FCFA). The specialist will receive your handshake request.` 
                : `Demander à engager pour "${hireConfirmGig.title_fr}" (${hireConfirmGig.price.toLocaleString()} FCFA). Le prestataire recevra votre demande.`}
            </p>

            <div className="bg-cream-alt p-3.5 rounded-xl border border-coffee/10 text-xs text-coffee mb-5 space-y-1">
              <p className="font-bold text-coffee flex items-center gap-1">
                <CheckCircle size={14} className="text-gold fill-coffee" />
                {locale === 'en' ? 'Direct P2P Payment Model' : 'Paiement Direct de Gré à Gré'}
              </p>
              <p className="text-coffee/70 leading-relaxed">
                {locale === 'en'
                  ? 'Repara does not collect payment fees or hold money in escrow. You will pay the specialist directly (cash or mobile money) upon your inspection and satisfactory completion.'
                  : 'Repara ne prélève aucun frais et ne bloque pas de fonds. Vous paierez le spécialiste directement après vérification des travaux.'}
              </p>
            </div>

            {hireError && (
              <p className="text-xs font-bold text-red-600 mb-3 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{hireError}</p>
            )}

            <div className="flex gap-4">
              <button 
                type="button"
                onClick={() => setHireConfirmGig(null)}
                className="flex-1 py-2.5 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button 
                type="submit"
                className="flex-1 py-2.5 bg-gold hover:bg-yellow-400 text-coffee-dark font-bold rounded-xl transition-colors text-sm shadow-[0_0_12px_rgba(255,215,0,0.3)]"
              >
                {locale === 'en' ? 'Confirm & Send' : 'Confirmer & Envoyer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {completeOrderConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10">
            <h2 className="text-xl font-bold font-display text-coffee mb-2">
              {locale === 'en' ? 'Complete Order' : 'Terminer la commande'}
            </h2>
            <p className="text-coffee/70 text-sm mb-6">
              {locale === 'en' ? 'Has the specialist finished the work to your satisfaction?' : 'Le spécialiste a-t-il terminé le travail à votre satisfaction ?'}
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => setCompleteOrderConfirm(null)}
                className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Not yet' : 'Pas encore'}
              </button>
              <button 
                onClick={executeWorkCompleted}
                className="flex-1 py-2 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Yes, completed' : 'Oui, terminé'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cinematic Animation Layer */}
      <AnimatePresence>
        {animatingGig && (
          <motion.div
            initial={{
              position: 'fixed',
              top: '50%',
              left: '50%',
              x: '-50%',
              y: '-50%',
              width: '320px',
              height: '180px',
              scale: 1,
              rotateX: 0,
              rotateZ: 0,
              opacity: 1,
            }}
            animate={{
              top: animationTarget.y + animationTarget.h / 2,
              left: animationTarget.x + animationTarget.w / 2,
              scale: 0.1,
              rotateX: [0, 80, 160],
              rotateZ: [0, -10, -20],
              opacity: [1, 1, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="z-[9999] pointer-events-none origin-center"
          >
            <div className="w-full h-full bg-cream border-2 border-gold rounded-xl shadow-2xl overflow-hidden flex flex-col">
              <div className="bg-gold text-coffee-dark font-bold text-center py-2 text-lg shrink-0">
                {locale === 'en' ? 'New Contract' : 'Nouveau Contrat'}
              </div>
              <div className="p-4 flex-1 flex flex-col justify-center items-center text-center bg-cream-alt">
                <p className="font-bold text-coffee text-xl mb-2">{animatingGig.title_en}</p>
                <div className="w-16 h-1 bg-gold/50 rounded-full"></div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {profileModalOpen && (
        <ProfileModal onClose={() => setProfileModalOpen(false)} />
      )}
    </motion.div>
  );
};
