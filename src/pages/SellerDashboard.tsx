import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense, lazy } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { Order, ServiceGig } from '../services/types';
import { Plus, Edit2, Trash2, Clock, CheckCircle, TrendingUp, FileDown, Share2, Settings, RefreshCw } from 'lucide-react';
import { GoldenTick, GoldenTickBadge, GoldenTickCelebrationBanner } from '../components/GoldenTick';
import { motion } from 'motion/react';
import { usePageVisible } from '../utils/usePerformance';
import { OptimizedImage } from '../components/OptimizedImage';
import { DashboardSkeleton } from '../components/Skeletons';
import { getLocalizedGig, needsServerTranslation, translateTextToLocale } from '../services/gigTranslator';

const CreateGigModal = lazy(() =>
  import('../components/CreateGigModal').then((m) => ({ default: m.CreateGigModal }))
);
const VerificationModal = lazy(() =>
  import('../components/VerificationModal').then((m) => ({ default: m.VerificationModal }))
);
const RatingModal = lazy(() =>
  import('../components/RatingModal').then((m) => ({ default: m.RatingModal }))
);
const ProfileModal = lazy(() =>
  import('../components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);

export const SellerDashboard = () => {
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const [gigs, setGigs] = useState<ServiceGig[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersHasMore, setOrdersHasMore] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [stats, setStats] = useState({ responseRate: 0, deliveredOnTime: 0 });
  const [loading, setLoading] = useState(true);
  const [createGigOpen, setCreateGigOpen] = useState(false);
  const [editingGig, setEditingGig] = useState<ServiceGig | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const isVisible = usePageVisible();

  const fetchData = useCallback(async () => {
    if (!user) return;
    try {
      const [gRes, oRes, s] = await Promise.all([
        backend.getGigsPage(1, 30, { sellerId: user.id }),
        backend.getOrdersPage(user.id, 1, 25),
        backend.getSellerStats(user.id),
      ]);
      setGigs(gRes.items.filter(x => x.sellerId === user.id));
      setOrders(oRes.items.filter(x => x.sellerId === user.id).reverse());
      setOrdersPage(1);
      setOrdersHasMore(oRes.hasMore);
      setStats(s);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchData();

    const onDataUpdated = () => {
      fetchData();
    };
    window.addEventListener('repara_gigs_updated', onDataUpdated);
    window.addEventListener('repara_profile_updated', onDataUpdated);

    return () => {
      window.removeEventListener('repara_gigs_updated', onDataUpdated);
      window.removeEventListener('repara_profile_updated', onDataUpdated);
    };
  }, [fetchData]);

  useEffect(() => {
    if (!user || !isVisible) return;
    const interval = setInterval(async () => {
      const oRes = await backend.getOrdersPage(user.id, 1, 25);
      const filtered = oRes.items.filter(x => x.sellerId === user.id).reverse();
      setOrders(filtered);
    }, 30000);
    return () => clearInterval(interval);
  }, [user, isVisible]);

  const handleLoadMoreOrders = async () => {
    if (!user || loadingMoreOrders || !ordersHasMore) return;
    setLoadingMoreOrders(true);
    try {
      const nextPage = ordersPage + 1;
      const oRes = await backend.getOrdersPage(user.id, nextPage, 25);
      setOrders((prev) => [...prev, ...oRes.items.filter(x => x.sellerId === user.id)]);
      setOrdersPage(nextPage);
      setOrdersHasMore(oRes.hasMore);
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  const gigsById = useMemo(() => new Map(gigs.map(g => [g.id, g])), [gigs]);
  const translatedAttemptedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (gigs.length === 0) return;
    const pending = gigs.filter((g) => {
      if (!needsServerTranslation(g, locale)) return false;
      const attemptKey = `${g.id}:${locale}:${g.title_en}:${g.title_fr}:${g.description_en.slice(0, 40)}:${g.description_fr.slice(0, 40)}`;
      return !translatedAttemptedRef.current.has(attemptKey);
    });
    if (pending.length === 0) return;

    const batch = pending.slice(0, 20);
    for (const g of batch) {
      translatedAttemptedRef.current.add(
        `${g.id}:${locale}:${g.title_en}:${g.title_fr}:${g.description_en.slice(0, 40)}:${g.description_fr.slice(0, 40)}`
      );
    }

    let cancelled = false;
    backend
      .translateGigs(batch, locale)
      .then((translations) => {
        if (cancelled || Object.keys(translations).length === 0) return;
        setGigs((prev) =>
          prev.map((g) => {
            const tr = translations[g.id];
            return tr ? { ...g, ...tr } : g;
          })
        );
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [gigs, locale]);

  const [copyToast, setCopyToast] = useState(false);
  const [deleteConfirmGigId, setDeleteConfirmGigId] = useState<string | null>(null);

  const handleShareGig = async (gig: ServiceGig) => {
    const url = `${window.location.origin}/share/gig/${gig.id}`;
    const title = getLocalizedGig(gig, locale).title;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: title,
          text: locale === 'en' ? `Check out my gig on Repara: ${title}` : `Découvrez mon service sur Repara : ${title}`,
          url: url,
        });
        return;
      } catch (err) {
        console.error('Share failed:', err);
      }
    }
    navigator.clipboard.writeText(url);
    setCopyToast(true);
    setTimeout(() => setCopyToast(false), 2500);
  };

  const handleDeleteGig = async (gigId: string) => {
    setDeleteConfirmGigId(gigId);
  };

  const confirmDeleteGigAction = async () => {
    if (!deleteConfirmGigId) return;
    const targetId = deleteConfirmGigId;
    const prevGigs = gigs;
    // Optimistic removal before server responds
    setGigs(prev => prev.filter(g => g.id !== targetId));
    setDeleteConfirmGigId(null);
    try {
      await backend.deleteGig(targetId);
    } catch {
      setGigs(prevGigs);
    }
  };

  const handleBulkMarkDelivered = async () => {
    if (selectedOrderIds.size === 0) return;
    const toUpdate = orders.filter(o => selectedOrderIds.has(o.id) && (o.status === 'ongoing' || o.status === 'pending'));
    const prevOrders = orders;

    setOrders(prev => prev.map(o => {
      if (selectedOrderIds.has(o.id) && (o.status === 'ongoing' || o.status === 'pending')) {
        return { ...o, status: 'delivered' };
      }
      return o;
    }));
    setSelectedOrderIds(new Set());

    try {
      await Promise.all(toUpdate.map(o => backend.updateOrderStatus(o.id, { status: 'delivered' })));
    } catch {
      setOrders(prevOrders);
    }
  };

  const handleBulkExport = () => {
    if (selectedOrderIds.size === 0) return;
    const selectedOrders = orders.filter(o => selectedOrderIds.has(o.id));
    const header = ['Order ID', 'Gig Title', 'Status', 'Expected Delivery'].join(',');
    const rows = selectedOrders.map(o => {
      const gig = gigsById.get(o.gigId);
      const title = o.gigTitleEn || gig?.title_en || '';
      return `${o.id},"${title}",${o.status},${new Date(o.expectedDeliveryTime).toLocaleDateString()}`;
    });
    
    const csvContent = "data:text/csv;charset=utf-8," + [header, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "orders_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleOrderSelection = (id: string) => {
    const nextList = new Set(selectedOrderIds);
    if (nextList.has(id)) {
      nextList.delete(id);
    } else {
      nextList.add(id);
    }
    setSelectedOrderIds(nextList);
  };

  const activeOrders = orders.filter(o => o.status === 'ongoing' || o.status === 'pending' || o.status === 'delivered');
  const completedOrders = orders.filter(o => o.status === 'completed');

  const toggleAllSelection = () => {
    if (selectedOrderIds.size === activeOrders.length && activeOrders.length > 0) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(activeOrders.map(o => o.id)));
    }
  };

  if (!user) return null;

  const isUserVerified = Boolean(user.isVerified || user.verificationLabel === 'verified');

  if (loading) {
    return (
      <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <DashboardSkeleton />
      </div>
    );
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8 overflow-x-hidden">
      
      {/* Seller Workspace Header with Profile Picture Avatar & Golden Tick */}
      <div className="mb-6 sm:mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6 bg-white p-4 sm:p-6 rounded-2xl border border-coffee/10 shadow-sm">
        <div className="flex items-center gap-3 sm:gap-5">
          <div className="relative w-14 h-14 sm:w-20 sm:h-20 rounded-full border-2 border-gold/50 p-0.5 shadow-md shrink-0 bg-cream-alt">
            <OptimizedImage
              src={user.profilePic}
              fallbackName={user.username}
              priority
              alt={user.username}
              className="w-full h-full rounded-full object-cover"
              width={80}
              height={80}
            />
            {isUserVerified && (
              <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                <GoldenTick size={20} title={locale === 'en' ? 'Golden Tick Verified Artisan' : 'Artisan Vérifié Coche Dorée'} />
              </span>
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h2 className="text-xl sm:text-3xl font-display font-bold text-coffee flex items-center gap-2">
                {user.username}
                {isUserVerified && <GoldenTick size={20} />}
              </h2>
              {isUserVerified ? (
                <GoldenTickBadge size="md" locale={locale as any} />
              ) : (
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-coffee/5 text-coffee/60 border border-coffee/10 capitalize">
                  {user.verificationLabel || 'not verified'}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-coffee/60">
              {locale === 'en' ? 'Seller Workspace • Manage your gigs, tracking orders, and view your performance.' : 'Espace Vendeur • Gérez vos services, suivez vos commandes et consultez vos performances.'}
            </p>
          </div>
        </div>
        <button 
          onClick={() => setProfileModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-cream-alt hover:bg-cream border border-coffee/20 hover:border-coffee/40 text-coffee rounded-xl text-xs sm:text-sm font-bold shadow-sm hover:shadow transition-all cursor-pointer w-fit shrink-0"
        >
          <Settings size={16} className="text-coffee/70" />
          <span>{locale === 'en' ? 'Edit Profile & Account' : 'Modifier mon profil'}</span>
        </button>
      </div>

      {isUserVerified ? (
        <GoldenTickCelebrationBanner locale={locale as any} />
      ) : (
        <div className="bg-gold/10 border border-gold/40 rounded-xl p-4 mb-8 flex items-start sm:items-center justify-between flex-col sm:flex-row gap-4">
          <div>
            <h4 className="font-bold text-coffee flex items-center gap-2">
              <GoldenTick size={18} />
              {locale === 'en' ? 'Get Verified for Business' : 'Faites-vous vérifier pour les Entreprises'}
            </h4>
            <p className="text-sm text-coffee/80 mt-1">
              {user.verificationLabel === 'pending'
                ? (locale === 'en' ? 'Your verification documents are currently under admin review. Golden Tick will activate once approved.' : 'Vos pièces sont en cours d\'examen par l\'administration. La coche dorée s\'activera dès approbation.')
                : user.verificationLabel === 'rejected'
                ? (locale === 'en' ? 'Your previous verification was rejected. Please resubmit your ID and 5s facial scan.' : 'Votre précédente demande a été rejetée. Veuillez soumettre à nouveau votre CNI et votre scan facial.')
                : (locale === 'en' ? 'Verify your identity to unlock the Golden Tick, corporate contracts, and priority client ranking.' : 'Vérifiez votre identité pour débloquer la Coche Dorée, les contrats d\'entreprises et la priorité.')}
            </p>
          </div>
          
          {user.verificationLabel === 'pending' ? (
            <button disabled className="bg-amber-500/20 text-amber-900 border border-amber-500/30 text-sm font-bold px-5 py-2.5 rounded-xl whitespace-nowrap cursor-default flex items-center gap-2 animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              {locale === 'en' ? 'Pending' : 'En attente'}
            </button>
          ) : user.verificationLabel === 'rejected' ? (
            <button onClick={() => setVerifyOpen(true)} className="bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold px-5 py-2.5 rounded-xl whitespace-nowrap cursor-pointer shadow-sm active:scale-95 transition-transform flex items-center gap-1.5">
              <RefreshCw size={14} />
              {locale === 'en' ? 'Try Again' : 'Réessayer'}
            </button>
          ) : (
            <button onClick={() => setVerifyOpen(true)} className="bg-coffee hover:bg-espresso text-white text-sm font-bold px-5 py-2.5 rounded-xl whitespace-nowrap cursor-pointer shadow-sm active:scale-95 transition-transform">
              {locale === 'en' ? 'Get Verified' : 'Vérifier'}
            </button>
          )}
        </div>
      )}

      {/* Stats Row */}
      <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="bg-white rounded-2xl p-6 shadow-sm border border-coffee/10 flex items-center gap-4 hover:shadow-md transition-shadow">
           <div className="w-14 h-14 rounded-full border-4 border-coffee flex items-center justify-center text-lg font-bold text-coffee">
             {stats.responseRate}%
           </div>
           <div>
             <p className="text-coffee/60 text-sm font-medium">{t('stats.response')}</p>
             <p className="text-xs text-coffee/40 mt-1">Last 60 days</p>
           </div>
        </motion.div>
        
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="bg-white rounded-2xl p-6 shadow-sm border border-coffee/10 flex items-center gap-4 hover:shadow-md transition-shadow">
           <div className={`w-14 h-14 rounded-full border-4 flex items-center justify-center text-lg font-bold ${stats.deliveredOnTime >= 80 ? 'border-gold text-coffee' : 'border-red-400 text-red-600'}`}>
             {stats.deliveredOnTime}%
           </div>
           <div>
             <p className="text-coffee/60 text-sm font-medium">{t('stats.time')}</p>
             <p className="text-xs text-coffee/40 mt-1">Last 60 days</p>
           </div>
        </motion.div>

        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="bg-coffee-dark rounded-2xl p-6 shadow-sm border border-cream/20 text-cream flex items-center gap-4 hover:shadow-md transition-shadow">
           <div className="w-14 h-14 rounded-full bg-coffee flex items-center justify-center text-gold">
             <TrendingUp size={24} />
           </div>
           <div>
             <p className="text-cream/60 text-sm font-medium">{locale === 'en' ? 'Active Orders' : 'Commandes Actives'}</p>
             <p className="text-2xl font-bold mt-1">{activeOrders.length}</p>
           </div>
        </motion.div>
      </motion.div>

      {/* Gigs Management */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h3 className="text-2xl font-display font-bold text-coffee">
          {locale === 'en' ? 'My Gigs' : 'Mes Services'}
        </h3>
        <motion.button 
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => { setEditingGig(null); setCreateGigOpen(true); }}
          className="bg-coffee text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-coffee-dark shadow-sm transition-colors w-full sm:w-auto"
        >
          <Plus size={16} strokeWidth={2.5} />
          {locale === 'en' ? 'Create New Gig' : 'Créer un nouveau service'}
        </motion.button>
      </div>

      <motion.div 
        initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
        className="grid grid-cols-1 md:grid-cols-3 gap-6"
      >
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl overflow-hidden border border-coffee/10 shadow-sm animate-pulse">
              <div className="w-full h-40 bg-coffee/10"></div>
              <div className="p-4 space-y-3">
                <div className="h-5 w-3/4 bg-coffee/10 rounded"></div>
                <div className="h-5 w-1/3 bg-coffee/10 rounded"></div>
              </div>
            </div>
          ))
        ) : gigs.length === 0 ? (
          <div className="col-span-full py-12 text-center border-2 border-dashed border-coffee/20 rounded-2xl">
             <p className="text-coffee/60">{locale === 'en' ? 'You have no active gigs.' : 'Vous n\'avez aucun service actif.'}</p>
          </div>
        ) : (
          gigs.map(gig => {
            const localizedGig = getLocalizedGig(gig, locale);
            return (
              <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }} whileHover={{ y: -4, transition: { duration: 0.3 } }} key={gig.id} className="bg-white rounded-2xl overflow-hidden border border-coffee/10 shadow-sm relative group">
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                   <button onClick={() => handleShareGig(gig)} className="p-2 bg-white rounded-full shadow-sm text-coffee hover:bg-gray-50"><Share2 size={14} /></button>
                   <button onClick={() => { setEditingGig(gig); setCreateGigOpen(true); }} className="p-2 bg-white rounded-full shadow-sm text-coffee hover:bg-gray-50"><Edit2 size={14} /></button>
                   <button onClick={() => handleDeleteGig(gig.id)} className="p-2 bg-red-500 rounded-full shadow-sm text-white hover:bg-red-600"><Trash2 size={14} /></button>
                </div>
                <OptimizedImage src={gig.mediaUrl} fallbackName={localizedGig.title} alt={localizedGig.title} className="w-full h-40 object-cover transform group-hover:scale-105 transition-transform duration-500" />
                <div className="p-4 relative bg-white">
                  <h4 className="font-medium text-coffee mb-2">{localizedGig.title}</h4>
                  <p className="font-bold text-coffee">{gig.price.toLocaleString()} FCFA</p>
                </div>
              </motion.div>
            );
          })
        )}
      </motion.div>

      {/* Orders Management */}
      <div className="mt-12 mb-4 flex items-center justify-between">
        <h3 className="text-2xl font-display font-bold text-coffee">
          {locale === 'en' ? 'Active Orders' : 'Commandes Actives'}
        </h3>
      </div>

      {selectedOrderIds.size > 0 && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gold/20 border border-gold rounded-xl p-4 mb-4 flex flex-col md:flex-row items-center justify-between gap-4 transition-all"
        >
          <span className="font-bold text-coffee-dark">
            {selectedOrderIds.size} {locale === 'en' ? 'orders selected' : 'commandes sélectionnées'}
          </span>
          <div className="flex gap-3 w-full md:w-auto">
            <motion.button 
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={handleBulkExport}
              className="flex-1 md:flex-none border border-coffee bg-white text-coffee px-4 py-2 rounded-lg font-bold hover:bg-cream transition-colors text-sm"
            >
              <FileDown size={16} className="inline mr-2" />
              {locale === 'en' ? 'Export CSV' : 'Exporter'}
            </motion.button>
            <motion.button 
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={handleBulkMarkDelivered}
              className="flex-1 md:flex-none bg-coffee text-white px-4 py-2 rounded-lg font-bold hover:bg-coffee-dark transition-colors text-sm"
            >
              <CheckCircle size={16} className="inline mr-2" />
              {locale === 'en' ? 'Mark Delivered' : 'Livrer'}
            </motion.button>
          </div>
        </motion.div>
      )}

      <div className="bg-white rounded-2xl border border-coffee/10 shadow-sm overflow-hidden mb-10">
         {loading ? (
           <div className="divide-y divide-coffee/5">
             {Array.from({ length: 3 }).map((_, i) => (
               <div key={i} className="p-6 flex flex-col md:flex-row items-center justify-between gap-4 animate-pulse">
                 <div className="flex items-center gap-4 w-full md:w-auto">
                    <div className="w-16 h-16 rounded-xl bg-coffee/10"></div>
                    <div className="space-y-2">
                       <div className="h-4 w-32 bg-coffee/10 rounded"></div>
                       <div className="flex gap-2">
                         <div className="h-4 w-16 bg-coffee/10 rounded"></div>
                         <div className="h-4 w-24 bg-coffee/10 rounded"></div>
                       </div>
                    </div>
                 </div>
                 <div className="h-10 w-32 bg-coffee/10 rounded-lg"></div>
               </div>
             ))}
           </div>
         ) : activeOrders.length === 0 ? (
           <div className="py-12 text-center">
              <p className="text-coffee/60">{locale === 'en' ? 'No active orders right now.' : 'Aucune commande active pour le moment.'}</p>
           </div>
         ) : (
           <div className="divide-y divide-coffee/5">
              {activeOrders.length > 0 && (
                <div className="bg-cream-alt px-6 py-3 flex items-center gap-4 border-b border-coffee/5">
                  <input 
                    type="checkbox"
                    checked={selectedOrderIds.size === activeOrders.length && activeOrders.length > 0}
                    onChange={toggleAllSelection}
                    className="w-5 h-5 rounded border-coffee/20 accent-coffee"
                  />
                  <span className="text-sm font-bold text-coffee">
                    {locale === 'en' ? 'Select All' : 'Tout sélectionner'}
                  </span>
                </div>
              )}
             {activeOrders.map(order => {
               const gig = gigsById.get(order.gigId);
               const thumbUrl = order.gigMediaUrl || gig?.mediaUrl;
               const localizedOrderGig = gig ? getLocalizedGig(gig, locale) : null;
               const displayTitle = localizedOrderGig
                 ? localizedOrderGig.title
                 : locale === 'en'
                   ? (order.gigTitleEn || translateTextToLocale(order.gigTitleFr || '', 'en'))
                   : (order.gigTitleFr && order.gigTitleFr !== order.gigTitleEn
                       ? order.gigTitleFr
                       : translateTextToLocale(order.gigTitleEn || '', 'fr'));
               return (
                 <div key={order.id} className={`p-6 flex flex-col md:flex-row items-center justify-between gap-4 group transition-colors ${selectedOrderIds.has(order.id) ? 'bg-gold/5' : 'hover:bg-cream-alt'}`}>
                   <div className="flex items-center gap-4 w-full md:w-auto">
                     <input 
                        type="checkbox"
                        checked={selectedOrderIds.has(order.id)}
                        onChange={() => toggleOrderSelection(order.id)}
                        className="w-5 h-5 rounded border-coffee/20 accent-coffee shrink-0"
                      />
                     <OptimizedImage
                       src={thumbUrl}
                       fallbackName={displayTitle || 'Gig'}
                       alt="Gig"
                       className="w-16 h-16 rounded-xl object-cover border border-coffee/10 shrink-0"
                       width={64}
                       height={64}
                     />
                     <div>
                       <p className="text-sm font-bold text-coffee mb-1">
                         {displayTitle}
                       </p>
                       <div className="flex items-center gap-3 text-xs font-semibold">
                         <span className={`px-2 py-1 rounded bg-coffee/10 text-coffee uppercase`}>
                           {order.status}
                         </span>
                         <span className="text-coffee/40 flex items-center gap-1">
                           <Clock size={12}/> Due {new Date(order.expectedDeliveryTime).toLocaleDateString()}
                         </span>
                       </div>
                     </div>
                   </div>
                   <div className="flex w-full md:w-auto gap-3">
                      {order.status === 'ongoing' || order.status === 'pending' ? (
                        <motion.button 
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={async () => {
                            const prevOrders = orders;
                            setOrders(orders.map(o => o.id === order.id ? { ...o, status: 'delivered' } : o));
                            setRatingOrderId(order.id);
                            setRatingModalOpen(true);
                            try {
                              await backend.updateOrderStatus(order.id, { status: 'delivered' });
                            } catch {
                              setOrders(prevOrders);
                              setRatingModalOpen(false);
                              setRatingOrderId(null);
                            }
                          }}
                          className="flex-1 md:flex-none bg-gold text-coffee hover:bg-gold/80 px-6 py-2 rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                        >
                          <CheckCircle size={16} strokeWidth={2.5} /> 
                          {locale === 'en' ? 'Deliver' : 'Livrer'}
                        </motion.button>
                      ) : null}
                   </div>
                 </div>
               );
             })}
             {ordersHasMore && (
               <div className="p-4 text-center bg-cream-alt/50">
                 <button
                   type="button"
                   onClick={handleLoadMoreOrders}
                   disabled={loadingMoreOrders}
                   className="px-5 py-2 rounded-xl bg-white border border-coffee/15 text-xs font-bold text-coffee hover:bg-cream transition-colors disabled:opacity-50"
                 >
                   {loadingMoreOrders
                     ? locale === 'en' ? 'Loading...' : 'Chargement...'
                     : locale === 'en' ? 'Load More Orders' : 'Charger plus de commandes'}
                 </button>
               </div>
             )}
           </div>
         )}
      </div>

      {/* Modals */}
      {createGigOpen && (
        <Suspense fallback={null}>
          <CreateGigModal existingGig={editingGig} onClose={() => { setCreateGigOpen(false); setEditingGig(null); }} onGigCreated={fetchData} />
        </Suspense>
      )}
      {verifyOpen && (
        <Suspense fallback={null}>
          <VerificationModal onClose={() => setVerifyOpen(false)} />
        </Suspense>
      )}
      
      {/* Toast Notification */}
      {copyToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-coffee-dark text-cream border border-gold/40 px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle size={16} className="text-gold" />
          <span>{locale === 'en' ? 'Gig link copied to clipboard!' : 'Lien du service copié dans le presse-papiers !'}</span>
        </div>
      )}

      {/* Delete Gig Confirmation Dialog */}
      {deleteConfirmGigId && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-cream border-2 border-coffee/20 p-6 rounded-2xl max-w-sm w-full shadow-2xl">
            <h3 className="text-lg font-bold text-coffee mb-2">
              {locale === 'en' ? 'Delete Service Gig?' : 'Supprimer ce service ?'}
            </h3>
            <p className="text-xs text-coffee/70 mb-5">
              {locale === 'en' 
                ? 'Are you sure you want to delete this service listing? This action cannot be undone.'
                : 'Êtes-vous sûr de vouloir supprimer cette annonce ? Cette action est irréversible.'}
            </p>
            <div className="flex gap-3">
              <button 
                onClick={() => setDeleteConfirmGigId(null)}
                className="flex-1 py-2 bg-coffee/10 hover:bg-coffee/20 text-coffee font-bold text-xs rounded-xl transition-colors"
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button 
                onClick={confirmDeleteGigAction}
                className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl transition-colors"
              >
                {locale === 'en' ? 'Delete' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {ratingModalOpen && (
        <Suspense fallback={null}>
          <RatingModal 
            onClose={() => {
              setRatingModalOpen(false);
              setRatingOrderId(null);
            }} 
            onSubmit={(_rating, _review) => {
              setRatingModalOpen(false);
              setRatingOrderId(null);
            }} 
          />
        </Suspense>
      )}

      {profileModalOpen && (
        <Suspense fallback={null}>
          <ProfileModal onClose={() => setProfileModalOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
