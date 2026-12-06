import React, { useEffect, useState, useMemo, useCallback, Suspense, lazy } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { User, SharedFolder } from '../services/types';
import { LogOut, Verified, Folder, Search, Plus, MapPin, Star, X, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { GoldenTick, GoldenTickBadge } from '../components/GoldenTick';

import { CAMEROON_REGIONS } from '../services/cameroonRegions';
import { usePageSeo } from '../utils/seo';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';
import { safeWebsiteHref } from '../utils/urlSafety';
import { useDebouncedValue, usePageVisible } from '../utils/usePerformance';
import { OptimizedImage } from '../components/OptimizedImage';
import { RouteSkeleton } from '../components/Skeletons';

const ProfileModal = lazy(() =>
  import('../components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);

interface SpecialistCardProps {
  specialist: User;
  locale: string;
  memberSinceLabel: string;
  onRequestQuote: (username: string) => void;
}

const SpecialistCard = React.memo(({ specialist, locale, memberSinceLabel, onRequestQuote }: SpecialistCardProps) => (
  <div className="bg-white rounded-2xl p-4 border border-coffee/5 shadow-sm flex flex-col justify-between hover:shadow-md transition-shadow">
    <div className="flex items-start justify-between">
      <div className="flex gap-3">
        <div className="relative shrink-0">
          <OptimizedImage
            src={specialist.profilePic}
            fallbackName={specialist.username}
            className="w-14 h-14 rounded-xl object-cover border-2 border-cream shadow-md"
            alt="Profile"
            width={56}
            height={56}
          />
          <span className="absolute -bottom-1 -right-1 filter drop-shadow">
            <GoldenTick size={16} />
          </span>
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <h3 className="font-bold text-coffee text-sm">{specialist.username}</h3>
            <GoldenTick size={15} />
          </div>
          <p className="text-xs font-medium text-coffee/60 italic line-clamp-2">{specialist.bio || 'Professional Specialist'}</p>
          <div className="mt-1 flex items-center gap-2 text-xs font-bold text-coffee">
            <span className="flex items-center gap-1">4.9 <Star size={10} className="fill-gold text-gold"/></span>
            <span className="text-[10px] text-coffee/40 font-normal">(120+ reviews)</span>
          </div>
        </div>
      </div>
      <span className="bg-amber-100 text-amber-800 border border-amber-300 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
        <GoldenTick size={12} /> PRO
      </span>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2 text-[10px] text-coffee/60">
      <span className="flex items-center gap-1 font-semibold text-coffee/80 bg-coffee/5 px-2 py-0.5 rounded">
        <MapPin size={10} className="text-gold" /> {specialist.hqLocation || 'Douala, Littoral'}
      </span>
      <span className="bg-coffee/5 px-1.5 py-0.5 rounded">{memberSinceLabel} {new Date(specialist.createdAt).getFullYear()}</span>
    </div>
    <div className="mt-4 flex items-center justify-between border-t border-coffee/5 pt-3">
      <div>
        <span className="text-[10px] text-coffee/40 uppercase font-bold tracking-tight">Starts from</span>
        <p className="font-bold text-sm text-coffee">25.000 FCFA</p>
      </div>
      <button onClick={() => onRequestQuote(specialist.username)} className="px-3 py-1.5 bg-coffee text-cream rounded-lg text-xs font-bold hover:bg-coffee/90 transition-colors shadow-sm cursor-pointer">
        {locale === 'en' ? 'Request Quote' : 'Devis'}
      </button>
    </div>
  </div>
));

export const BusinessDashboard = () => {
  const { user, logout, updateUserContext } = useAuth();
  const { t, locale, setLocale } = useLanguage();
  const navigate = useNavigate();
  const [specialists, setSpecialists] = useState<User[]>([]);
  const [specialistsPage, setSpecialistsPage] = useState(1);
  const [specialistsHasMore, setSpecialistsHasMore] = useState(false);
  const [loadingMoreSpecialists, setLoadingMoreSpecialists] = useState(false);
  const [folders, setFolders] = useState<SharedFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebouncedValue(searchQuery, 200);
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [minRating, setMinRating] = useState<number>(0);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'Viewer' | 'Editor'>('Viewer');
  const [folderName, setFolderName] = useState('');
  const [quoteDetails, setQuoteDetails] = useState('');
  const [modalError, setModalError] = useState('');

  const inviteSpam = useSpamGuard({ minDwellMs: 300, cooldownMs: 900 });
  const folderSpam = useSpamGuard({ minDwellMs: 300, cooldownMs: 900 });
  const quoteSpam = useSpamGuard({ minDwellMs: 300, cooldownMs: 900 });
  const isVisible = usePageVisible();

  usePageSeo({
    title: locale === 'en' ? 'Business Portal — Repara Enterprise' : 'Portail Entreprise — Repara Business',
    description:
      locale === 'en'
        ? 'Manage vetted Cameroon maintenance teams, enterprise quotes, and shared specialist directories on Repara Business.'
        : 'Gérez vos équipes d’entretien, demandes de devis et spécialistes vérifiés sur Repara Entreprise.',
    canonicalPath: '/business-dashboard',
    noindex: true,
    locale: locale as 'en' | 'fr',
  });

  const filterVerifiedSpecialists = useCallback((users: User[]) => {
    return users.filter(u => 
      u.role === 'individual' && 
      Boolean(u.isVerified || u.verificationLabel === 'verified') && 
      !u.isSuspended
    );
  }, []);

  useEffect(() => {
    if (!user || user.role !== 'business') {
      navigate('/auth');
      return;
    }

    const fetchBusinessData = async () => {
      try {
        const [uRes, fs] = await Promise.all([
          backend.getUsersPage(1, 40, { role: 'individual' }),
          backend.getSharedFolders(user.id),
        ]);
        setSpecialists(filterVerifiedSpecialists(uRes.items));
        setSpecialistsPage(1);
        setSpecialistsHasMore(uRes.hasMore);
        setFolders(fs);
      } finally {
        setLoading(false);
      }
    };

    fetchBusinessData();

    const onVerifChanged = async () => {
      const uRes = await backend.getUsersPage(1, 40, { role: 'individual' });
      setSpecialists(filterVerifiedSpecialists(uRes.items));
    };
    window.addEventListener('repara_verification_changed', onVerifChanged);

    return () => {
      window.removeEventListener('repara_verification_changed', onVerifChanged);
    };
  }, [user, navigate, filterVerifiedSpecialists]);

  useEffect(() => {
    if (!user || !isVisible) return;
    const interval = setInterval(async () => {
      try {
        const uRes = await backend.getUsersPage(1, 40, { role: 'individual' });
        setSpecialists(filterVerifiedSpecialists(uRes.items));
      } catch {
        // ignore
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [user, isVisible, filterVerifiedSpecialists]);

  const handleLoadMoreSpecialists = async () => {
    if (loadingMoreSpecialists || !specialistsHasMore) return;
    setLoadingMoreSpecialists(true);
    try {
      const nextPage = specialistsPage + 1;
      const uRes = await backend.getUsersPage(nextPage, 40, { role: 'individual' });
      setSpecialists(prev => [...prev, ...filterVerifiedSpecialists(uRes.items)]);
      setSpecialistsPage(nextPage);
      setSpecialistsHasMore(uRes.hasMore);
    } finally {
      setLoadingMoreSpecialists(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!user) return;
    setModalError('');
    const spamCheck = inviteSpam.validateBeforeSubmit([inviteEmail], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setModalError(spamCheck.reason);
      return;
    }
    const prevUser = user;
    const nextMembers = [...(user.teamMembers || []), { email: inviteEmail, role: inviteRole }];
    // Optimistic update before server responds
    updateUserContext({ ...user, teamMembers: nextMembers });
    setInviteModalOpen(false);
    const submittedEmail = inviteEmail;
    const submittedRole = inviteRole;
    setInviteEmail('');
    setInviteRole('Viewer');

    try {
      const u = await backend.inviteTeamMember(user.id, submittedEmail, submittedRole, spamCheck.spamMeta);
      updateUserContext(u);
    } catch(err: any) {
      updateUserContext(prevUser);
      setModalError(err?.message || 'Invite failed');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!user) return;
    setModalError('');
    const spamCheck = folderSpam.validateBeforeSubmit([folderName], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setModalError(spamCheck.reason);
      return;
    }
    const prevFolders = folders;
    const optimisticFolder: SharedFolder = {
      id: `temp_f_${Date.now()}`,
      businessId: user.id,
      name: folderName,
      savedSpecialists: [],
    };
    setFolders([...folders, optimisticFolder]);
    setFolderModalOpen(false);
    const submittedName = folderName;
    setFolderName('');

    try {
      const f = await backend.createSharedFolder(user.id, submittedName, spamCheck.spamMeta);
      setFolders(prev => prev.map(item => (item.id === optimisticFolder.id ? f : item)));
    } catch(err: any) {
      setFolders(prevFolders);
      setModalError(err?.message || 'Folder creation failed');
    }
  };

  const [quoteSuccess, setQuoteSuccess] = useState(false);

  const handleRequestQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setModalError('');
    const spamCheck = quoteSpam.validateBeforeSubmit([quoteDetails], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setModalError(spamCheck.reason);
      return;
    }
    try {
      await backend.triggerNotification(
        'octopus_admin', 
        'system', 
        `${user.companyName} requested a quote: ${quoteDetails}`, 
        `${user.companyName} a demandé un devis : ${quoteDetails}`,
        undefined,
        spamCheck.spamMeta
      );
      setQuoteSuccess(true);
      setTimeout(() => setQuoteSuccess(false), 3000);
      setQuoteModalOpen(false);
      setQuoteDetails('');
    } catch (err: any) {
      setModalError(err?.message || 'Quote request failed');
    }
  };

  const filteredSpecialists = useMemo(() => {
    return specialists.filter(specialist => {
      if (selectedRegion !== 'all') {
        const loc = (specialist.hqLocation || '').toLowerCase();
        const reg = CAMEROON_REGIONS.find(r => r.id === selectedRegion);
        const matches = loc.includes(selectedRegion.toLowerCase()) || 
          (reg && (
            loc.includes(reg.name_en.toLowerCase()) || 
            loc.includes(reg.name_fr.toLowerCase()) || 
            loc.includes(reg.capital_en.toLowerCase()) || 
            loc.includes(reg.capital_fr.toLowerCase())
          ));
        if (!matches) return false;
      }
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase();
        const match = specialist.username.toLowerCase().includes(q) || 
          (specialist.bio && specialist.bio.toLowerCase().includes(q)) ||
          (specialist.skills && specialist.skills.some(s => s.toLowerCase().includes(q)));
        if (!match) return false;
      }
      return true;
    });
  }, [specialists, selectedRegion, debouncedSearch]);

  const handleOpenQuote = useCallback((username: string) => {
    setQuoteDetails(`For specialist: ${username}`);
    setQuoteModalOpen(true);
  }, []);

  if (!user || loading) return <RouteSkeleton />;

  return (
    <div className="min-h-screen bg-cream text-coffee flex flex-col font-sans">
      
      {/* Enterprise Navbar */}
      <nav className="bg-white border-b border-coffee/10 sticky top-0 z-40 shadow-sm w-full max-w-[100vw]">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
             <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-coffee flex items-center justify-center shadow-md shrink-0">
                <span className="text-cream font-display font-bold text-sm sm:text-lg">R</span>
             </div>
             <span className="font-display font-bold text-base sm:text-xl tracking-wide flex items-center gap-1 sm:gap-2">
               Repara <span className="hidden sm:inline-block text-cream font-normal text-[10px] sm:text-sm border border-coffee/10 px-1.5 sm:px-2 py-0.5 rounded-full uppercase tracking-widest bg-coffee shadow-sm">Business</span>
             </span>
          </div>

          <div className="flex-1 max-w-md mx-4 lg:mx-12 hidden md:block">
            <div className="relative">
              <input 
                type="text" 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={locale === 'en' ? 'Search vetted specialists...' : 'Rechercher des spécialistes vérifiés...'} 
                className="w-full bg-cream-alt border border-coffee/10 rounded-xl py-2 px-3 pl-9 text-xs sm:text-sm focus:ring-2 focus:ring-coffee focus:outline-none transition-shadow text-coffee placeholder-coffee/40" 
              />
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-coffee/40" />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-4 shrink-0">
            <button onClick={() => setLocale(locale === 'en' ? 'fr' : 'en')} className="text-[10px] sm:text-xs font-bold bg-cream-alt hover:bg-coffee/5 px-2 py-1 sm:px-3 sm:py-1.5 rounded-full border border-coffee/10 transition-colors">
              {locale.toUpperCase()}
            </button>
            <div className="h-4 sm:h-6 w-px bg-coffee/20"></div>
            <button onClick={() => setProfileOpen(true)} className="flex items-center gap-1.5 sm:gap-2.5 px-2 py-1 bg-cream-alt hover:bg-cream border border-coffee/15 rounded-xl group cursor-pointer shrink-0 transition-colors shadow-xs" title={locale === 'en' ? 'Company Settings' : 'Paramètres de l\'entreprise'}>
              <div className="text-right hidden sm:block">
                <p className="text-xs sm:text-sm font-bold text-coffee group-hover:text-coffee/80 transition-colors flex items-center justify-end gap-1.5 leading-tight">
                  <span className="max-w-[120px] truncate">{user.companyName || user.username}</span>
                  {Boolean(user.isVerified || user.verificationLabel === 'verified') && <GoldenTick size={13} />}
                </p>
                <p className="text-[10px] text-coffee/50 leading-none mt-0.5 flex items-center justify-end gap-1 font-medium">
                  <Settings size={10} className="text-coffee/40" />
                  <span>{locale === 'en' ? 'Settings' : 'Paramètres'}</span>
                </p>
              </div>
              <div className="relative shrink-0">
                <OptimizedImage
                  src={user.profilePic}
                  fallbackName={user.companyName || user.username || 'Company'}
                  priority
                  alt="Company Logo"
                  className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl border border-coffee/30 object-cover bg-white"
                  width={36}
                  height={36}
                />
                {Boolean(user.isVerified || user.verificationLabel === 'verified') && (
                  <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                    <GoldenTick size={12} />
                  </span>
                )}
              </div>
            </button>
            <button onClick={logout} className="flex items-center justify-center gap-1 p-1.5 sm:px-3 sm:py-1.5 bg-red-50 text-red-500 border border-red-100 hover:bg-red-500 hover:text-white rounded-xl transition-colors shadow-sm shrink-0" title={locale === 'en' ? 'Log Out' : 'Déconnexion'}>
              <LogOut size={13} className="sm:w-4 sm:h-4" />
              <span className="hidden sm:inline text-[10px] sm:text-xs font-bold whitespace-nowrap">{locale === 'en' ? 'Log Out' : 'Déconnexion'}</span>
            </button>
          </div>
        </div>
      </nav>

      {/* 3-Column Layout */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 relative z-10 overflow-x-hidden">
        
        {/* Column 1: Workspace & Team */}
        <aside className="lg:col-span-3 space-y-6">
           <div className="bg-white rounded-2xl p-5 shadow-sm border border-coffee/5">
              <div className="text-center mb-6 border-b border-coffee/10 pb-6 relative">
                 <button onClick={() => setProfileOpen(true)} className="absolute top-0 right-0 text-xs bg-coffee/5 px-2 py-1 rounded hover:bg-coffee/10 transition-colors text-coffee">Edit</button>
                 <div className="relative w-20 h-20 mx-auto mb-3 cursor-pointer" onClick={() => setProfileOpen(true)}>
                   <OptimizedImage
                     src={user.profilePic}
                     fallbackName={user.companyName || user.username}
                     priority
                     alt="HQ"
                     className="w-full h-full rounded-2xl object-cover shadow-sm border border-coffee/10"
                     width={80}
                     height={80}
                   />
                   {Boolean(user.isVerified || user.verificationLabel === 'verified') && (
                     <span className="absolute -bottom-2 -right-2 filter drop-shadow">
                       <GoldenTick size={24} />
                     </span>
                   )}
                 </div>
                 <h2 className="text-xl font-display font-bold">{user.companyName}</h2>
                 <p className="text-sm text-coffee/60 flex items-center justify-center gap-1 mt-1"><MapPin size={12}/> {user.hqLocation || 'Douala'}</p>
                 {safeWebsiteHref(user.websiteUrl) && (
                    <a href={safeWebsiteHref(user.websiteUrl)!} target="_blank" rel="noopener noreferrer" className="text-xs text-gold hover:text-gold/80 block text-center mt-1 font-medium underline">
                      {user.websiteUrl!.replace(/^https?:\/\//, '')}
                    </a>
                 )}
                 
                 {Boolean(user.isVerified || user.verificationLabel === 'verified') ? (
                   <div className="mt-3 flex justify-center">
                     <GoldenTickBadge size="md" locale={locale as any} />
                   </div>
                 ) : (
                   <div className="mt-3 inline-flex flex-col items-center gap-1 bg-amber-500/10 text-amber-600 border border-amber-500/20 px-3 py-1 rounded-lg text-xs font-bold text-center">
                     <div>Pending Verification</div>
                     <span className="text-[10px] font-normal opacity-80">Access restricted until approved</span>
                   </div>
                 )}
              </div>

              <div>
                <h3 className="text-sm font-bold text-coffee/50 uppercase tracking-wider mb-4 flex items-center justify-between">
                  Team Members
                  <button onClick={() => { setModalError(''); inviteSpam.resetTimer(); setInviteModalOpen(true); }} className="text-coffee hover:text-coffee/80 transition-colors"><Plus size={16} /></button>
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-3 p-2 rounded-lg hover:bg-coffee/5 cursor-pointer transition-colors group">
                    <div className="w-8 h-8 rounded-full bg-coffee/5 border border-coffee/10 flex items-center justify-center text-sm font-bold text-coffee group-hover:border-coffee transition-colors">You</div>
                    <div>
                      <p className="text-sm font-medium">You (Admin)</p>
                      <p className="text-xs text-coffee/40">{user.email}</p>
                    </div>
                  </div>
                  {(user.teamMembers || []).map((member, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-2 rounded-lg hover:bg-coffee/5 transition-colors group opacity-80">
                      <div className="w-8 h-8 rounded-full bg-coffee/5 border border-coffee/10 flex items-center justify-center text-sm font-bold text-coffee group-hover:border-coffee transition-colors">
                        {member.email[0].toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{member.role} (Pending)</p>
                        <p className="text-xs text-coffee/40">{member.email}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-8">
                <h3 className="text-sm font-bold text-coffee/50 uppercase tracking-wider mb-4 flex items-center justify-between">
                  Shared Folders
                  <button onClick={() => { setModalError(''); folderSpam.resetTimer(); setFolderModalOpen(true); }} className="text-coffee hover:text-coffee/80 transition-colors"><Plus size={16} /></button>
                </h3>
                <div className="space-y-2">
                  {folders.map(f => (
                    <button key={f.id} className="w-full flex items-center justify-between p-2 rounded-lg hover:bg-coffee/5 cursor-pointer transition-colors text-coffee/80 hover:text-coffee text-left">
                      <span className="flex items-center gap-3">
                        <Folder size={18} className="text-coffee/50" />
                        <span className="text-sm font-medium">{f.name}</span>
                      </span>
                      <span className="text-xs font-mono bg-coffee/5 text-coffee/60 px-2 py-0.5 rounded">{f.savedSpecialists.length}</span>
                    </button>
                  ))}
                  {folders.length === 0 && (
                     <p className="text-xs text-coffee/40 p-2">No folders. Click + to create one.</p>
                  )}
                </div>
              </div>
           </div>
        </aside>

        {/* Column 2: Vetted Specialists Feed */}
        <section className="lg:col-span-6 flex flex-col gap-4 h-full">
           <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-4 rounded-2xl shadow-sm border border-coffee/5 gap-3">
             <div>
               <h2 className="text-xl font-display font-bold flex items-center gap-2">
                 {t('business.vetted')} <GoldenTick size={22} />
               </h2>
               <p className="text-coffee/60 text-xs mt-0.5">
                 {locale === 'en' ? 'Verified professionals only across Cameroon.' : 'Spécialistes vérifiés uniquement à travers le Cameroun.'}
               </p>
             </div>
             <div className="flex flex-wrap items-center gap-2">
               <select 
                 value={selectedRegion}
                 onChange={e => setSelectedRegion(e.target.value)}
                 className="px-3 py-1.5 bg-cream-alt rounded-lg text-xs font-semibold border border-coffee/10 text-coffee focus:outline-none focus:ring-1 focus:ring-coffee cursor-pointer"
               >
                 <option value="all">{locale === 'en' ? '🇨🇲 All 10 Regions' : '🇨🇲 Les 10 Régions'}</option>
                 {CAMEROON_REGIONS.map(reg => (
                   <option key={reg.id} value={reg.id}>
                     {locale === 'en' ? reg.name_en : reg.name_fr} ({locale === 'en' ? reg.capital_en : reg.capital_fr})
                   </option>
                 ))}
               </select>
               <button 
                 type="button"
                 onClick={() => setMinRating(minRating === 4.8 ? 0 : 4.8)}
                 className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                   minRating > 0 ? 'bg-gold text-coffee-dark border-gold font-bold shadow-sm' : 'bg-cream-alt border-coffee/10 text-coffee hover:bg-coffee/5'
                 }`}
               >
                 ★ 4.8+
               </button>
             </div>
           </div>

           <div className="flex-1 overflow-y-auto pr-2 grid grid-cols-1 md:grid-cols-2 gap-4 pb-10">
             {filteredSpecialists.length === 0 ? (
               <div className="col-span-1 md:col-span-2 h-full flex flex-col items-center justify-center text-coffee/40 bg-white shadow-sm border border-coffee/5 rounded-2xl p-8">
                 <Verified size={48} className="mb-4 opacity-20" />
                 <p className="font-medium text-center">
                   {locale === 'en' 
                     ? 'No verified specialists found matching your criteria.' 
                     : 'Aucun spécialiste vérifié correspondant à vos critères.'}
                 </p>
                 <p className="text-xs text-coffee/40 mt-1 text-center">
                   {locale === 'en' 
                     ? 'Only Golden-Tick approved individual service providers are listed.' 
                     : 'Seuls les prestataires individuels approuvés avec le badge doré sont répertoriés.'}
                 </p>
               </div>
             ) : (
               <>
                 {filteredSpecialists.map(specialist => (
                   <SpecialistCard
                     key={specialist.id}
                     specialist={specialist}
                     locale={locale}
                     memberSinceLabel={t('member.since')}
                     onRequestQuote={handleOpenQuote}
                   />
                 ))}
                 {specialistsHasMore && (
                   <div className="col-span-1 md:col-span-2 text-center pt-2">
                     <button
                       type="button"
                       onClick={handleLoadMoreSpecialists}
                       disabled={loadingMoreSpecialists}
                       className="px-5 py-2.5 bg-white hover:bg-cream text-coffee border border-coffee/15 font-bold text-xs rounded-xl shadow-sm disabled:opacity-50"
                     >
                       {loadingMoreSpecialists
                         ? locale === 'en' ? 'Loading...' : 'Chargement...'
                         : locale === 'en' ? 'Load More Specialists' : 'Charger plus de spécialistes'}
                     </button>
                   </div>
                 )}
               </>
             )}
           </div>
        </section>

        {/* Column 3: Active Projects & RFQs */}
        <aside className="lg:col-span-3 space-y-6">
           <div className="bg-white rounded-2xl p-5 shadow-sm border border-coffee/5">
             <h4 className="text-sm font-bold mb-4 text-coffee">Account Health</h4>
             <div className="space-y-4">
               <div>
                 <div className="flex justify-between text-xs mb-1">
                   <span className="text-coffee/60">Response Rate</span>
                   <span className="font-bold text-coffee">98%</span>
                 </div>
                 <div className="w-full bg-cream-alt h-1.5 rounded-full overflow-hidden">
                   <div className="bg-coffee h-full w-[98%]"></div>
                 </div>
               </div>
               <div>
                 <div className="flex justify-between text-xs mb-1">
                   <span className="text-coffee/60">On-Time Delivery</span>
                   <span className="font-bold text-coffee">95%</span>
                 </div>
                 <div className="w-full bg-cream-alt h-1.5 rounded-full overflow-hidden">
                   <div className="bg-coffee h-full w-[95%]"></div>
                 </div>
               </div>
             </div>
           </div>

           <div className="bg-white rounded-2xl p-5 shadow-sm border border-coffee/5 flex flex-col">
              <h2 className="text-xl font-display font-bold mb-6 flex items-center justify-between">
                Active Projects
                <span className="bg-cream-alt border border-coffee/10 text-coffee text-xs px-2 py-1 rounded-lg">1</span>
              </h2>

              <div className="space-y-4 mb-8">
                 <div className="bg-cream-alt border border-coffee/5 rounded-xl p-4 hover:bg-coffee/5 transition-colors cursor-pointer">
                    <h4 className="font-bold mb-1">Office AC Overhaul</h4>
                    <div className="w-full bg-coffee/10 rounded-full h-1.5 mb-2">
                       <div className="bg-coffee h-1.5 rounded-full w-2/5"></div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-coffee/60">
                      <span>In Progress</span>
                      <span>Due: 15/03</span>
                    </div>
                 </div>
              </div>

              <div className="border-t border-coffee/5 pt-6">
                <h2 className="text-lg font-bold mb-4 flex items-center justify-between">
                  Recent RFQs
                </h2>
                <div className="space-y-3">
                  <div className="flex items-center justify-between bg-cream-alt border border-coffee/5 p-3 rounded-lg text-sm">
                    <span className="font-medium text-xs">Plumbing Q2</span>
                    <span className="bg-amber-400/20 text-amber-700 font-bold px-2 py-0.5 rounded-full text-[10px]">Pending</span>
                  </div>
                </div>
              </div>

              <button onClick={() => { setModalError(''); quoteSpam.resetTimer(); setQuoteModalOpen(true); }} className="w-full mt-6 bg-cream-alt border border-coffee/10 text-coffee font-display font-bold py-3 text-sm rounded-xl hover:bg-coffee hover:text-cream transition-all shadow-sm">
                Request a Quote
              </button>
           </div>
        </aside>
      </main>

      {/* Quote Success Toast */}
      {quoteSuccess && (
        <div className="fixed bottom-6 right-6 z-50 bg-coffee text-cream px-5 py-3 rounded-2xl shadow-2xl border border-gold/40 text-xs font-bold flex items-center gap-2">
          <Verified size={16} className="text-gold" />
          <span>{locale === 'en' ? 'Quote request submitted to Repara concierge!' : 'Demande de devis envoyée au service Repara !'}</span>
        </div>
      )}

      {/* Invite Team Member Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-coffee/10 relative">
            <button onClick={() => setInviteModalOpen(false)} className="absolute top-4 right-4 text-coffee/50 hover:text-coffee" aria-label="Close">
              <X size={20} />
            </button>
            <h3 className="text-lg font-display font-bold text-coffee mb-2">
              {locale === 'en' ? 'Invite Team Member' : 'Inviter un membre'}
            </h3>
            <p className="text-xs text-coffee/60 mb-4">
              {locale === 'en' ? 'Collaborate with colleagues on specialist hiring.' : 'Collaborez avec votre équipe sur les recrutements.'}
            </p>
            {modalError && <div className="mb-3 p-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold">{modalError}</div>}
            <form onSubmit={handleInvite} className="space-y-4">
              <HoneypotField value={inviteSpam.honeypot} onChange={inviteSpam.setHoneypot} fieldName="invite_hp" />
              <div>
                <label className="block text-xs font-bold text-coffee mb-1">Work Email</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  placeholder="colleague@company.cm"
                  className="w-full px-3 py-2.5 rounded-xl bg-cream-alt border border-coffee/15 text-sm text-coffee focus:outline-none focus:ring-2 focus:ring-coffee"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-coffee mb-1">Role</label>
                <select
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value as 'Viewer' | 'Editor')}
                  className="w-full px-3 py-2.5 rounded-xl bg-cream-alt border border-coffee/15 text-sm text-coffee focus:outline-none"
                >
                  <option value="Viewer">Viewer</option>
                  <option value="Editor">Editor</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setInviteModalOpen(false)} className="flex-1 py-2.5 rounded-xl border border-coffee/15 text-xs font-bold text-coffee hover:bg-cream">
                  {locale === 'en' ? 'Cancel' : 'Annuler'}
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-coffee text-cream text-xs font-bold hover:bg-coffee/90">
                  {locale === 'en' ? 'Send Invite' : 'Envoyer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Shared Folder Modal */}
      {folderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-coffee/10 relative">
            <button onClick={() => setFolderModalOpen(false)} className="absolute top-4 right-4 text-coffee/50 hover:text-coffee" aria-label="Close">
              <X size={20} />
            </button>
            <h3 className="text-lg font-display font-bold text-coffee mb-2">
              {locale === 'en' ? 'Create Shared Folder' : 'Créer un dossier partagé'}
            </h3>
            {modalError && <div className="mb-3 p-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold">{modalError}</div>}
            <form onSubmit={handleCreateFolder} className="space-y-4 mt-3">
              <HoneypotField value={folderSpam.honeypot} onChange={folderSpam.setHoneypot} fieldName="folder_hp" />
              <div>
                <label className="block text-xs font-bold text-coffee mb-1">{locale === 'en' ? 'Folder Name' : 'Nom du dossier'}</label>
                <input
                  type="text"
                  required
                  value={folderName}
                  onChange={e => setFolderName(e.target.value)}
                  placeholder="e.g. Douala HVAC Contractors"
                  className="w-full px-3 py-2.5 rounded-xl bg-cream-alt border border-coffee/15 text-sm text-coffee focus:outline-none focus:ring-2 focus:ring-coffee"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setFolderModalOpen(false)} className="flex-1 py-2.5 rounded-xl border border-coffee/15 text-xs font-bold text-coffee hover:bg-cream">
                  {locale === 'en' ? 'Cancel' : 'Annuler'}
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-coffee text-cream text-xs font-bold hover:bg-coffee/90">
                  {locale === 'en' ? 'Create Folder' : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request Quote Modal */}
      {quoteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-coffee/10 relative">
            <button onClick={() => setQuoteModalOpen(false)} className="absolute top-4 right-4 text-coffee/50 hover:text-coffee" aria-label="Close">
              <X size={20} />
            </button>
            <h3 className="text-lg font-display font-bold text-coffee mb-2">
              {locale === 'en' ? 'Request Enterprise Quote' : 'Demander un devis entreprise'}
            </h3>
            <p className="text-xs text-coffee/60 mb-4">
              {locale === 'en' ? 'Describe the scope, site location, and timeline.' : 'Décrivez les besoins, la ville et les délais.'}
            </p>
            {modalError && <div className="mb-3 p-2.5 rounded-xl bg-red-50 text-red-600 text-xs font-semibold">{modalError}</div>}
            <form onSubmit={handleRequestQuote} className="space-y-4">
              <HoneypotField value={quoteSpam.honeypot} onChange={quoteSpam.setHoneypot} fieldName="quote_hp" />
              <textarea
                required
                rows={4}
                value={quoteDetails}
                onChange={e => setQuoteDetails(e.target.value)}
                placeholder={locale === 'en' ? 'Project details, number of sites, urgency...' : 'Détails du projet, sites, urgence...'}
                className="w-full px-3 py-2.5 rounded-xl bg-cream-alt border border-coffee/15 text-sm text-coffee focus:outline-none focus:ring-2 focus:ring-coffee"
              />
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setQuoteModalOpen(false)} className="flex-1 py-2.5 rounded-xl border border-coffee/15 text-xs font-bold text-coffee hover:bg-cream">
                  {locale === 'en' ? 'Cancel' : 'Annuler'}
                </button>
                <button type="submit" className="flex-1 py-2.5 rounded-xl bg-coffee text-cream text-xs font-bold hover:bg-coffee/90">
                  {locale === 'en' ? 'Submit RFQ' : 'Envoyer la demande'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Business Legal Footer */}
      <footer className="bg-white border-t border-coffee/10 py-4 px-6 mt-auto">
        <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-coffee/60">
          <span>© {new Date().getFullYear()} Repara Enterprise • Cameroon</span>
          <div className="flex items-center gap-4 font-semibold">
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-coffee transition-colors">Privacy</button>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-coffee transition-colors">Terms</button>
            <button type="button" onClick={() => navigate('/cookies')} className="hover:text-coffee transition-colors">Cookies</button>
          </div>
        </div>
      </footer>

      {profileOpen && (
        <Suspense fallback={null}>
          <ProfileModal onClose={() => setProfileOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
