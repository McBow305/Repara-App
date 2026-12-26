import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense, lazy } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { ServiceGig, User, Order } from '../services/types';
import { MapPin, Star, Verified, CheckCircle, Clock, X, Settings, Navigation, LocateFixed } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SmartDiagnoseSearch } from '../components/SmartDiagnoseSearch';
import { GoldenTick, GoldenTickBadge } from '../components/GoldenTick';
import { getLocalizedGig, needsServerTranslation, translateCategory } from '../services/gigTranslator';
import { CAMEROON_REGIONS } from '../services/cameroonRegions';
import {
  formatApproxDistance,
  getApproxDistanceKm,
  resolveLocationCoords,
  resolveNearestCityLabel,
  type LatLng,
} from '../utils/distance';
import { useNavigate } from 'react-router-dom';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';
import { useDebouncedValue, usePageVisible } from '../utils/usePerformance';
import { OptimizedImage } from '../components/OptimizedImage';
import { MarketplaceGridSkeleton } from '../components/Skeletons';
import {
  AnimatedCounter,
  SpotlightCard,
  SpringButton,
  SPRING_SNAPPY,
} from '../components/MotionPrimitives';

const RatingModal = lazy(() =>
  import('../components/RatingModal').then((m) => ({ default: m.RatingModal }))
);
const ActivityLogModal = lazy(() =>
  import('../components/ActivityLogModal').then((m) => ({ default: m.ActivityLogModal }))
);
const ServiceReviewsDisplay = lazy(() =>
  import('../components/ServiceReviewsDisplay').then((m) => ({ default: m.ServiceReviewsDisplay }))
);
const ProfileModal = lazy(() =>
  import('../components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);

interface GigCardProps {
  gig: ServiceGig;
  seller?: Partial<User>;
  locale: 'en' | 'fr';
  distanceLabel?: string | null;
  isExpanded?: boolean;
  onExpand: (gigId: string) => void;
  onSelectSeller: (sellerId: string) => void;
}

const GigCard = React.memo(({ gig, seller, locale, distanceLabel, isExpanded, onExpand, onSelectSeller }: GigCardProps) => {
  const localized = getLocalizedGig(gig, locale);
  const sellerName = seller?.username || seller?.companyName || 'Repara Pro';
  return (
    <SpotlightCard
      layout
      layoutId={`buyer-gig-card-${gig.id}`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: isExpanded ? 0.35 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92 }}
      whileHover={{ y: -4 }}
      transition={SPRING_SNAPPY}
      spotlightColor="rgba(255, 215, 0, 0.14)"
      spotlightSize={240}
      className="bg-white rounded-2xl border border-coffee/10 hover:shadow-[0_12px_40px_rgba(75,48,39,0.12)] transition-shadow group flex flex-col cursor-pointer"
      onClick={() => onExpand(gig.id)}
    >
      <div className="relative h-48 overflow-hidden bg-coffee/5">
        <OptimizedImage
          src={gig.mediaUrl}
          alt={localized.title}
          fallbackName={localized.title}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-coffee flex items-center gap-1 shadow-sm tabular-nums">
          {gig.price.toLocaleString()} FCFA
        </div>
      </div>
      <div className="p-5 flex-1 flex flex-col relative z-20">
        <div
          onClick={(e) => {
            e.stopPropagation();
            onSelectSeller(gig.sellerId);
          }}
          className="flex items-center gap-3 mb-3 cursor-pointer group/seller"
          title={locale === 'en' ? 'View specialist profile & reviews' : 'Voir le profil & les avis du spécialiste'}
        >
          <div className="relative">
            <OptimizedImage
              src={seller?.profilePic}
              fallbackName={sellerName}
              alt={sellerName}
              className="w-8 h-8 rounded-full object-cover group-hover/seller:ring-2 group-hover/seller:ring-gold transition-all"
              width={32}
              height={32}
            />
            {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && (
              <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                <GoldenTick size={14} />
              </span>
            )}
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-coffee group-hover/seller:text-gold transition-colors flex items-center gap-1">
              {sellerName}
              {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && <GoldenTick size={13} />}
            </p>
            <p className="text-xs text-coffee/60 flex items-center gap-1">
              <MapPin size={10} /> {seller?.hqLocation || 'Douala'}
            </p>
          </div>
        </div>

        <h4 className="font-medium text-coffee mb-2 line-clamp-2">
          {localized.title}
          {distanceLabel && (
            <span className="ml-1 text-coffee/65 font-normal text-sm tabular-nums whitespace-nowrap">
              ({distanceLabel})
            </span>
          )}
        </h4>

        <div className="mt-auto pt-4 border-t border-coffee/5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-gold">
              <Star size={14} className="fill-gold" />
              <span className="text-sm font-bold text-coffee tabular-nums">4.8</span>
              <span className="text-xs text-coffee/50 tabular-nums">(42)</span>
            </div>
            <span className="font-bold text-coffee tabular-nums">{gig.price.toLocaleString()} FCFA</span>
          </div>
          <SpringButton
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectSeller(gig.sellerId);
            }}
            className="w-full py-3 bg-gold text-coffee-dark font-bold text-sm rounded-xl hover:bg-yellow-400 shadow-[0_0_15px_rgba(255,215,0,0.3)] transition-colors cursor-pointer"
          >
            {locale === 'en' ? 'Hire Now' : 'Engager maintenant'}
          </SpringButton>
        </div>
      </div>
    </SpotlightCard>
  );
});

