import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense, lazy } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { Order, ServiceGig } from '../services/types';
import { Plus, Edit2, Trash2, Clock, CheckCircle, TrendingUp, FileDown, Share2, Settings, RefreshCw, GripVertical, Check, X } from 'lucide-react';
import { GoldenTick, GoldenTickBadge, GoldenTickCelebrationBanner } from '../components/GoldenTick';
import { motion, AnimatePresence } from 'motion/react';
import { usePageVisible } from '../utils/usePerformance';
import { OptimizedImage } from '../components/OptimizedImage';
import { DashboardSkeleton } from '../components/Skeletons';
import { getLocalizedGig, needsServerTranslation, translateTextToLocale } from '../services/gigTranslator';
import {
  AnimatedCounter,
  ExpandableButton,
  MagneticButton,
  MorphIcon,
  SpotlightCard,
  SpringButton,
  SPRING_SNAPPY,
  UndoToast,
} from '../components/MotionPrimitives';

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

  const gigOrderStorageKey = user ? `repara_gig_order_${user.id}` : '';

  const applySavedGigOrder = useCallback((list: ServiceGig[]) => {
    if (!gigOrderStorageKey) return list;
    try {
      const raw = localStorage.getItem(gigOrderStorageKey);
      if (!raw) return list;
      const savedIds: string[] = JSON.parse(raw);
      const rank = new Map(savedIds.map((id, idx) => [id, idx]));
      return [...list].sort((a, b) => {
        const ra = rank.has(a.id) ? (rank.get(a.id) as number) : Number.MAX_SAFE_INTEGER;
        const rb = rank.has(b.id) ? (rank.get(b.id) as number) : Number.MAX_SAFE_INTEGER;
        return ra - rb;
      });
    } catch {
      return list;
    }
  }, [gigOrderStorageKey]);

  const fetchData = useCallback(async () => {
    if (!user) return;
    try {
      const [gRes, oRes, s] = await Promise.all([
        backend.getGigsPage(1, 30, { sellerId: user.id }),
        backend.getOrdersPage(user.id, 1, 25),
        backend.getSellerStats(user.id),
      ]);
      const ownGigs = gRes.items.filter(x => x.sellerId === user.id);
      setGigs(applySavedGigOrder(ownGigs));
      setOrders(oRes.items.filter(x => x.sellerId === user.id));
      setOrdersPage(1);
      setOrdersHasMore(oRes.hasMore);
      setStats(s);
    } finally {
      setLoading(false);
    }
  }, [user, applySavedGigOrder]);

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
    if (!user) return;
    const mergeSellerOrder = (incoming: any) => {
      if (!incoming || typeof incoming.id !== 'string') return;
      if (incoming.sellerId && incoming.sellerId !== user.id) return;
      setOrders((prev) => {
        const idx = prev.findIndex((o) => o.id === incoming.id);
        if (idx === -1) {
          if (incoming.sellerId !== user.id) return prev;
          return [incoming, ...prev];
        }
        const existing = prev[idx];
        const next = [...prev];
        next[idx] = {
          ...existing,
          ...incoming,
          gigTitleEn: incoming.gigTitleEn || existing.gigTitleEn,
          gigTitleFr: incoming.gigTitleFr || existing.gigTitleFr,
          gigMediaUrl: incoming.gigMediaUrl || existing.gigMediaUrl,
        };
        return next;
      });
    };

    const unsubscribe = backend.subscribeToOrderUpdates(
      ({ order }) => mergeSellerOrder(order),
      () => {
        void fetchData();
      }
    );

    const onLocalOrderUpdate = (e: Event) => {
      mergeSellerOrder((e as CustomEvent).detail);
    };
    window.addEventListener('repara_orders_updated', onLocalOrderUpdate);

    return () => {
      unsubscribe();
      window.removeEventListener('repara_orders_updated', onLocalOrderUpdate);
    };
  }, [user, fetchData]);

  useEffect(() => {
    if (!user || !isVisible) return;
    const interval = setInterval(async () => {
      const oRes = await backend.getOrdersPage(user.id, 1, 25);
      const filtered = oRes.items.filter(x => x.sellerId === user.id);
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
  const [copiedGigId, setCopiedGigId] = useState<string | null>(null);
  const [expandedGigId, setExpandedGigId] = useState<string | null>(null);
  const [draggingGigId, setDraggingGigId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ gig: ServiceGig; index: number; token: number } | null>(null);
  const deleteTimerRef = useRef<number | null>(null);
  const pendingDeleteRef = useRef<{ gig: ServiceGig; index: number } | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const persistGigOrder = useCallback((list: ServiceGig[]) => {
    if (!gigOrderStorageKey) return;
    try {
      localStorage.setItem(gigOrderStorageKey, JSON.stringify(list.map(g => g.id)));
    } catch {
      // ignore quota errors
    }
  }, [gigOrderStorageKey]);

  // Flush any pending server deletion cleanly on unmount
  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
      }
      const pending = pendingDeleteRef.current;
      if (pending) {
        pendingDeleteRef.current = null;
        void backend.deleteGig(pending.gig.id);
      }
    };
  }, []);

  useEffect(() => {
    if (!expandedGigId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedGigId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedGigId]);

  // 2D pointer drag-and-drop: sibling cards spring out of the way in real time while dragging
  useEffect(() => {
    if (!draggingGigId) return;

    const handlePointerMove = (e: PointerEvent) => {
      let targetId: string | null = null;
      for (const [id, el] of cardRefs.current.entries()) {
        if (id === draggingGigId) continue;
        const rect = el.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          targetId = id;
          break;
        }
      }
      if (!targetId) return;
      setGigs((prev) => {
        const fromIdx = prev.findIndex(g => g.id === draggingGigId);
        const toIdx = prev.findIndex(g => g.id === targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        persistGigOrder(next);
        return next;
      });
    };

    const handlePointerUp = () => {
      setDraggingGigId(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [draggingGigId, persistGigOrder]);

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
    setCopiedGigId(gig.id);
    setCopyToast(true);
    setTimeout(() => {
      setCopyToast(false);
      setCopiedGigId((curr) => (curr === gig.id ? null : curr));
    }, 2500);
  };

  const commitPendingDelete = useCallback(async () => {
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    pendingDeleteRef.current = null;
    setPendingDelete(null);
    try {
      await backend.deleteGig(pending.gig.id);
    } catch {
      // Restore to exact original spot if server rejects deletion
      setGigs((prev) => {
        if (prev.some(g => g.id === pending.gig.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(pending.index, next.length), 0, pending.gig);
        return next;
      });
    }
  }, []);

  const handleDeleteGig = (gigId: string) => {
    const index = gigs.findIndex(g => g.id === gigId);
    const gig = gigs[index];
    if (!gig) return;

    // If another delete is already waiting, commit it immediately before starting the new undo window
    if (pendingDeleteRef.current) {
      void commitPendingDelete();
    }

    setExpandedGigId((curr) => (curr === gigId ? null : curr));
    setGigs((prev) => prev.filter(g => g.id !== gigId));
    pendingDeleteRef.current = { gig, index };
    setPendingDelete({ gig, index, token: Date.now() });

    deleteTimerRef.current = window.setTimeout(() => {
      void commitPendingDelete();
    }, 6000);
  };

  const handleUndoDelete = () => {
    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    const pending = pendingDeleteRef.current;
    pendingDeleteRef.current = null;
    setPendingDelete(null);
    if (!pending) return;

    // Animate the deleted gig right back into its exact original index
    setGigs((prev) => {
      if (prev.some(g => g.id === pending.gig.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(pending.index, next.length), 0, pending.gig);
      persistGigOrder(next);
      return next;
    });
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

      {/* Stats Row with Mouse Spotlight & Animated Number Counters */}
      <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.08 } } }} className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        
        <SpotlightCard
          variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0 } }}
          spotlightColor="rgba(75, 48, 39, 0.09)"
          spotlightSize={220}
          className="bg-white rounded-2xl p-6 shadow-sm border border-coffee/10 flex items-center gap-4 hover:shadow-md transition-shadow"
        >
           <div className="w-14 h-14 rounded-full border-4 border-coffee flex items-center justify-center text-lg font-bold text-coffee shrink-0 relative z-20">
             <AnimatedCounter value={stats.responseRate} suffix="%" />
           </div>
           <div className="relative z-20">
             <p className="text-coffee/60 text-sm font-medium">{t('stats.response')}</p>
             <p className="text-xs text-coffee/40 mt-1">Last 60 days</p>
           </div>
        </SpotlightCard>
        
        <SpotlightCard
          variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0 } }}
          spotlightColor="rgba(255, 215, 0, 0.16)"
          spotlightSize={220}
          className="bg-white rounded-2xl p-6 shadow-sm border border-coffee/10 flex items-center gap-4 hover:shadow-md transition-shadow"
        >
           <div className={`w-14 h-14 rounded-full border-4 flex items-center justify-center text-lg font-bold shrink-0 relative z-20 ${stats.deliveredOnTime >= 80 ? 'border-gold text-coffee' : 'border-red-400 text-red-600'}`}>
             <AnimatedCounter value={stats.deliveredOnTime} suffix="%" />
           </div>
           <div className="relative z-20">
             <p className="text-coffee/60 text-sm font-medium">{t('stats.time')}</p>
             <p className="text-xs text-coffee/40 mt-1">Last 60 days</p>
           </div>
        </SpotlightCard>

        <SpotlightCard
          variants={{ hidden: { opacity: 0, y: 18 }, visible: { opacity: 1, y: 0 } }}
          spotlightColor="rgba(255, 215, 0, 0.16)"
          spotlightSize={240}
          className="bg-coffee-dark rounded-2xl p-6 shadow-sm border border-cream/20 text-cream flex items-center gap-4 hover:shadow-md transition-shadow"
        >
           <div className="w-14 h-14 rounded-full bg-coffee flex items-center justify-center text-gold shrink-0 relative z-20">
             <TrendingUp size={24} />
           </div>
           <div className="relative z-20">
             <p className="text-cream/60 text-sm font-medium">{locale === 'en' ? 'Active Orders' : 'Commandes Actives'}</p>
             <p className="text-2xl font-bold mt-1">
               <AnimatedCounter value={activeOrders.length} />
             </p>
           </div>
        </SpotlightCard>
      </motion.div>

      {/* Gigs Management */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-2xl font-display font-bold text-coffee">
            {locale === 'en' ? 'My Gigs' : 'Mes Services'}
          </h3>
          {gigs.length > 1 && (
            <p className="text-xs text-coffee/55 mt-0.5">
              {locale === 'en'
                ? 'Drag the grip handle to reorder your gigs. Click any card to expand.'
                : 'Glissez la poignée pour réorganiser vos services. Cliquez pour agrandir.'}
            </p>
          )}
        </div>
        <MagneticButton
          type="button"
          onClick={() => { setEditingGig(null); setCreateGigOpen(true); }}
          className="bg-coffee text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-coffee-dark shadow-sm transition-colors w-full sm:w-auto cursor-pointer"
        >
          <Plus size={16} strokeWidth={2.5} />
          {locale === 'en' ? 'Create New Gig' : 'Créer un nouveau service'}
        </MagneticButton>
      </div>

      <motion.div layout className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="col-span-full py-12 text-center border-2 border-dashed border-coffee/20 rounded-2xl"
          >
             <p className="text-coffee/60">{locale === 'en' ? 'You have no active gigs.' : 'Vous n\'avez aucun service actif.'}</p>
          </motion.div>
        ) : (
          <AnimatePresence mode="popLayout">
            {gigs.map(gig => {
              const localizedGig = getLocalizedGig(gig, locale);
              const isDragging = draggingGigId === gig.id;
              return (
                <SpotlightCard
                  key={gig.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(gig.id, el);
                    else cardRefs.current.delete(gig.id);
                  }}
                  layout
                  layoutId={`seller-gig-card-${gig.id}`}
                  initial={{ opacity: 0, scale: 0.9, y: 12 }}
                  animate={{
                    opacity: isDragging ? 0.96 : 1,
                    scale: isDragging ? 1.04 : 1,
                    y: 0,
                    zIndex: isDragging ? 40 : 1,
                  }}
                  exit={{ opacity: 0, scale: 0.78, y: -14 }}
                  whileHover={isDragging ? undefined : { y: -4 }}
                  transition={SPRING_SNAPPY}
                  spotlightColor="rgba(255, 215, 0, 0.14)"
                  spotlightSize={230}
                  onClick={() => {
                    if (!draggingGigId) setExpandedGigId(gig.id);
                  }}
                  className={`bg-white rounded-2xl border select-none cursor-pointer group ${
                    isDragging
                      ? 'border-gold shadow-2xl ring-2 ring-gold/40 cursor-grabbing'
                      : 'border-coffee/10 shadow-sm hover:shadow-md'
                  }`}
                >
                  {/* Drag Handle */}
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDraggingGigId(gig.id);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={locale === 'en' ? 'Drag to reorder gig' : 'Glisser pour réorganiser'}
                    title={locale === 'en' ? 'Drag to reorder' : 'Glisser pour réorganiser'}
                    className="absolute top-2.5 left-2.5 z-20 p-1.5 rounded-lg bg-white/90 hover:bg-white text-coffee/70 hover:text-coffee shadow-sm cursor-grab active:cursor-grabbing touch-none"
                  >
                    <GripVertical size={15} />
                  </button>

                  {/* Expandable Action Buttons with Morphing Share->Check Icon */}
                  <div
                    className="absolute top-2.5 right-2.5 flex gap-1 z-20"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ExpandableButton
                      icon={
                        <MorphIcon
                          active={copiedGigId === gig.id}
                          defaultIcon={<Share2 size={13} />}
                          activeIcon={<Check size={13} className="text-green-600" />}
                        />
                      }
                      label={copiedGigId === gig.id ? (locale === 'en' ? 'Copied' : 'Copié') : (locale === 'en' ? 'Share' : 'Partager')}
                      onClick={() => handleShareGig(gig)}
                      className="p-2 bg-white/95 rounded-full shadow-sm text-coffee hover:bg-cream text-[11px] font-bold"
                    />
                    <ExpandableButton
                      icon={<Edit2 size={13} />}
                      label={locale === 'en' ? 'Edit' : 'Modifier'}
                      onClick={() => { setEditingGig(gig); setCreateGigOpen(true); }}
                      className="p-2 bg-white/95 rounded-full shadow-sm text-coffee hover:bg-cream text-[11px] font-bold"
                    />
                    <ExpandableButton
                      icon={<Trash2 size={13} />}
                      label={locale === 'en' ? 'Delete' : 'Supprimer'}
                      onClick={() => handleDeleteGig(gig.id)}
                      className="p-2 bg-red-500 rounded-full shadow-sm text-white hover:bg-red-600 text-[11px] font-bold"
                    />
                  </div>

                  <OptimizedImage
                    src={gig.mediaUrl}
                    fallbackName={localizedGig.title}
                    alt={localizedGig.title}
                    className="w-full h-40 object-cover transform group-hover:scale-105 transition-transform duration-500 pointer-events-none"
                  />
                  <div className="p-4 relative z-20 bg-white">
                    <h4 className="font-medium text-coffee mb-2 line-clamp-1">{localizedGig.title}</h4>
                    <p className="font-bold text-coffee tabular-nums">{gig.price.toLocaleString()} FCFA</p>
                  </div>
                </SpotlightCard>
              );
            })}
          </AnimatePresence>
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
                      {order.status === 'pending' && (
                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={async () => {
                            const prevOrders = orders;
                            setOrders(orders.map(o => o.id === order.id ? { ...o, status: 'ongoing', acceptedAt: new Date().toISOString() } : o));
                            try {
                              const updated = await backend.updateOrderStatus(order.id, { status: 'ongoing' });
                              setOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...updated } : o));
                            } catch {
                              setOrders(prevOrders);
                            }
                          }}
                          className="flex-1 md:flex-none bg-coffee text-cream hover:bg-espresso px-5 py-2 rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                        >
                          <CheckCircle size={16} strokeWidth={2.5} />
                          {locale === 'en' ? 'Accept' : 'Accepter'}
                        </motion.button>
                      )}
                      {order.status === 'ongoing' || order.status === 'pending' ? (
                        <motion.button 
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={async () => {
                            const prevOrders = orders;
                            setOrders(orders.map(o => o.id === order.id ? { ...o, status: 'delivered', deliveredAt: new Date().toISOString() } : o));
                            setRatingOrderId(order.id);
                            setRatingModalOpen(true);
                            try {
                              const updated = await backend.updateOrderStatus(order.id, { status: 'delivered' });
                              setOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...updated } : o));
                            } catch {
                              setOrders(prevOrders);
                              setRatingModalOpen(false);
                              setRatingOrderId(null);
                            }
                          }}
                          className="flex-1 md:flex-none bg-gold text-coffee hover:bg-gold/80 px-6 py-2 rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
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
      
      {/* Expanded Seller Gig Preview Overlay */}
      <AnimatePresence>
        {expandedGigId && (() => {
          const gig = gigs.find(g => g.id === expandedGigId);
          if (!gig) return null;
          const localizedGig = getLocalizedGig(gig, locale);
          return (
            <motion.div
              key="seller-expanded-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setExpandedGigId(null)}
              className="fixed inset-0 z-50 bg-coffee-dark/70 backdrop-blur-sm flex items-center justify-center p-4"
            >
              <motion.div
                layoutId={`seller-gig-card-${gig.id}`}
                transition={SPRING_SNAPPY}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl overflow-hidden shadow-2xl w-full max-w-xl border border-coffee/10"
              >
                <div className="relative h-56 sm:h-64 bg-coffee/5">
                  <OptimizedImage
                    src={gig.mediaUrl}
                    fallbackName={localizedGig.title}
                    alt={localizedGig.title}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedGigId(null)}
                    aria-label="Close"
                    className="absolute top-3 right-3 p-2 rounded-full bg-coffee-dark/70 hover:bg-coffee-dark text-cream cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-coffee/55 mb-1">{localizedGig.category}</p>
                      <h4 className="text-xl font-display font-bold text-coffee">{localizedGig.title}</h4>
                    </div>
                    <p className="text-lg font-bold text-coffee shrink-0 tabular-nums">
                      {gig.price.toLocaleString()} FCFA
                    </p>
                  </div>
                  <p className="text-sm text-coffee/75 leading-relaxed whitespace-pre-line">
                    {localizedGig.description || (locale === 'en' ? 'No description provided yet.' : 'Aucune description.')}
                  </p>
                  <div className="flex gap-2 pt-3 border-t border-coffee/10">
                    <SpringButton
                      type="button"
                      onClick={() => handleShareGig(gig)}
                      className="flex-1 py-2.5 bg-cream-alt hover:bg-cream text-coffee font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <MorphIcon
                        active={copiedGigId === gig.id}
                        defaultIcon={<Share2 size={14} />}
                        activeIcon={<Check size={14} className="text-green-600" />}
                      />
                      {copiedGigId === gig.id ? (locale === 'en' ? 'Copied' : 'Copié') : (locale === 'en' ? 'Share' : 'Partager')}
                    </SpringButton>
                    <SpringButton
                      type="button"
                      onClick={() => {
                        setExpandedGigId(null);
                        setEditingGig(gig);
                        setCreateGigOpen(true);
                      }}
                      className="flex-1 py-2.5 bg-coffee hover:bg-coffee-dark text-cream font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 size={14} />
                      {locale === 'en' ? 'Edit' : 'Modifier'}
                    </SpringButton>
                    <SpringButton
                      type="button"
                      onClick={() => handleDeleteGig(gig.id)}
                      className="flex-1 py-2.5 bg-red-500 hover:bg-red-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={14} />
                      {locale === 'en' ? 'Delete' : 'Supprimer'}
                    </SpringButton>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {copyToast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={SPRING_SNAPPY}
            className="fixed bottom-6 right-6 z-50 bg-coffee-dark text-cream border border-gold/40 px-4 py-2.5 rounded-xl shadow-xl text-xs font-bold flex items-center gap-2"
          >
            <CheckCircle size={16} className="text-gold" />
            <span>{locale === 'en' ? 'Gig link copied to clipboard!' : 'Lien du service copié dans le presse-papiers !'}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Animated Undo Delete Toast */}
      <UndoToast
        visible={Boolean(pendingDelete)}
        toastKey={pendingDelete?.token}
        message={
          pendingDelete
            ? locale === 'en'
              ? `Deleted "${getLocalizedGig(pendingDelete.gig, locale).title}"`
              : `"${getLocalizedGig(pendingDelete.gig, locale).title}" supprimé`
            : ''
        }
        undoLabel={locale === 'en' ? 'Undo' : 'Annuler'}
        onUndo={handleUndoDelete}
        onDismiss={() => {
          void commitPendingDelete();
        }}
      />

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
