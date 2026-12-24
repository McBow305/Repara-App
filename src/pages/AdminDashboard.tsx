import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { User, ServiceGig } from '../services/types';
import { backend } from '../services/backend';
import { Check, X, ShieldAlert, FileText, Trash2, Ban, Download, ArrowUpDown, ArrowUp, Verified, Layers, Eye, Activity, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoldenTick, GoldenTickBadge } from '../components/GoldenTick';
import { usePageSeo } from '../utils/seo';
import { safeMediaSrc } from '../utils/urlSafety';
import { OptimizedImage } from '../components/OptimizedImage';
import { AdminTableSkeleton } from '../components/Skeletons';
import { useDebouncedValue } from '../utils/usePerformance';
import { getLocalizedGig, needsServerTranslation } from '../services/gigTranslator';
import {
  AnimatedCounter,
  DirectionalSlide,
  SlidingTabs,
  SPRING_SNAPPY,
  UndoToast,
} from '../components/MotionPrimitives';

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '').replace(/"/g, '""');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized}"`;
}

export const AdminDashboard = () => {
  usePageSeo({
    title: 'Admin Master Console — Repara',
    description: 'Protected Repara administration console for platform security, account verification, and service oversight.',
    canonicalPath: '/admin',
    noindex: true,
  });

  const { user, logout } = useAuth();
  const { locale, setLocale } = useLanguage();
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [gigs, setGigs] = useState<ServiceGig[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals & Undo Delete
  const [inspectUser, setInspectUser] = useState<User | null>(null);
  const [pendingDeleteGig, setPendingDeleteGig] = useState<{ gig: ServiceGig; index: number; token: number } | null>(null);
  const deleteGigTimerRef = useRef<number | null>(null);
  const pendingDeleteGigRef = useRef<{ gig: ServiceGig; index: number } | null>(null);

  // Tabs & Pagination
  const [mainTab, setMainTab] = useState<'individual' | 'business' | 'gigs' | 'performance'>('individual');
  const [tabDirection, setTabDirection] = useState(1);
  const [activeTab, setActiveTab] = useState<'pending' | 'verified' | 'not verified' | 'all'>('all');
  const [usersPage, setUsersPage] = useState(1);
  const [usersHasMore, setUsersHasMore] = useState(false);
  const [gigsPage, setGigsPage] = useState(1);
  const [gigsHasMore, setGigsHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [perfMetrics, setPerfMetrics] = useState<any | null>(null);
  const [perfRefreshing, setPerfRefreshing] = useState(false);

  const changeMainTab = (next: 'individual' | 'business' | 'gigs' | 'performance') => {
    const order = { individual: 0, business: 1, gigs: 2, performance: 3 };
    setTabDirection(order[next] >= order[mainTab] ? 1 : -1);
    setMainTab(next);
    if (next === 'performance') {
      void refreshPerformanceMetrics();
    }
  };

  // Suspension & Deletion Modals
  const [suspendModalOpen, setSuspendModalOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  
  const [unsuspendTarget, setUnsuspendTarget] = useState<string | null>(null);

  // Search & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 200);
  const [sortField, setSortField] = useState<'name' | 'dateJoined' | 'verificationStatus' | 'suspensionState'>('dateJoined');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [gigSortField, setGigSortField] = useState<'title' | 'price' | 'createdAt'>('createdAt');
  const [gigSortOrder, setGigSortOrder] = useState<'asc' | 'desc'>('desc');

  // Flush pending gig delete on unmount
  useEffect(() => {
    return () => {
      if (deleteGigTimerRef.current !== null) {
        window.clearTimeout(deleteGigTimerRef.current);
      }
      const pending = pendingDeleteGigRef.current;
      if (pending) {
        pendingDeleteGigRef.current = null;
        void backend.deleteGig(pending.gig.id);
      }
    };
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      navigate('/auth');
      return;
    }
    
    const fetchData = async () => {
      try {
        const [uRes, gRes, perf] = await Promise.all([
          backend.getUsersPage(1, 50),
          backend.getAllGigsAdminPage(1, 50),
          backend.getAdminPerformanceMetrics(),
        ]);
        setUsers(uRes.items.filter(u => u.role !== 'admin'));
        setUsersPage(1);
        setUsersHasMore(uRes.hasMore);
        setGigs(gRes.items);
        setGigsPage(1);
        setGigsHasMore(gRes.hasMore);
        setPerfMetrics(perf);
      } catch (err) {
        console.error('Failed to load admin data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [user, navigate]);

  const handleLoadMoreUsers = async () => {
    if (loadingMore || !usersHasMore) return;
    setLoadingMore(true);
    try {
      const next = usersPage + 1;
      const res = await backend.getUsersPage(next, 50);
      setUsers(prev => [...prev, ...res.items.filter(u => u.role !== 'admin')]);
      setUsersPage(next);
      setUsersHasMore(res.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleLoadMoreGigs = async () => {
    if (loadingMore || !gigsHasMore) return;
    setLoadingMore(true);
    try {
      const next = gigsPage + 1;
      const res = await backend.getAllGigsAdminPage(next, 50);
      setGigs(prev => [...prev, ...res.items]);
      setGigsPage(next);
      setGigsHasMore(res.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  const refreshPerformanceMetrics = async () => {
    setPerfRefreshing(true);
    try {
      const perf = await backend.getAdminPerformanceMetrics();
      setPerfMetrics(perf);
    } finally {
      setPerfRefreshing(false);
    }
  };

  const usersById = useMemo(() => {
    const map = new Map<string, User>();
    for (const u of users) map.set(u.id, u);
    return map;
  }, [users]);

  const translatedAttemptedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (gigs.length === 0) return;
    const pending = gigs.filter((g) => {
      if (!needsServerTranslation(g, locale)) return false;
      const attemptKey = `${g.id}:${locale}:${g.title_en}:${g.title_fr}`;
      return !translatedAttemptedRef.current.has(attemptKey);
    });
    if (pending.length === 0) return;

    const batch = pending.slice(0, 20);
    for (const g of batch) {
      translatedAttemptedRef.current.add(`${g.id}:${locale}:${g.title_en}:${g.title_fr}`);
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

  if (!user || user.role !== 'admin') return null;
  if (loading) return <AdminTableSkeleton />;

  const filteredUsers = [...users].filter(u => {
    if (u.role !== mainTab) return false;
    if (activeTab !== 'all' && u.verificationLabel !== activeTab) return false;
    
    if (debouncedSearchQuery) {
      const query = debouncedSearchQuery.toLowerCase();
      const name = (u.role === 'business' ? u.companyName : u.username) || '';
      const displayId = (u.role === 'business' ? u.email : u.phone) || '';
      return name.toLowerCase().includes(query) || displayId.toLowerCase().includes(query);
    }
    
    return true;
  }).sort((a, b) => {
    let comparison = 0;
    
    if (sortField === 'name') {
      const nameA = (a.role === 'business' ? a.companyName : a.username) || '';
      const nameB = (b.role === 'business' ? b.companyName : b.username) || '';
      comparison = nameA.localeCompare(nameB);
    } else if (sortField === 'dateJoined') {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      comparison = dateA - dateB;
    } else if (sortField === 'verificationStatus') {
      const values = { 'verified': 3, 'pending': 2, 'not verified': 1 };
      comparison = (values[a.verificationLabel] || 0) - (values[b.verificationLabel] || 0);
    } else if (sortField === 'suspensionState') {
      const aVal = a.isSuspended ? 1 : 0;
      const bVal = b.isSuspended ? 1 : 0;
      comparison = aVal - bVal;
    }
    
    return sortOrder === 'desc' ? -comparison : comparison;
  });

  const filteredGigs = [...gigs].filter(g => {
    if (!debouncedSearchQuery) return true;
    const q = debouncedSearchQuery.toLowerCase();
    const title = (g.title_en + ' ' + g.title_fr).toLowerCase();
    const desc = (g.description_en + ' ' + g.description_fr).toLowerCase();
    const cat = (g.category_en + ' ' + g.category_fr).toLowerCase();
    const seller = usersById.get(g.sellerId) || g.seller;
    const sellerName = (seller?.username || seller?.companyName || '').toLowerCase();
    return title.includes(q) || desc.includes(q) || cat.includes(q) || sellerName.includes(q);
  }).sort((a, b) => {
    let comparison = 0;
    if (gigSortField === 'title') {
      comparison = getLocalizedGig(a, locale).title.localeCompare(getLocalizedGig(b, locale).title);
    } else if (gigSortField === 'price') {
      comparison = (a.price || 0) - (b.price || 0);
    } else {
      const da = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const db = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      comparison = da - db;
    }
    return gigSortOrder === 'desc' ? -comparison : comparison;
  });

  const pendingIndividualCount = users.filter(u => u.role === 'individual' && u.verificationLabel === 'pending').length;
  const pendingBusinessCount = users.filter(u => u.role === 'business' && u.verificationLabel === 'pending').length;

  const handleDownloadCSV = () => {
    const headers = ['ID', 'Role', 'Name', 'Contact', 'Verification Status', 'Suspended', 'Date Joined'];
    const rows = filteredUsers.map(u => [
      csvSafeCell(u.id),
      csvSafeCell(u.role),
      csvSafeCell(u.role === 'business' ? u.companyName : u.username),
      csvSafeCell(u.role === 'business' ? u.email : u.phone),
      csvSafeCell(u.verificationLabel),
      csvSafeCell(u.isSuspended ? 'Yes' : 'No'),
      csvSafeCell(u.createdAt || '')
    ]);
    
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `repara_users_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleVerify = async (userId: string, targetStatus: 'verified' | 'not verified' | 'rejected') => {
    const isApproved = targetStatus === 'verified';
    const prevUsers = users;
    const prevInspect = inspectUser;
    const applyPatch = (u: User): User =>
      u.id === userId
        ? { ...u, verificationLabel: targetStatus, isVerified: isApproved, selfieVideo: isApproved ? '' : u.selfieVideo }
        : u;

    // Optimistic update before server responds
    setUsers(prev => prev.map(applyPatch));
    if (inspectUser?.id === userId) {
      setInspectUser(prev => (prev ? applyPatch(prev) : null));
    }

    try {
      await backend.verifyUser(userId, targetStatus);
    } catch (err) {
      console.error('Verification failed, rolling back:', err);
      setUsers(prevUsers);
      setInspectUser(prevInspect);
    }
  };

  const handleSuspend = async (userId: string, currentSuspendedState: boolean) => {
    if (currentSuspendedState) {
      setUnsuspendTarget(userId);
    } else {
      setSuspendReason('');
      setSuspendTarget(userId);
      setSuspendModalOpen(true);
    }
  };

  const confirmSuspend = async () => {
    if (suspendTarget && suspendReason.trim() !== "") {
      const targetId = suspendTarget;
      const reasonText = suspendReason;
      const prevUsers = users;
      const prevInspect = inspectUser;

      setUsers(prev => prev.map(u => u.id === targetId ? { ...u, isSuspended: true, suspensionReason: reasonText } : u));
      if (inspectUser?.id === targetId) {
        setInspectUser(prev => prev ? { ...prev, isSuspended: true, suspensionReason: reasonText } : null);
      }
      setSuspendModalOpen(false);
      setSuspendTarget(null);

      try {
        await backend.suspendUser(targetId, reasonText);
      } catch (err) {
        console.error('Suspend failed, rolling back:', err);
        setUsers(prevUsers);
        setInspectUser(prevInspect);
      }
    }
  };

  const confirmUnsuspend = async () => {
    if (unsuspendTarget) {
      const targetId = unsuspendTarget;
      const prevUsers = users;
      const prevInspect = inspectUser;

      setUsers(prev => prev.map(u => u.id === targetId ? { ...u, isSuspended: false, suspensionReason: undefined } : u));
      if (inspectUser?.id === targetId) {
        setInspectUser(prev => prev ? { ...prev, isSuspended: false, suspensionReason: undefined } : null);
      }
      setUnsuspendTarget(null);

      try {
        await backend.unsuspendUser(targetId);
      } catch (err) {
        console.error('Unsuspend failed, rolling back:', err);
        setUsers(prevUsers);
        setInspectUser(prevInspect);
      }
    }
  };

  const handleDelete = async (userId: string) => {
    setDeleteTarget(userId);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      const targetId = deleteTarget;
      const prevUsers = users;
      const prevGigs = gigs;
      const prevInspect = inspectUser;

      setUsers(prev => prev.filter(u => u.id !== targetId));
      setGigs(prev => prev.filter(g => g.sellerId !== targetId));
      if (inspectUser?.id === targetId) {
        setInspectUser(null);
      }
      setDeleteModalOpen(false);
      setDeleteTarget(null);

      try {
        await backend.deleteUser(targetId);
      } catch (err) {
        console.error('Delete user failed, rolling back:', err);
        setUsers(prevUsers);
        setGigs(prevGigs);
        setInspectUser(prevInspect);
      }
    }
  };

  const commitPendingGigDelete = async () => {
    if (deleteGigTimerRef.current !== null) {
      window.clearTimeout(deleteGigTimerRef.current);
      deleteGigTimerRef.current = null;
    }
    const pending = pendingDeleteGigRef.current;
    if (!pending) return;
    pendingDeleteGigRef.current = null;
    setPendingDeleteGig(null);
    try {
      await backend.deleteGig(pending.gig.id);
    } catch (err) {
      console.error('Delete gig failed, rolling back:', err);
      setGigs(prev => {
        if (prev.some(g => g.id === pending.gig.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(pending.index, next.length), 0, pending.gig);
        return next;
      });
    }
  };

  const triggerDeleteGigWithUndo = (target: ServiceGig) => {
    const index = gigs.findIndex(g => g.id === target.id);
    if (index === -1) return;
    if (pendingDeleteGigRef.current) {
      void commitPendingGigDelete();
    }
    setGigs(prev => prev.filter(g => g.id !== target.id));
    pendingDeleteGigRef.current = { gig: target, index };
    setPendingDeleteGig({ gig: target, index, token: Date.now() });
    deleteGigTimerRef.current = window.setTimeout(() => {
      void commitPendingGigDelete();
    }, 6000);
  };

  const handleUndoDeleteGig = () => {
    if (deleteGigTimerRef.current !== null) {
      window.clearTimeout(deleteGigTimerRef.current);
      deleteGigTimerRef.current = null;
    }
    const pending = pendingDeleteGigRef.current;
    pendingDeleteGigRef.current = null;
    setPendingDeleteGig(null);
    if (!pending) return;
    setGigs(prev => {
      if (prev.some(g => g.id === pending.gig.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(pending.index, next.length), 0, pending.gig);
      return next;
    });
  };

  const toggleUserSort = (field: 'name' | 'dateJoined' | 'verificationStatus' | 'suspensionState') => {
    if (sortField === field) {
      setSortOrder(s => s === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder(field === 'name' ? 'asc' : 'desc');
    }
  };

  const toggleGigSort = (field: 'title' | 'price' | 'createdAt') => {
    if (gigSortField === field) {
      setGigSortOrder(s => s === 'asc' ? 'desc' : 'asc');
    } else {
      setGigSortField(field);
      setGigSortOrder(field === 'title' ? 'asc' : 'desc');
    }
  };

  const renderSortIcon = (active: boolean, order: 'asc' | 'desc') => (
    <motion.span
      animate={{ rotate: active ? (order === 'asc' ? 0 : 180) : 0, opacity: active ? 1 : 0.45 }}
      transition={SPRING_SNAPPY}
      className="inline-flex items-center"
    >
      {active ? <ArrowUp size={13} className="text-gold" /> : <ArrowUpDown size={13} />}
    </motion.span>
  );

  const getLabelColor = (label: string) => {
    if (label === 'verified') return 'text-gold bg-gold/15 border border-gold/40';
    if (label === 'pending') return 'text-amber-400 bg-amber-400/10 border border-amber-400/30';
    return 'text-red-400 bg-red-400/10 border border-red-400/30';
  };

  return (
    <div className="min-h-screen bg-coffee-dark text-cream p-3 sm:p-4 md:p-8 overflow-x-hidden w-full max-w-[100vw]">
      <div className="max-w-7xl mx-auto flex flex-col gap-4 sm:gap-6">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-cream/10 pb-4 sm:pb-6">
          <div className="flex items-center gap-3 sm:gap-4">
             <div className="w-10 h-10 sm:w-12 sm:h-12 bg-espresso rounded-xl flex items-center justify-center border border-gold shadow-[0_0_15px_rgba(255,215,0,0.2)] shrink-0">
               <ShieldAlert className="text-gold" size={20} />
             </div>
             <div>
               <h1 className="text-xl sm:text-2xl font-display font-bold flex items-center gap-2 flex-wrap">
                 OCTOPUS INC ADMIN
                 <span className="text-[10px] sm:text-xs bg-gold/20 text-gold px-2 py-0.5 rounded font-mono border border-gold/30">Master Console</span>
               </h1>
               <p className="text-xs sm:text-sm text-cream/60">Platform Security, Verification Gateway & Gig Governance</p>
             </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => setLocale(locale === 'en' ? 'fr' : 'en')}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 border border-cream/20 rounded-lg hover:bg-white/5 transition-colors text-xs font-bold text-gold"
              aria-label="Toggle language"
            >
              {locale.toUpperCase()}
            </button>
            {(mainTab === 'individual' || mainTab === 'business') && (
              <button 
                onClick={handleDownloadCSV}
                className="px-3 sm:px-4 py-1.5 sm:py-2 border border-gold text-gold rounded-lg hover:bg-gold hover:text-coffee-dark transition-colors text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 font-bold"
                aria-label="Export users to CSV"
              >
                <Download size={14} /> Export CSV
              </button>
            )}
            <button 
              onClick={logout}
              className="px-3 sm:px-4 py-1.5 sm:py-2 border border-cream/20 rounded-lg hover:bg-white/5 transition-colors text-xs sm:text-sm"
              aria-label="Log out of admin console"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Top-Level Sliding Tabs */}
        <SlidingTabs<'individual' | 'business' | 'gigs' | 'performance'>
          layoutId="adminMainTabHighlight"
          value={mainTab}
          onChange={changeMainTab}
          items={[
            {
              value: 'individual',
              label: <span>Individuals</span>,
              badge: pendingIndividualCount > 0 ? (
                <span className="bg-gold text-coffee-dark text-[10px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 rounded-full">
                  <AnimatedCounter value={pendingIndividualCount} />
                </span>
              ) : undefined,
            },
            {
              value: 'business',
              label: <span>Businesses</span>,
              badge: pendingBusinessCount > 0 ? (
                <span className="bg-gold text-coffee-dark text-[10px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 rounded-full">
                  <AnimatedCounter value={pendingBusinessCount} />
                </span>
              ) : undefined,
            },
            {
              value: 'gigs',
              label: (
                <>
                  <Layers size={15} />
                  <span className="hidden sm:inline">Marketplace</span> Gigs
                </>
              ),
              badge: (
                <span className="bg-white/10 text-cream text-[10px] sm:text-xs font-bold px-1.5 sm:px-2 py-0.5 rounded-full">
                  <AnimatedCounter value={gigs.length} />
                </span>
              ),
            },
            {
              value: 'performance',
              label: (
                <>
                  <Activity size={15} />
                  <span>Perf &amp; RUM</span>
                </>
              ),
            },
          ]}
          containerClassName="gap-1.5 sm:gap-3 border-b border-cream/10 overflow-x-auto scrollbar-none pb-0"
          tabClassName="flex-1 min-w-[96px] py-2.5 sm:py-4 text-xs sm:text-base md:text-lg font-bold rounded-t-xl sm:rounded-t-2xl"
          activeTabClassName="text-gold"
          inactiveTabClassName="text-cream/55 hover:text-cream"
          indicatorClassName="bg-espresso border-b-4 border-gold rounded-t-xl sm:rounded-t-2xl"
        />

        {/* Content Container — Interruptible Directional Slide */}
        <div className="bg-espresso rounded-2xl border border-cream/10 p-3 sm:p-6 shadow-xl overflow-hidden">
          <DirectionalSlide slideKey={mainTab} direction={tabDirection} distance={34}>
          {mainTab !== 'performance' && (
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
            <h2 className="text-lg font-medium flex items-center gap-2">
              {mainTab === 'individual' && 'Individual Specialists & Seekers'}
              {mainTab === 'business' && 'Registered Enterprise Accounts'}
              {mainTab === 'gigs' && 'All Active Marketplace Gigs'}
            </h2>
            
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <input 
                type="text" 
                placeholder={mainTab === 'gigs' ? 'Search by gig title, category, seller...' : 'Search by name, email or phone...'}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="bg-coffee-dark border border-cream/20 rounded-lg px-4 py-2 text-sm text-cream focus:outline-none focus:border-gold placeholder:text-cream/30 min-w-[260px] w-full sm:w-auto"
                aria-label="Filter results"
              />

              {mainTab !== 'gigs' && (
                <SlidingTabs<'all' | 'pending' | 'verified' | 'not verified'>
                  layoutId="adminSubTabHighlight"
                  value={activeTab}
                  onChange={setActiveTab}
                  items={[
                    { value: 'all', label: <>All (<AnimatedCounter value={users.filter(u => u.role === mainTab).length} />)</> },
                    { value: 'pending', label: <>Pending (<AnimatedCounter value={users.filter(u => u.role === mainTab && u.verificationLabel === 'pending').length} />)</> },
                    { value: 'verified', label: <>Verified (<AnimatedCounter value={users.filter(u => u.role === mainTab && u.verificationLabel === 'verified').length} />)</> },
                    { value: 'not verified', label: <>Rejected (<AnimatedCounter value={users.filter(u => u.role === mainTab && u.verificationLabel === 'not verified').length} />)</> },
                  ]}
                  containerClassName="bg-coffee-dark p-1 rounded-lg border border-cream/10 text-sm overflow-x-auto w-full sm:w-auto"
                  tabClassName="px-3 py-1.5 rounded-md text-xs sm:text-sm"
                  activeTabClassName="text-gold font-bold"
                  inactiveTabClassName="text-cream/60 hover:text-cream"
                  indicatorClassName="bg-espresso rounded-md shadow-sm"
                />
              )}
            </div>
          </div>
          )}

          {/* User Table (for Individual & Business) */}
          {(mainTab === 'individual' || mainTab === 'business') && (
            filteredUsers.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-cream/10 rounded-xl text-cream/40">
                No users found for this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-cream/10 text-cream/60 text-xs uppercase tracking-wider">
                      <th 
                        className="pb-4 font-semibold pl-4 cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleUserSort('name')}
                      >
                        <div className="flex items-center gap-1.5">User / Company {renderSortIcon(sortField === 'name', sortOrder)}</div>
                      </th>
                      <th
                        className="pb-4 font-semibold cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleUserSort('verificationStatus')}
                      >
                        <div className="flex items-center gap-1.5">Verification {renderSortIcon(sortField === 'verificationStatus', sortOrder)}</div>
                      </th>
                      <th 
                        className="pb-4 font-semibold cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleUserSort('suspensionState')}
                      >
                        <div className="flex items-center gap-1.5">Account State {renderSortIcon(sortField === 'suspensionState', sortOrder)}</div>
                      </th>
                      <th
                        className="pb-4 font-semibold cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleUserSort('dateJoined')}
                        title="Sort by date joined"
                      >
                        <div className="flex items-center gap-1.5">Profile &amp; KYC {renderSortIcon(sortField === 'dateJoined', sortOrder)}</div>
                      </th>
                      <th className="pb-4 font-semibold text-right pr-4">Admin Controls</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence mode="popLayout">
                    {filteredUsers.map(u => (
                      <motion.tr
                        key={u.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.96 }}
                        transition={SPRING_SNAPPY}
                        className="border-b border-cream/5 hover:bg-white/5 transition-colors"
                      >
                        <td className="py-4 pl-4 flex items-center gap-3">
                           <div className="relative">
                             <OptimizedImage
                               src={u.profilePic}
                               fallbackName={u.username || u.companyName || 'User'}
                               className="w-10 h-10 rounded-full object-cover border border-cream/10"
                               alt={u.username || u.companyName || 'avatar'}
                               width={40}
                               height={40}
                             />
                             {Boolean(u.isVerified || u.verificationLabel === 'verified') && (
                               <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                                 <GoldenTick size={15} />
                               </span>
                             )}
                           </div>
                           <div>
                             <p className="font-bold text-sm text-cream flex items-center gap-1.5 flex-wrap">
                               {u.role === 'business' ? u.companyName : u.username}
                               {Boolean(u.isVerified || u.verificationLabel === 'verified') && (
                                 <GoldenTickBadge size="sm" />
                               )}
                             </p>
                             <p className="text-xs text-cream/50">{u.role === 'business' ? u.email : (u.phone || u.email || 'No contact')}</p>
                           </div>
                        </td>
                        <td className="py-4">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${getLabelColor(u.verificationLabel)}`}>
                            {u.verificationLabel}
                          </span>
                        </td>
                        <td className="py-4">
                          {u.isSuspended ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-orange-400 bg-orange-400/10 border border-orange-400/30">
                              Suspended
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-green-400 bg-green-400/10 border border-green-400/30">
                              Active
                            </span>
                          )}
                        </td>
                        <td className="py-4">
                          <button 
                            onClick={() => setInspectUser(u)}
                            className="flex items-center gap-1.5 text-gold text-xs font-semibold bg-gold/10 hover:bg-gold/20 px-3 py-1.5 rounded-lg border border-gold/30 transition-colors"
                            aria-label={`Inspect profile of ${u.username || u.companyName}`}
                          >
                            <Eye size={14} /> Inspect Profile
                          </button>
                        </td>
                        <td className="py-4 pr-4">
                          <div className="flex items-center justify-end gap-2">
                            {/* Golden Tick Toggle */}
                            {u.isVerified ? (
                              <button 
                                onClick={() => handleVerify(u.id, 'not verified')}
                                className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold transition-colors flex items-center gap-1 border border-red-500/20 cursor-pointer"
                                title="Revoke Golden Tick Verification"
                                aria-label="Revoke Golden Tick"
                              >
                                <X size={14} /> Revoke
                              </button>
                            ) : u.verificationLabel === 'pending' ? (
                              <div className="flex items-center gap-1.5">
                                <button 
                                  onClick={() => handleVerify(u.id, 'verified')}
                                  className="px-3 py-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-coffee-dark rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 shadow-[0_0_12px_rgba(255,215,0,0.35)] cursor-pointer"
                                  title="Approve Golden Tick Verification"
                                  aria-label="Approve Golden Tick"
                                >
                                  <GoldenTick size={14} /> Approve
                                </button>
                                <button 
                                  onClick={() => handleVerify(u.id, 'rejected')}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-bold transition-colors flex items-center gap-1 border border-red-500/20 cursor-pointer"
                                  title="Reject Request"
                                  aria-label="Reject Verification"
                                >
                                  <X size={13} /> Reject
                                </button>
                              </div>
                            ) : (
                              <button 
                                onClick={() => handleVerify(u.id, 'verified')}
                                className="px-3 py-1.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-coffee-dark rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 shadow-[0_0_12px_rgba(255,215,0,0.35)] cursor-pointer"
                                title="Grant Golden Tick Verification"
                                aria-label="Permit Golden Tick"
                              >
                                <GoldenTick size={15} /> Permit Golden Tick
                              </button>
                            )}

                            {/* Suspend / Unsuspend */}
                            {!u.isSuspended ? (
                              <button 
                                onClick={() => handleSuspend(u.id, false)}
                                className="px-3 py-1.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-400 text-xs font-bold transition-colors flex items-center gap-1 border border-orange-500/20"
                                title="Suspend Account"
                                aria-label="Suspend Account"
                              >
                                <Ban size={14} /> Suspend
                              </button>
                            ) : (
                              <button 
                                onClick={() => handleSuspend(u.id, true)}
                                className="px-3 py-1.5 rounded-lg bg-green-500/10 hover:bg-green-500/20 text-green-400 text-xs font-bold transition-colors flex items-center gap-1 border border-green-500/20"
                                title="Unsuspend Account"
                                aria-label="Unsuspend Account"
                              >
                                <Check size={14} /> Unsuspend
                              </button>
                            )}

                            {/* Delete User */}
                            <button 
                              onClick={() => handleDelete(u.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold transition-colors flex items-center gap-1"
                              title="Delete Account & Data"
                              aria-label="Delete Account"
                            >
                              <Trash2 size={14} /> Delete
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                    </AnimatePresence>
                  </tbody>
                </table>
                {usersHasMore && (
                  <div className="pt-4 text-center">
                    <button
                      type="button"
                      onClick={handleLoadMoreUsers}
                      disabled={loadingMore}
                      className="px-5 py-2 rounded-lg border border-gold/40 text-gold text-xs font-bold hover:bg-gold/10 disabled:opacity-50"
                    >
                      {loadingMore ? 'Loading...' : 'Load More Users'}
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {/* Gigs Management Table (for All Marketplace Gigs) */}
          {mainTab === 'gigs' && (
            filteredGigs.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-cream/10 rounded-xl text-cream/40">
                No marketplace gigs found matching search query.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-cream/10 text-cream/60 text-xs uppercase tracking-wider">
                      <th
                        className="pb-4 font-semibold pl-4 cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleGigSort('title')}
                      >
                        <div className="flex items-center gap-1.5">Service Gig {renderSortIcon(gigSortField === 'title', gigSortOrder)}</div>
                      </th>
                      <th className="pb-4 font-semibold">Seller</th>
                      <th className="pb-4 font-semibold">Category</th>
                      <th
                        className="pb-4 font-semibold cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleGigSort('price')}
                      >
                        <div className="flex items-center gap-1.5">Price (FCFA) {renderSortIcon(gigSortField === 'price', gigSortOrder)}</div>
                      </th>
                      <th
                        className="pb-4 font-semibold cursor-pointer hover:text-cream transition-colors select-none"
                        onClick={() => toggleGigSort('createdAt')}
                      >
                        <div className="flex items-center gap-1.5">Date Created {renderSortIcon(gigSortField === 'createdAt', gigSortOrder)}</div>
                      </th>
                      <th className="pb-4 font-semibold text-right pr-4">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence mode="popLayout">
                    {filteredGigs.map(g => {
                      const seller = usersById.get(g.sellerId) || g.seller;
                      const localizedGig = getLocalizedGig(g, locale);
                      return (
                        <motion.tr
                          key={g.id}
                          layout
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -24, scale: 0.96 }}
                          transition={SPRING_SNAPPY}
                          className="border-b border-cream/5 hover:bg-white/5 transition-colors"
                        >
                          <td className="py-4 pl-4 flex items-center gap-3">
                            <div className="w-14 h-10 rounded-lg overflow-hidden bg-black/40 border border-cream/10 shrink-0">
                              {g.mediaType === 'video' ? (
                                <div className="relative w-full h-full bg-coffee flex items-center justify-center">
                                  <OptimizedImage src={g.mediaUrl} fallbackName={localizedGig.title} alt={localizedGig.title} className="w-full h-full object-cover" width={56} height={40} />
                                  <span className="absolute bottom-0.5 right-0.5 bg-black/70 text-[9px] text-white px-1 rounded">VID</span>
                                </div>
                              ) : (
                                <OptimizedImage src={g.mediaUrl} fallbackName={localizedGig.title} alt={localizedGig.title} className="w-full h-full object-cover" width={56} height={40} />
                              )}
                            </div>
                            <div>
                              <p className="font-bold text-sm text-cream line-clamp-1">{localizedGig.title}</p>
                              <p className="text-xs text-cream/50 line-clamp-1">{localizedGig.description}</p>
                            </div>
                          </td>
                          <td className="py-4 text-sm text-cream/80">
                            <div className="flex items-center gap-2">
                              <OptimizedImage
                                src={seller?.profilePic}
                                fallbackName={seller?.username || seller?.companyName || 'Seller'}
                                alt="Seller"
                                className="w-6 h-6 rounded-full object-cover"
                                width={24}
                                height={24}
                              />
                              <span className="font-medium text-xs">{seller?.username || seller?.companyName || g.sellerId}</span>
                              {seller?.isVerified && (
                                <Verified size={13} className="text-gold fill-coffee-dark" />
                              )}
                            </div>
                          </td>
                          <td className="py-4">
                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/10 text-cream/80 border border-cream/10">
                              {localizedGig.category}
                            </span>
                          </td>
                          <td className="py-4 font-bold text-sm text-gold">
                            {g.price.toLocaleString()} FCFA
                          </td>
                          <td className="py-4 text-xs text-cream/50">
                            {g.createdAt ? new Date(g.createdAt).toLocaleDateString() : 'N/A'}
                          </td>
                          <td className="py-4 pr-4 text-right">
                            <button 
                              onClick={() => triggerDeleteGigWithUndo(g)}
                              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                              aria-label={`Delete gig ${localizedGig.title}`}
                            >
                              <Trash2 size={14} /> Delete Gig
                            </button>
                          </td>
                        </motion.tr>
                      );
                    })}
                    </AnimatePresence>
                  </tbody>
                </table>
                {gigsHasMore && (
                  <div className="pt-4 text-center">
                    <button
                      type="button"
                      onClick={handleLoadMoreGigs}
                      disabled={loadingMore}
                      className="px-5 py-2 rounded-lg border border-gold/40 text-gold text-xs font-bold hover:bg-gold/10 disabled:opacity-50"
                    >
                      {loadingMore ? 'Loading...' : 'Load More Gigs'}
                    </button>
                  </div>
                )}
              </div>
            )
          )}

          {/* Performance & Real User Monitoring (RUM) Panel */}
          {mainTab === 'performance' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gold flex items-center gap-2">
                    <Activity size={18} /> Infrastructure, OpenTelemetry &amp; Real User Monitoring (RUM)
                  </h2>
                  <p className="text-xs text-cream/60">
                    Live backend pooling, Redis/LRU cache, background queue, slow trace spans, and Web Vitals telemetry.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={refreshPerformanceMetrics}
                  disabled={perfRefreshing}
                  className="px-3.5 py-2 rounded-lg bg-gold/15 border border-gold/40 text-gold text-xs font-bold hover:bg-gold/25 flex items-center gap-1.5 disabled:opacity-50 self-start"
                >
                  <RefreshCw size={14} className={perfRefreshing ? 'animate-spin' : ''} /> Refresh Telemetry
                </button>
              </div>

              {!perfMetrics ? (
                <div className="py-10 text-center text-cream/50 text-sm">
                  Telemetry unavailable. Ensure the server runtime is active.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-coffee-dark border border-cream/10 rounded-xl p-4">
                      <p className="text-[11px] uppercase tracking-wider text-cream/50 font-bold mb-1">Cluster &amp; Region</p>
                      <p className="text-base font-bold text-cream">pid-{perfMetrics.process?.pid || 'primary'}</p>
                      <p className="text-xs text-cream/60 mt-1">
                        Memory: <AnimatedCounter value={perfMetrics.process?.memoryMb ?? 0} suffix=" MB" /> • Region: {perfMetrics.pool?.serverRegion || 'unknown'}
                      </p>
                      <p className="text-xs text-gold mt-1">
                        DB Region: {perfMetrics.pool?.dbRegion || 'unknown'} ({perfMetrics.pool?.regionAligned ? 'Co-located' : 'Check alignment'})
                      </p>
                    </div>

                    <div className="bg-coffee-dark border border-cream/10 rounded-xl p-4">
                      <p className="text-[11px] uppercase tracking-wider text-cream/50 font-bold mb-1">Cache ({perfMetrics.cache?.backend || 'memory-lru'})</p>
                      <p className="text-base font-bold text-cream">
                        {(perfMetrics.cache?.hits ?? 0) + (perfMetrics.cache?.misses ?? 0) > 0
                          ? <AnimatedCounter value={((perfMetrics.cache?.hits ?? 0) / ((perfMetrics.cache?.hits ?? 0) + (perfMetrics.cache?.misses ?? 0))) * 100} decimals={1} suffix="% Hit Rate" />
                          : 'Warming up'}
                      </p>
                      <p className="text-xs text-cream/60 mt-1">
                        Hits: <AnimatedCounter value={perfMetrics.cache?.hits ?? 0} /> • Misses: <AnimatedCounter value={perfMetrics.cache?.misses ?? 0} />
                      </p>
                      <p className="text-xs text-cream/50 mt-1">
                        Writes: <AnimatedCounter value={perfMetrics.cache?.writes ?? 0} /> • Invalidations: <AnimatedCounter value={perfMetrics.cache?.invalidations ?? 0} />
                      </p>
                    </div>

                    <div className="bg-coffee-dark border border-cream/10 rounded-xl p-4">
                      <p className="text-[11px] uppercase tracking-wider text-cream/50 font-bold mb-1">Background Queue</p>
                      <p className="text-base font-bold text-cream">
                        <AnimatedCounter value={perfMetrics.queue?.completed ?? 0} suffix=" Completed" />
                      </p>
                      <p className="text-xs text-cream/60 mt-1">
                        Pending: <AnimatedCounter value={perfMetrics.queue?.pending ?? 0} /> • Active: <AnimatedCounter value={perfMetrics.queue?.active ?? 0} />
                      </p>
                      <p className="text-xs text-cream/50 mt-1">
                        Avg: <AnimatedCounter value={perfMetrics.queue?.avgDurationMs ?? 0} suffix="ms" /> • Failed: <AnimatedCounter value={perfMetrics.queue?.failed ?? 0} />
                      </p>
                    </div>

                    <div className="bg-coffee-dark border border-cream/10 rounded-xl p-4">
                      <p className="text-[11px] uppercase tracking-wider text-cream/50 font-bold mb-1">DB Connection Pool</p>
                      <p className="text-base font-bold text-cream">
                        Keep-Alive {perfMetrics.pool?.maxSockets ?? 50} max
                      </p>
                      <p className="text-xs text-cream/60 mt-1">
                        Active: {perfMetrics.pool?.activeHttpsSockets ?? 0} • Idle: {perfMetrics.pool?.idleHttpsSockets ?? 0}
                      </p>
                      <p className="text-xs text-cream/50 mt-1">
                        Queries: {perfMetrics.pool?.pooledFetchCalls ?? 0} ({perfMetrics.pool?.hasPoolUrl ? 'Pool URL' : 'Direct HTTP'})
                      </p>
                    </div>
                  </div>

                  {/* Web Vitals RUM Summary */}
                  <div className="bg-coffee-dark border border-cream/10 rounded-xl p-4">
                    <h3 className="text-sm font-bold text-gold mb-3">
                      Real-User Web Vitals (p50 / p75 / p95) • {perfMetrics.rum?.totalBeacons ?? 0} beacons
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {(['LCP', 'INP', 'CLS', 'FCP', 'TTFB'] as const).map((metric) => {
                        const stat = perfMetrics.rum?.metrics?.[metric];
                        const unit = metric === 'CLS' ? '' : 'ms';
                        return (
                          <div key={metric} className="bg-espresso/70 border border-cream/10 rounded-lg p-3">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-gold">{metric}</span>
                              <span className="text-[10px] text-cream/40">n={stat?.count ?? 0}</span>
                            </div>
                            <p className="text-sm font-bold text-cream">
                              p75: {stat?.count ? `${metric === 'CLS' ? stat.p75.toFixed(3) : Math.round(stat.p75)}${unit}` : '—'}
                            </p>
                            <p className="text-[10px] text-cream/50 mt-0.5">
                              p50: {stat?.count ? `${metric === 'CLS' ? stat.p50.toFixed(3) : Math.round(stat.p50)}${unit}` : '—'} • p95: {stat?.count ? `${metric === 'CLS' ? stat.p95.toFixed(3) : Math.round(stat.p95)}${unit}` : '—'}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Slow Backend Traces */}
                  <div className="bg-coffee-dark border border-cream/10 rounded-xl p-4">
                    <h3 className="text-sm font-bold text-gold mb-3">
                      OpenTelemetry Traces (p50: {perfMetrics.telemetry?.p50Ms ?? 0}ms / p95: {perfMetrics.telemetry?.p95Ms ?? 0}ms)
                    </h3>
                    {Array.isArray(perfMetrics.telemetry?.recentSlowSpans) && perfMetrics.telemetry.recentSlowSpans.length > 0 ? (
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {perfMetrics.telemetry.recentSlowSpans.map((tr: any, idx: number) => (
                          <div key={tr.spanId || idx} className="flex items-center justify-between text-xs bg-espresso/60 border border-cream/5 px-3 py-2 rounded-lg">
                            <div className="truncate pr-3">
                              <span className="font-mono text-gold mr-2">{tr.name}</span>
                              <span className="text-cream/50">HTTP {tr.statusCode}</span>
                            </div>
                            <span className="font-mono font-bold text-amber-300 shrink-0">{Math.round(tr.durationMs)}ms</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-cream/40 italic">No slow traces recorded above threshold yet.</p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          </DirectionalSlide>
        </div>

      </div>

      {/* Profile Inspector Modal (Allows admin to view full profile + KYC + their gigs) */}
      {inspectUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-espresso border border-cream/20 w-full max-w-3xl rounded-3xl p-6 md:p-8 shadow-2xl relative max-h-[92vh] overflow-y-auto">
            <button 
              onClick={() => setInspectUser(null)} 
              className="absolute top-6 right-6 p-2 rounded-full bg-white/5 hover:bg-white/10 text-cream/70 hover:text-cream transition-colors"
              aria-label="Close profile inspector"
            >
              <X size={20} />
            </button>

            {/* Profile Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 border-b border-cream/10 pb-6 mb-6">
              <div className="relative">
                <OptimizedImage
                  src={inspectUser.profilePic}
                  fallbackName={inspectUser.username || inspectUser.companyName || 'User'}
                  alt="Avatar"
                  className="w-20 h-20 rounded-full object-cover border-2 border-gold/40 shadow-lg"
                  width={80}
                  height={80}
                />
                {Boolean(inspectUser.isVerified || inspectUser.verificationLabel === 'verified') && (
                  <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                    <GoldenTick size={24} />
                  </span>
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-2xl font-display font-bold text-cream">
                    {inspectUser.role === 'business' ? inspectUser.companyName : inspectUser.username}
                  </h2>
                  {Boolean(inspectUser.isVerified || inspectUser.verificationLabel === 'verified') && (
                    <GoldenTickBadge size="md" />
                  )}
                  <span className="text-xs uppercase bg-white/10 px-2 py-0.5 rounded text-cream/70 font-mono">
                    {inspectUser.role}
                  </span>
                </div>
                <p className="text-sm text-cream/60 mt-1">
                  ID: <span className="font-mono text-cream/80">{inspectUser.id}</span> • Joined: {new Date(inspectUser.createdAt || '').toLocaleDateString()}
                </p>
                <div className="flex items-center gap-4 text-xs text-cream/80 mt-2">
                  <span>Phone: <b>{inspectUser.phone || inspectUser.companyPhone || 'Not set'}</b></span>
                  <span>Email: <b>{inspectUser.email || 'Not set'}</b></span>
                  {inspectUser.hqLocation && <span>HQ: <b>{inspectUser.hqLocation}</b></span>}
                </div>
              </div>
            </div>

            {/* Bio & Skills */}
            <div className="space-y-4 mb-6">
              {inspectUser.bio && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cream/50 mb-1">Biography</h3>
                  <p className="text-sm text-cream/90 bg-white/5 p-3 rounded-xl border border-cream/5 leading-relaxed">
                    {inspectUser.bio}
                  </p>
                </div>
              )}
              {inspectUser.skills && inspectUser.skills.length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cream/50 mb-2">Skills & Specializations</h3>
                  <div className="flex flex-wrap gap-2">
                    {inspectUser.skills.map((s, idx) => (
                      <span key={idx} className="px-3 py-1 bg-gold/10 text-gold border border-gold/20 text-xs font-bold rounded-full">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* KYC Attachments */}
            <div className="border-t border-cream/10 pt-6 mb-6">
              <h3 className="text-sm font-bold uppercase tracking-wider text-gold mb-4 flex items-center gap-2">
                <FileText size={16} /> Verification Documents (KYC)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {inspectUser.role === 'business' && (
                  <>
                    <div>
                      <h4 className="text-xs font-bold text-cream/60 mb-2">Registration Number</h4>
                      <div className="p-3 bg-white/5 rounded-xl border border-cream/10 text-sm font-mono text-cream">
                        {inspectUser.registrationNumber || 'Not provided'}
                      </div>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-cream/60 mb-2">Business License / Document</h4>
                      <div className="h-40 bg-white/5 rounded-xl border border-cream/10 overflow-hidden flex items-center justify-center p-2">
                        {safeMediaSrc(inspectUser.documentUrl) ? (
                          (() => {
                            const docSrc = safeMediaSrc(inspectUser.documentUrl);
                            const isPdf =
                              docSrc.startsWith('data:application/pdf') ||
                              /\.pdf(\?|$)/i.test(docSrc);
                            return isPdf ? (
                              <a
                                href={docSrc}
                                download="business-document.pdf"
                                className="text-xs text-gold font-semibold underline hover:text-cream transition-colors"
                              >
                                PDF Document Attached (Download)
                              </a>
                            ) : (
                              <img src={docSrc} alt="Document" className="max-h-full object-contain" />
                            );
                          })()
                        ) : (
                          <span className="text-xs text-cream/40">No document uploaded</span>
                        )}
                      </div>
                    </div>
                  </>
                )}
                <div>
                  <h4 className="text-xs font-bold text-cream/60 mb-2">National ID (Front)</h4>
                  <div className="h-40 bg-white/5 rounded-xl border border-cream/10 overflow-hidden flex items-center justify-center p-2">
                    {safeMediaSrc(inspectUser.idImages?.front) ? (
                      <img src={safeMediaSrc(inspectUser.idImages?.front)} alt="ID Front" className="max-h-full object-contain" />
                    ) : (
                      <span className="text-xs text-cream/40">No front ID uploaded</span>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="text-xs font-bold text-cream/60 mb-2">National ID (Back)</h4>
                  <div className="h-40 bg-white/5 rounded-xl border border-cream/10 overflow-hidden flex items-center justify-center p-2">
                    {safeMediaSrc(inspectUser.idImages?.back) ? (
                      <img src={safeMediaSrc(inspectUser.idImages?.back)} alt="ID Back" className="max-h-full object-contain" />
                    ) : (
                      <span className="text-xs text-cream/40">No back ID uploaded</span>
                    )}
                  </div>
                </div>
                {safeMediaSrc(inspectUser.selfieVideo) ? (
                  <div className="md:col-span-2">
                    <h4 className="text-xs font-bold text-cream/60 mb-2 flex items-center justify-between">
                      <span>Live 5-Second Facial Scan Video</span>
                      <span className="text-[11px] text-amber-400 font-medium">Will be permanently deleted from database once accepted</span>
                    </h4>
                    <div className="bg-white/5 rounded-xl border border-cream/10 p-2 flex justify-center">
                      <video src={safeMediaSrc(inspectUser.selfieVideo)} controls className="max-h-52 rounded-lg" />
                    </div>
                  </div>
                ) : inspectUser.isVerified ? (
                  <div className="md:col-span-2 p-3 bg-green-950/40 border border-green-500/30 rounded-xl text-xs text-green-300 flex items-center gap-2">
                    <Check size={16} className="text-green-400 shrink-0" />
                    <span>Facial scan recording was automatically wiped from database upon verification approval in compliance with biometric privacy.</span>
                  </div>
                ) : null}
              </div>
            </div>

            {/* User Gigs List */}
            <div className="border-t border-cream/10 pt-6 mb-8">
              <h3 className="text-sm font-bold uppercase tracking-wider text-gold mb-4 flex items-center gap-2">
                <Layers size={16} /> Gigs Posted by this User ({gigs.filter(g => g.sellerId === inspectUser.id).length})
              </h3>
              {gigs.filter(g => g.sellerId === inspectUser.id).length === 0 ? (
                <p className="text-xs text-cream/40 italic">This user has not created any service gigs yet.</p>
              ) : (
                <div className="space-y-3">
                  {gigs.filter(g => g.sellerId === inspectUser.id).map(g => {
                    const localizedGig = getLocalizedGig(g, locale);
                    return (
                    <div key={g.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-cream/10">
                      <div className="flex items-center gap-3">
                        <OptimizedImage src={g.mediaUrl} fallbackName={localizedGig.title} alt={localizedGig.title} className="w-12 h-10 object-cover rounded-lg shrink-0" width={48} height={40} />
                        <div>
                          <p className="font-bold text-sm text-cream line-clamp-1">{localizedGig.title}</p>
                          <p className="text-xs text-gold font-semibold">{g.price.toLocaleString()} FCFA • {localizedGig.category}</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => triggerDeleteGigWithUndo(g)}
                        className="px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Trash2 size={13} /> Delete Gig
                      </button>
                    </div>
                  );})}
                </div>
              )}
            </div>

            {/* Quick Action Footer in Modal */}
            <div className="border-t border-cream/10 pt-6 flex flex-wrap gap-3">
              {inspectUser.isVerified ? (
                <button 
                  onClick={() => handleVerify(inspectUser.id, 'not verified')}
                  className="flex-1 py-3 border border-red-500/40 text-red-400 hover:bg-red-500/10 rounded-xl font-bold flex justify-center items-center gap-2 text-sm transition-colors cursor-pointer"
                >
                  <X size={16} /> Revoke Golden Tick
                </button>
              ) : (
                <>
                  <button 
                    onClick={() => handleVerify(inspectUser.id, 'verified')}
                    className="flex-1 py-3 bg-gradient-to-r from-amber-400 to-yellow-400 text-coffee-dark hover:from-amber-300 hover:to-yellow-300 rounded-xl font-bold flex justify-center items-center gap-2 text-sm shadow-[0_0_15px_rgba(255,215,0,0.4)] transition-all cursor-pointer"
                  >
                    <GoldenTick size={18} /> Permit Golden Tick
                  </button>
                  <button 
                    onClick={() => handleVerify(inspectUser.id, 'rejected')}
                    className="py-3 px-5 border border-red-500/40 text-red-400 hover:bg-red-500/10 rounded-xl font-bold flex justify-center items-center gap-2 text-sm transition-colors cursor-pointer"
                  >
                    <X size={16} /> Reject Request
                  </button>
                </>
              )}
              
              <button 
                onClick={() => handleSuspend(inspectUser.id, inspectUser.isSuspended)}
                className="py-3 px-5 rounded-xl border border-orange-500/40 text-orange-400 hover:bg-orange-500/10 text-sm font-bold transition-colors"
              >
                {inspectUser.isSuspended ? 'Unsuspend User' : 'Suspend User'}
              </button>
              
              <button 
                onClick={() => handleDelete(inspectUser.id)}
                className="py-3 px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold transition-colors"
              >
                Delete Account
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Animated Undo Delete Toast */}
      <UndoToast
        visible={Boolean(pendingDeleteGig)}
        toastKey={pendingDeleteGig?.token}
        message={
          pendingDeleteGig
            ? `Deleted "${getLocalizedGig(pendingDeleteGig.gig, locale).title}"`
            : ''
        }
        undoLabel="Undo"
        onUndo={handleUndoDeleteGig}
        onDismiss={() => {
          void commitPendingGigDelete();
        }}
      />

      {/* Suspend Modal */}
      {suspendModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-[#2D1B17] border-2 border-orange-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => { setSuspendModalOpen(false); setSuspendTarget(null); }}
              className="absolute top-4 right-4 text-white/50 hover:text-white"
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2 mb-4">
              <Ban className="text-orange-500" /> Suspend User
            </h2>
            <p className="text-white/70 text-sm mb-4">
              Please enter a reason for suspending this account. This message will be shown to the user upon login attempts.
            </p>
            <textarea 
              value={suspendReason}
              onChange={e => setSuspendReason(e.target.value)}
              placeholder="Reason for suspension (e.g. Terms of Service violation)..."
              className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white placeholder:text-white/30 focus:outline-none focus:border-orange-500 mb-6 min-h-[100px] text-sm"
            />
            <div className="flex gap-4">
               <button 
                 onClick={() => { setSuspendModalOpen(false); setSuspendTarget(null); }}
                 className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors text-sm"
               >
                 Cancel
               </button>
               <button 
                 onClick={confirmSuspend}
                 disabled={!suspendReason.trim()}
                 className="flex-1 py-3 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl transition-colors disabled:opacity-50 text-sm"
               >
                 Suspend Account
               </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsuspend Modal */}
      {unsuspendTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-[#2D1B17] border-2 border-green-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => setUnsuspendTarget(null)}
              className="absolute top-4 right-4 text-white/50 hover:text-white"
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2 mb-4">
              <Check className="text-green-500" /> Unsuspend User
            </h2>
            <p className="text-white/70 text-sm mb-6">
              Are you sure you want to unsuspend this account? The user will immediately regain access to the platform.
            </p>
            <div className="flex gap-4">
               <button 
                 onClick={() => setUnsuspendTarget(null)}
                 className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors text-sm"
               >
                 Cancel
               </button>
               <button 
                 onClick={confirmUnsuspend}
                 className="flex-1 py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-xl transition-colors text-sm"
               >
                 Unsuspend Account
               </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete User Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-[#2D1B17] border-2 border-red-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => { setDeleteModalOpen(false); setDeleteTarget(null); }}
              className="absolute top-4 right-4 text-white/50 hover:text-white"
              aria-label="Close dialog"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2 mb-4">
              <Trash2 className="text-red-500" /> Delete User
            </h2>
            <p className="text-white/70 text-sm mb-6">
              Are you sure you want to <span className="text-red-400 font-bold">permanently delete</span> this account? This action cannot be undone and will delete all associated gigs.
            </p>
            <div className="flex gap-4">
               <button 
                 onClick={() => { setDeleteModalOpen(false); setDeleteTarget(null); }}
                 className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors text-sm"
               >
                 Cancel
               </button>
               <button 
                 onClick={confirmDelete}
                 className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-colors text-sm"
               >
                 Delete Account
               </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