export const BuyerHome = () => {
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const navigate = useNavigate();
  const [gigs, setGigs] = useState<ServiceGig[]>(() => backend.getSsrInitialGigs());
  const [gigsPage, setGigsPage] = useState(1);
  const [gigsHasMore, setGigsHasMore] = useState(false);
  const [loadingMoreGigs, setLoadingMoreGigs] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(() => backend.getSsrInitialGigs().length === 0);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null);
  
  const [activityOrderId, setActivityOrderId] = useState<string | null>(null);
  const activeActivityOrder = useMemo(
    () => (activityOrderId ? orders.find(o => o.id === activityOrderId) || null : null),
    [orders, activityOrderId]
  );
  
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const [expandedGigId, setExpandedGigId] = useState<string | null>(null);

  useEffect(() => {
    if (!expandedGigId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpandedGigId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expandedGigId]);

  // Modals for confirmation to avoid blocked window.confirm
  const [hireConfirmGig, setHireConfirmGig] = useState<ServiceGig | null>(null);
  const [completeOrderConfirm, setCompleteOrderConfirm] = useState<string | null>(null);
  const [authConfirmOpen, setAuthConfirmOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);
  const [searchCategory, setSearchCategory] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);

  // Verified-buyer-only approximate distance state
  const isVerifiedBuyer = Boolean(
    user && (user.isVerified || user.verificationLabel === 'verified')
  );
  const [buyerGpsCoords, setBuyerGpsCoords] = useState<LatLng | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [sortByNearest, setSortByNearest] = useState(false);

  useEffect(() => {
    if (!isVerifiedBuyer) {
      setBuyerGpsCoords(null);
      setGpsError(null);
      setSortByNearest(false);
    }
  }, [isVerifiedBuyer]);

  const buyerLocationRef = useMemo<LatLng | null>(() => {
    if (!isVerifiedBuyer) return null;
    if (buyerGpsCoords) return buyerGpsCoords;
    return resolveLocationCoords(user?.hqLocation);
  }, [isVerifiedBuyer, buyerGpsCoords, user?.hqLocation]);

  const buyerReferenceLabel = useMemo<string | null>(() => {
    if (!isVerifiedBuyer) return null;
    if (buyerGpsCoords) {
      return (
        resolveNearestCityLabel(buyerGpsCoords) ||
        (locale === 'en' ? 'Current GPS' : 'GPS actuel')
      );
    }
    return resolveLocationCoords(user?.hqLocation)?.label || null;
  }, [isVerifiedBuyer, buyerGpsCoords, user?.hqLocation, locale]);

  const handleToggleGpsLocation = useCallback(() => {
    if (!isVerifiedBuyer) return;
    if (buyerGpsCoords) {
      setBuyerGpsCoords(null);
      setGpsError(null);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        locale === 'en'
          ? 'Location is not supported by this browser.'
          : 'La géolocalisation n’est pas prise en charge par ce navigateur.'
      );
      return;
    }
    setLocatingGps(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBuyerGpsCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
        setSortByNearest(true);
        setLocatingGps(false);
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            locale === 'en'
              ? 'Location access denied. Using your saved profile area if set.'
              : 'Accès à la position refusé. Utilisation de votre ville enregistrée.'
          );
        } else {
          setGpsError(
            locale === 'en'
              ? 'Could not detect your location right now.'
              : 'Impossible de détecter votre position pour le moment.'
          );
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }, [isVerifiedBuyer, buyerGpsCoords, locale]);
  
  const [animatingGig, setAnimatingGig] = useState<ServiceGig | null>(null);
  const [animationTarget, setAnimationTarget] = useState({ x: 0, y: 0, w: 0, h: 0 });

  const [hireError, setHireError] = useState('');
  const hireSpam = useSpamGuard({ minDwellMs: 300, cooldownMs: 1200 });
  const isVisible = usePageVisible();

  const usersById = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  const getSellerInfo = useCallback((sellerId: string, joinedSeller?: ServiceGig['seller']) => {
    if (user && user.id === sellerId) return user;
    return joinedSeller || usersById.get(sellerId);
  }, [user, usersById]);

  const getGigDistanceInfo = useCallback(
    (gig: ServiceGig): { km: number | null; label: string | null } => {
      if (!isVerifiedBuyer || !buyerLocationRef) return { km: null, label: null };
      const seller = getSellerInfo(gig.sellerId, gig.seller);
      const km = getApproxDistanceKm(buyerLocationRef, seller?.hqLocation);
      return { km, label: formatApproxDistance(km) };
    },
    [isVerifiedBuyer, buyerLocationRef, getSellerInfo]
  );

  const fetchMarketplace = useCallback(async () => {
    try {
      const [gRes, uRes, oRes] = await Promise.all([
        backend.getGigsPage(1, 24),
        backend.getUsersPage(1, 50),
        user ? backend.getOrdersPage(user.id, 1, 25) : Promise.resolve(null),
      ]);
      setGigs(gRes.items);
      setGigsPage(1);
      setGigsHasMore(gRes.hasMore);
      setUsers(uRes.items);
      if (oRes && user) {
        setOrders(oRes.items.filter(x => x.buyerId === user.id));
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchMarketplace();
  }, [fetchMarketplace]);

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
      .catch(() => {
        // Translation unavailable cleanly falls back to available fields
      });

    return () => {
      cancelled = true;
    };
  }, [gigs, locale]);

  const mergeBuyerOrderUpdate = useCallback(
    (incoming: Partial<Order> & { id: string }) => {
      if (!user) return;
      if (incoming.buyerId && incoming.buyerId !== user.id) return;
      setOrders((prev) => {
        const idx = prev.findIndex((o) => o.id === incoming.id);
        if (idx === -1) {
          if (incoming.buyerId !== user.id) return prev;
          return [incoming as Order, ...prev];
        }
        const existing = prev[idx];
        const next = [...prev];
        next[idx] = {
          ...existing,
          ...incoming,
          gigTitleEn: incoming.gigTitleEn || existing.gigTitleEn,
          gigTitleFr: incoming.gigTitleFr || existing.gigTitleFr,
          gigMediaUrl: incoming.gigMediaUrl || existing.gigMediaUrl,
          acceptedAt: incoming.acceptedAt || existing.acceptedAt,
          deliveredAt: incoming.deliveredAt || existing.deliveredAt,
          completedAt: incoming.completedAt || existing.completedAt,
        };
        return next;
      });
    },
    [user]
  );

  // Instant real-time order stage updates via Server-Sent Events + same-tab events
  useEffect(() => {
    if (!user) return;

    const refreshOrders = async () => {
      try {
        const oRes = await backend.getOrdersPage(user.id, 1, 25);
        setOrders(oRes.items.filter(x => x.buyerId === user.id));
      } catch {
        // ignore transient refresh failure
      }
    };

    const unsubscribe = backend.subscribeToOrderUpdates(
      ({ order }) => mergeBuyerOrderUpdate(order),
      () => {
        void refreshOrders();
      }
    );

    const onLocalOrderUpdate = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail.id === 'string') {
        mergeBuyerOrderUpdate(detail);
      }
    };

    window.addEventListener('repara_orders_updated', onLocalOrderUpdate);
    return () => {
      unsubscribe();
      window.removeEventListener('repara_orders_updated', onLocalOrderUpdate);
    };
  }, [user, mergeBuyerOrderUpdate]);

  useEffect(() => {
    if (!isVisible) return;
    const interval = setInterval(async () => {
      try {
        const [uRes, oRes] = await Promise.all([
          backend.getUsersPage(1, 50),
          user ? backend.getOrdersPage(user.id, 1, 25) : Promise.resolve(null),
        ]);
        setUsers(uRes.items);
        if (oRes && user) {
          const filtered = oRes.items.filter(x => x.buyerId === user.id);
          setOrders(filtered);
        }
      } catch {
        // ignore
      }
    }, 30000);

    const onProfileChanged = async () => {
      try {
        const uRes = await backend.getUsersPage(1, 50);
        setUsers(uRes.items);
      } catch {}
    };

    const onGigsChanged = async () => {
      try {
        const gRes = await backend.getGigsPage(1, 24);
        setGigs(gRes.items);
        setGigsPage(1);
        setGigsHasMore(gRes.hasMore);
      } catch {}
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
  }, [user, isVisible]);

  const handleLoadMoreGigs = async () => {
    if (loadingMoreGigs || !gigsHasMore) return;
    setLoadingMoreGigs(true);
    try {
      const nextPage = gigsPage + 1;
      const gRes = await backend.getGigsPage(nextPage, 24);
      setGigs((prev) => [...prev, ...gRes.items]);
      setGigsPage(nextPage);
      setGigsHasMore(gRes.hasMore);
    } finally {
      setLoadingMoreGigs(false);
    }
  };

  const handleWorkCompleted = (orderId: string) => {
    setCompleteOrderConfirm(orderId);
  };

  const executeWorkCompleted = async () => {
    if (!completeOrderConfirm) return;
    const targetId = completeOrderConfirm;
    const prevOrders = orders;
    const optimisticCompletedAt = new Date().toISOString();
    // Optimistic UI update before server responds
    setOrders(prev => prev.map(o => o.id === targetId ? { ...o, status: 'completed', isBuyerConfirmed: true, completedAt: optimisticCompletedAt } : o));
    setCompleteOrderConfirm(null);
    setRatingOrderId(targetId);
    setRatingModalOpen(true);

    try {
      const updated = await backend.updateOrderStatus(targetId, { status: 'completed', isBuyerConfirmed: true });
      mergeBuyerOrderUpdate(updated);
    } catch {
      setOrders(prevOrders);
    }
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
    if (!gig || !user) return;

    const spamCheck = hireSpam.validateBeforeSubmit([gig.title_en], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setHireError(spamCheck.reason);
      return;
    }
    
    setHireConfirmGig(null);
    const optimisticOrderId = `temp_${Date.now()}`;
    const expectedDelivery = new Date();
    expectedDelivery.setDate(expectedDelivery.getDate() + 2);

    const optimisticOrder: Order = {
      id: optimisticOrderId,
      buyerId: user.id,
      sellerId: gig.sellerId,
      gigId: gig.id,
      gigTitleEn: gig.title_en,
      gigTitleFr: gig.title_fr,
      gigMediaUrl: gig.mediaUrl,
      status: 'pending',
      expectedDeliveryTime: expectedDelivery.toISOString(),
      createdAt: new Date().toISOString(),
      isBuyerConfirmed: false,
      price: gig.price,
    };

    // Optimistic UI insertion immediately before server confirmation
    setOrders(prev => [optimisticOrder, ...prev]);

    const ordersEl = document.getElementById('my-orders-table');
    if (ordersEl) {
      const rect = ordersEl.getBoundingClientRect();
      setAnimationTarget({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
    } else {
      setAnimationTarget({ x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0 });
    }
    
    setAnimatingGig(gig);
    setSelectedSellerId(null);

    try {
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

      setOrders(prev => prev.map(o => (o.id === optimisticOrderId ? newOrder : o)));
      const buyerName = user.username || user.companyName;

      void backend.triggerNotification(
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
    } catch (err: any) {
      setOrders(prev => prev.filter(o => o.id !== optimisticOrderId));
      setHireError(err?.message || 'Unable to place order');
    } finally {
      setTimeout(() => setAnimatingGig(null), 900);
    }
  };

  const toggleCategory = useCallback((cat: string) => {
    setSelectedCategories(prev => 
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  }, []);

  const handleSearch = useCallback((query: string, aiCategory?: string) => {
    setSearchQuery(query.toLowerCase());
    if (aiCategory !== undefined) setSearchCategory(aiCategory.toLowerCase());
  }, []);

  const filteredAndSortedGigs = useMemo(() => {
    return gigs.filter(gig => {
      const seller = getSellerInfo(gig.sellerId, gig.seller);
      if (verifiedOnly && !seller?.isVerified) return false;

      if (selectedCategories.length > 0) {
        const gigCatRaw = gig.category_en || gig.category_fr || '';
        const canonicalGigCat = translateCategory(gigCatRaw, 'en');
        const matchesSelected = selectedCategories.some(
          (sel) =>
            sel.toLowerCase() === gigCatRaw.toLowerCase() ||
            translateCategory(sel, 'en') === canonicalGigCat
        );
        if (!matchesSelected) return false;
      }

      const q = debouncedSearchQuery.toLowerCase();
      if (q) {
        const matchesTitle =
          gig.title_en.toLowerCase().includes(q) ||
          gig.title_fr.toLowerCase().includes(q) ||
          (gig.description_en || '').toLowerCase().includes(q) ||
          (gig.description_fr || '').toLowerCase().includes(q);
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
      if (isVerifiedBuyer && buyerLocationRef && sortByNearest) {
        const distA = getApproxDistanceKm(
          buyerLocationRef,
          getSellerInfo(a.sellerId, a.seller)?.hqLocation
        );
        const distB = getApproxDistanceKm(
          buyerLocationRef,
          getSellerInfo(b.sellerId, b.seller)?.hqLocation
        );
        const hasA = distA !== null;
        const hasB = distB !== null;
        if (hasA && hasB && Math.abs(distA - distB) > 0.5) return distA - distB;
        if (hasA && !hasB) return -1;
        if (!hasA && hasB) return 1;
      }
      const sellerA = getSellerInfo(a.sellerId, a.seller);
      const sellerB = getSellerInfo(b.sellerId, b.seller);
      const isVerifiedA = Boolean(sellerA?.isVerified || sellerA?.verificationLabel === 'verified');
      const isVerifiedB = Boolean(sellerB?.isVerified || sellerB?.verificationLabel === 'verified');
      if (isVerifiedA && !isVerifiedB) return -1;
      if (!isVerifiedA && isVerifiedB) return 1;
      return 0;
    });
  }, [
    gigs,
    getSellerInfo,
    verifiedOnly,
    selectedCategories,
    selectedRegion,
    debouncedSearchQuery,
    searchCategory,
    isVerifiedBuyer,
    buyerLocationRef,
    sortByNearest,
  ]);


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
                <OptimizedImage
                  src={user.profilePic}
                  fallbackName={user.username}
                  alt="Avatar"
                  className="w-full h-full rounded-full object-cover"
                  width={44}
                  height={44}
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
           <h3 className="font-display font-bold text-lg mb-4 flex items-center justify-between gap-2">
             <span className="flex items-center gap-2">
               <Clock size={18} /> {locale === 'en' ? 'My Orders' : 'Mes Commandes'}
             </span>
             <AnimatedCounter value={orders.length} className="text-sm font-bold text-coffee/60" />
           </h3>
           {orders.length === 0 && (
             <p className="text-sm text-coffee/50">
               {locale === 'en' ? 'No active orders.' : 'Aucune commande active.'}
             </p>
           )}
           <div className="space-y-4">
             {orders.map(order => {
               const orderTitle =
                 (locale === 'en' ? order.gigTitleEn : order.gigTitleFr) ||
                 order.gigTitleEn ||
                 order.gigTitleFr;
               const stageRank =
                 order.status === 'completed'
                   ? 4
                   : order.status === 'delivered'
                   ? 3
                   : order.status === 'ongoing'
                   ? 2
                   : 1;
               const statusBadge =
                 order.status === 'completed'
                   ? {
                       label: locale === 'en' ? 'Completed' : 'Terminée',
                       cls: 'bg-coffee text-cream border border-coffee',
                     }
                   : order.status === 'delivered'
                   ? {
                       label: locale === 'en' ? 'Delivered' : 'Livrée',
                       cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
                     }
                   : order.status === 'ongoing'
                   ? {
                       label: locale === 'en' ? 'Accepted' : 'Acceptée',
                       cls: 'bg-gold/20 text-coffee-dark border border-gold/60',
                     }
                   : {
                       label: locale === 'en' ? 'Pending' : 'En attente',
                       cls: 'bg-cream text-coffee/80 border border-coffee/20',
                     };
               return (
               <div key={order.id} className="border border-coffee/10 rounded-xl p-3 text-sm relative group cursor-pointer hover:bg-cream-alt transition-colors" onClick={() => setActivityOrderId(order.id)}>
                  <h4 className="font-bold text-coffee mb-0.5">
                    {locale === 'en' ? 'Order' : 'Commande'} #{order.id.slice(0,5)}
                  </h4>
                  {orderTitle && (
                    <p className="text-xs text-coffee/70 truncate mb-2">{orderTitle}</p>
                  )}
                  <div className="flex justify-between items-center mb-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${statusBadge.cls}`}>
                      {statusBadge.label}
                    </span>
                    <span className="text-xs text-coffee/55 font-medium group-hover:text-coffee transition-colors">
                      {locale === 'en' ? 'Progress' : 'Suivi'} &rarr;
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mb-3" aria-label={`Stage ${stageRank} of 4`}>
                    {[1, 2, 3, 4].map((stepNum) => (
                      <div
                        key={stepNum}
                        className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                          stepNum <= stageRank
                            ? order.status === 'completed'
                              ? 'bg-coffee'
                              : 'bg-gold'
                            : 'bg-coffee/10'
                        }`}
                      />
                    ))}
                  </div>
                  {order.status !== 'completed' && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleWorkCompleted(order.id); }}
                      className={`w-full py-1.5 rounded-lg font-medium transition-colors shadow-sm relative z-10 cursor-pointer ${
                        order.status === 'delivered'
                          ? 'bg-gold text-coffee-dark hover:bg-yellow-400 font-bold'
                          : 'bg-coffee text-white hover:bg-espresso'
                      }`}
                    >
                      {locale === 'en' ? 'Work Completed' : 'Travail Terminé'}
                    </button>
                  )}
               </div>
             );})}
           </div>
        </div>
      </aside>

      {/* Main Grid */}
      <div className="flex-1">
        
        {/* Search Hero Area with Mouse Spotlight */}
        <SpotlightCard
          spotlightColor="rgba(255, 215, 0, 0.14)"
          spotlightSize={380}
          className="bg-coffee-dark text-cream rounded-2xl sm:rounded-3xl p-4 sm:p-8 mb-6 sm:mb-8 shadow-xl"
        >
          <div className="absolute top-0 right-0 w-64 h-64 bg-gold/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2 pointer-events-none"></div>
          <div className="relative z-20 max-w-xl">
             <h2 className="text-xl sm:text-3xl font-display font-bold mb-2 sm:mb-3 text-cream">
               {locale === 'en' ? 'Find the right specialist for your problem.' : 'Trouvez le bon spécialiste pour votre problème.'}
             </h2>
             <p className="text-cream/80 text-xs sm:text-base mb-4 sm:mb-6">
               {locale === 'en' ? 'AI-powered match-making for blue-collar services in Cameroon.' : 'Mise en relation intelligente pour les services techniques au Cameroun.'}
             </p>
             <div className="bg-white rounded-xl shadow-lg">
                <SmartDiagnoseSearch onSearch={handleSearch} />
             </div>
          </div>
        </SpotlightCard>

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
        {loading ? (
          <MarketplaceGridSkeleton count={6} />
        ) : filteredAndSortedGigs.length === 0 ? (
          <div className="py-12 text-center text-coffee/50 bg-white rounded-2xl border border-coffee/10">
            {locale === 'en' ? 'No specialists found. Try another search.' : 'Aucun spécialiste trouvé. Essayez une autre recherche.'}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
              <p className="text-xs sm:text-sm font-medium text-coffee/65">
                <AnimatedCounter value={filteredAndSortedGigs.length} className="font-bold text-coffee" />{' '}
                {locale === 'en'
                  ? filteredAndSortedGigs.length === 1 ? 'service available' : 'services available'
                  : filteredAndSortedGigs.length === 1 ? 'service disponible' : 'services disponibles'}
              </p>

              {isVerifiedBuyer && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {buyerReferenceLabel && (
                    <span className="inline-flex items-center gap-1 text-coffee/70 font-medium px-2.5 py-1 rounded-full bg-white border border-coffee/10">
                      <MapPin size={12} className="text-gold shrink-0" />
                      {locale === 'en' ? `Near ${buyerReferenceLabel}` : `Près de ${buyerReferenceLabel}`}
                    </span>
                  )}
                  {buyerLocationRef && (
                    <button
                      type="button"
                      onClick={() => setSortByNearest((prev) => !prev)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold transition-colors cursor-pointer border ${
                        sortByNearest
                          ? 'bg-coffee text-cream border-coffee'
                          : 'bg-white text-coffee/80 border-coffee/15 hover:bg-coffee/5'
                      }`}
                    >
                      <Navigation size={11} />
                      {locale === 'en' ? 'Nearest' : 'Plus proches'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleGpsLocation}
                    disabled={locatingGps}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold transition-colors cursor-pointer border disabled:opacity-60 ${
                      buyerGpsCoords
                        ? 'bg-gold text-coffee-dark border-gold'
                        : 'bg-white text-coffee/80 border-coffee/15 hover:bg-coffee/5'
                    }`}
                    title={
                      buyerGpsCoords
                        ? locale === 'en'
                          ? 'Switch back to profile location'
                          : 'Revenir à la ville du profil'
                        : locale === 'en'
                        ? 'Use live GPS for closer distance estimates'
                        : 'Utiliser le GPS pour une distance plus précise'
                    }
                  >
                    <LocateFixed size={12} className={locatingGps ? 'animate-pulse' : ''} />
                    {locatingGps
                      ? locale === 'en'
                        ? 'Locating...'
                        : 'Localisation...'
                      : buyerGpsCoords
                      ? locale === 'en'
                        ? 'GPS On'
                        : 'GPS Actif'
                      : locale === 'en'
                      ? 'Use GPS'
                      : 'Utiliser GPS'}
                  </button>
                  {!buyerLocationRef && (
                    <button
                      type="button"
                      onClick={() => setProfileModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-cream-alt text-coffee border border-coffee/15 hover:bg-cream cursor-pointer"
                    >
                      {locale === 'en' ? 'Set city' : 'Définir ville'}
                    </button>
                  )}
                </div>
              )}
            </div>
            {isVerifiedBuyer && gpsError && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3">
                {gpsError}
              </p>
            )}
            <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              <AnimatePresence mode="popLayout">
                {filteredAndSortedGigs.map(gig => (
                  <GigCard
                    key={gig.id}
                    gig={gig}
                    seller={getSellerInfo(gig.sellerId, gig.seller)}
                    locale={locale as 'en' | 'fr'}
                    distanceLabel={getGigDistanceInfo(gig).label}
                    isExpanded={expandedGigId === gig.id}
                    onExpand={setExpandedGigId}
                    onSelectSeller={setSelectedSellerId}
                  />
                ))}
              </AnimatePresence>
            </motion.div>
            {gigsHasMore && (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={handleLoadMoreGigs}
                  disabled={loadingMoreGigs}
                  className="px-6 py-3 bg-white hover:bg-cream text-coffee border border-coffee/15 font-bold text-sm rounded-xl shadow-sm transition-colors disabled:opacity-50"
                >
                  {loadingMoreGigs
                    ? locale === 'en' ? 'Loading more services...' : 'Chargement...'
                    : locale === 'en' ? 'Load More Specialists' : 'Charger plus de services'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Expanding Service Card Overlay (grows from exact card slot) */}
      <AnimatePresence>
        {expandedGigId && (() => {
          const expandedGig = gigs.find(g => g.id === expandedGigId);
          if (!expandedGig) return null;
          const localized = getLocalizedGig(expandedGig, locale);
          const seller = getSellerInfo(expandedGig.sellerId, expandedGig.seller);
          const sellerName = seller?.username || seller?.companyName || 'Repara Pro';
          return (
            <motion.div
              key="expanded-gig-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setExpandedGigId(null)}
              className="fixed inset-0 z-50 bg-coffee-dark/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
            >
              <motion.div
                layoutId={`buyer-gig-card-${expandedGig.id}`}
                transition={SPRING_SNAPPY}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl overflow-hidden shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-coffee/10"
              >
                <div className="relative h-56 sm:h-72 bg-coffee/5 shrink-0">
                  <OptimizedImage
                    src={expandedGig.mediaUrl}
                    alt={localized.title}
                    fallbackName={localized.title}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setExpandedGigId(null)}
                    aria-label={locale === 'en' ? 'Close preview' : 'Fermer'}
                    className="absolute top-3 right-3 p-2 rounded-full bg-coffee-dark/70 hover:bg-coffee-dark text-cream transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                  <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-sm px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold text-coffee shadow-md">
                    <AnimatedCounter value={expandedGig.price} suffix=" FCFA" />
                  </div>
                </div>

                <div className="p-5 sm:p-7 overflow-y-auto flex-1 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div
                      onClick={() => {
                        setExpandedGigId(null);
                        setSelectedSellerId(expandedGig.sellerId);
                      }}
                      className="flex items-center gap-3 cursor-pointer group"
                    >
                      <OptimizedImage
                        src={seller?.profilePic}
                        fallbackName={sellerName}
                        alt={sellerName}
                        className="w-11 h-11 rounded-full object-cover ring-2 ring-cream-alt group-hover:ring-gold transition-all"
                        width={44}
                        height={44}
                      />
                      <div>
                        <p className="font-bold text-coffee flex items-center gap-1.5 group-hover:text-gold transition-colors">
                          {sellerName}
                          {Boolean(seller?.isVerified || seller?.verificationLabel === 'verified') && (
                            <GoldenTick size={15} />
                          )}
                        </p>
                        <p className="text-xs text-coffee/60 flex items-center gap-1">
                          <MapPin size={11} /> {seller?.hqLocation || 'Douala'} · {localized.category}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 text-gold">
                      <Star size={15} className="fill-gold" />
                      <span className="text-sm font-bold text-coffee tabular-nums">4.8</span>
                      <span className="text-xs text-coffee/50 tabular-nums">(42)</span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-display font-bold text-coffee mb-2">
                      {localized.title}
                      {(() => {
                        const dist = getGigDistanceInfo(expandedGig).label;
                        return dist ? (
                          <span className="ml-1.5 text-base sm:text-lg font-normal text-coffee/65 tabular-nums whitespace-nowrap">
                            ({dist})
                          </span>
                        ) : null;
                      })()}
                    </h3>
                    <p className="text-sm text-coffee/75 leading-relaxed whitespace-pre-line">
                      {localized.description ||
                        (locale === 'en'
                          ? 'Professional service delivered directly on Repara with direct P2P agreement.'
                          : 'Service professionnel livré directement sur Repara avec accord direct P2P.')}
                    </p>
                  </div>

                  <div className="mt-auto pt-4 border-t border-coffee/10 flex flex-col sm:flex-row gap-3">
                    <SpringButton
                      type="button"
                      onClick={() => {
                        setExpandedGigId(null);
                        setSelectedSellerId(expandedGig.sellerId);
                      }}
                      className="flex-1 py-3 px-4 bg-cream-alt hover:bg-cream border border-coffee/15 text-coffee font-bold text-sm rounded-xl transition-colors cursor-pointer"
                    >
                      {locale === 'en' ? 'View Full Profile & Reviews' : 'Voir le profil & avis'}
                    </SpringButton>
                    <SpringButton
                      type="button"
                      onClick={() => {
                        const target = expandedGig;
                        setExpandedGigId(null);
                        handleHireService(target);
                      }}
                      className="flex-1 py-3 px-4 bg-gold hover:bg-yellow-400 text-coffee-dark font-bold text-sm rounded-xl shadow-[0_0_16px_rgba(255,215,0,0.3)] transition-colors cursor-pointer"
                    >
                      {locale === 'en' ? 'Hire Now' : 'Engager maintenant'}
                    </SpringButton>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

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
                <OptimizedImage
                  src="https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&fm=webp&q=78&w=1000"
                  alt="Cover"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-coffee-dark/90 via-coffee-dark/40 to-transparent"></div>
              </div>

              <div className="p-4 sm:p-8 overflow-y-auto w-full relative">
                 <div className="-mt-14 sm:-mt-20 flex flex-col items-start mb-6 sm:mb-8 relative z-10">
                   <div className="relative mb-3 sm:mb-4">
                     <OptimizedImage
                       src={seller?.profilePic}
                       fallbackName={seller?.username || seller?.companyName || 'Specialist'}
                       alt="Seller"
                       className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-cream shadow-md"
                       width={96}
                       height={96}
                     />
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
                        <OptimizedImage src={gig.mediaUrl} fallbackName={getLocalizedGig(gig, locale).title} alt={getLocalizedGig(gig, locale).title} className="w-full sm:w-48 h-32 object-cover shrink-0" />
                        <div className="p-5 flex flex-col flex-1 justify-between">
                            <div>
                              <div className="flex justify-between items-start mb-2">
                                <h4 className="font-bold text-coffee text-lg leading-tight line-clamp-2">
                                  {getLocalizedGig(gig, locale).title}
                                  {(() => {
                                    const dist = getGigDistanceInfo(gig).label;
                                    return dist ? (
                                      <span className="ml-1.5 text-sm font-normal text-coffee/65 tabular-nums whitespace-nowrap">
                                        ({dist})
                                      </span>
                                    ) : null;
                                  })()}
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
                   <Suspense fallback={null}>
                     <ServiceReviewsDisplay
                       providerId={selectedSellerId}
                       providerName={seller?.username || seller?.companyName || 'Specialist'}
                       providerPic={seller?.profilePic}
                     />
                   </Suspense>
                 </div>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
      </AnimatePresence>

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

      {/* Modals */}
      {activeActivityOrder && (
        <Suspense fallback={null}>
          <ActivityLogModal 
            order={activeActivityOrder} 
            onClose={() => setActivityOrderId(null)} 
          />
        </Suspense>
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
                ? `Request to hire for "${getLocalizedGig(hireConfirmGig, locale).title}" (${hireConfirmGig.price.toLocaleString()} FCFA). The specialist will receive your handshake request.` 
                : `Demander à engager pour "${getLocalizedGig(hireConfirmGig, locale).title}" (${hireConfirmGig.price.toLocaleString()} FCFA). Le prestataire recevra votre demande.`}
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
                <p className="font-bold text-coffee text-xl mb-2">{getLocalizedGig(animatingGig, locale).title}</p>
                <div className="w-16 h-1 bg-gold/50 rounded-full"></div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {profileModalOpen && (
        <Suspense fallback={null}>
          <ProfileModal onClose={() => setProfileModalOpen(false)} />
        </Suspense>
      )}
    </motion.div>
  );
};
