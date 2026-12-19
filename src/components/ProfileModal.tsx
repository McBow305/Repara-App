import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  X, 
  Upload, 
  CheckCircle2, 
  Phone, 
  Mail, 
  MapPin, 
  Globe, 
  FileText, 
  Lock, 
  Eye, 
  EyeOff, 
  RefreshCw, 
  ShieldCheck, 
  Briefcase, 
  User as UserIcon,
  Sparkles,
  ChevronRight
} from 'lucide-react';
import { backend } from '../services/backend';
import { useLanguage } from '../context/LanguageContext';
import { VerificationModal } from './VerificationModal';
import { GoldenTick, GoldenTickBadge } from './GoldenTick';
import { CAMEROON_REGIONS } from '../services/cameroonRegions';
import { motion, AnimatePresence } from 'motion/react';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';

const ALL_CAMEROON_LOCATIONS = CAMEROON_REGIONS.flatMap(region => {
  const items: { display: string; search: string; region: string; town: string; isCapital?: boolean; isRegionHeader?: boolean }[] = [];
  
  // 1. Add region itself
  items.push({
    display: `${region.name_en}`,
    search: `${region.name_en} ${region.name_fr} ${region.code}`.toLowerCase(),
    region: region.name_en,
    town: region.capital_en,
    isRegionHeader: true
  });

  // 2. Add all towns in the region
  region.majorCities.forEach(city => {
    const rawTown = city.name.split(' (')[0].trim();
    items.push({
      display: `${rawTown}, ${region.name_en.replace(' Region', '')}`,
      search: `${rawTown} ${city.name} ${region.name_en} ${region.name_fr} ${region.capital_en} ${region.capital_fr}`.toLowerCase(),
      region: region.name_en,
      town: rawTown,
      isCapital: city.isCapital
    });
  });

  return items;
});

interface ProfileModalProps {
  onClose: () => void;
}

const COMMON_SKILLS_EN = [
  'Plumber', 'Electrician', 'AC Technician', 'Carpentry', 'Masonry', 
  'Painter', 'Tiler', 'Generator Repair', 'Solar Panels', 'Welder'
];

const COMMON_SKILLS_FR = [
  'Plombier', 'Électricien', 'Climatisation', 'Menuisier', 'Maçon', 
  'Peintre', 'Carreleur', 'Réparation Groupe', 'Panneaux Solaires', 'Soudeur'
];

export const ProfileModal = ({ onClose }: ProfileModalProps) => {
  const { user, updateUserContext } = useAuth();
  const { locale, setLocale } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    username: user?.username || '',
    name: user?.role === 'business' ? (user.companyName || user.username || '') : (user?.username || ''),
    email: user?.email || '',
    phone: user?.phone || user?.companyPhone || '',
    bio: user?.bio || '',
    profilePic: user?.profilePic || '',
    hqLocation: user?.hqLocation || '',
    websiteUrl: user?.websiteUrl || '',
    registrationNumber: user?.registrationNumber || '',
    preferredLanguage: user?.preferredLanguage || locale || 'en',
  });
  
  const [skills, setSkills] = useState<string[]>(user?.skills || []);
  const [skillInput, setSkillInput] = useState('');
  
  const [passwords, setPasswords] = useState({ newPass: '', confirmPass: '' });
  const [showPass, setShowPass] = useState(false);
  const [passError, setPassError] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [fileError, setFileError] = useState('');
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showLocationSuggestions, setShowLocationSuggestions] = useState(false);
  const locationContainerRef = useRef<HTMLDivElement>(null);
  const spam = useSpamGuard({ minDwellMs: 300, cooldownMs: 900 });

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (locationContainerRef.current && !locationContainerRef.current.contains(event.target as Node)) {
        setShowLocationSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (user) {
      setFormData({
        username: user.username || '',
        name: user.role === 'business' ? (user.companyName || user.username || '') : (user.username || ''),
        email: user.email || '',
        phone: user.phone || user.companyPhone || '',
        bio: user.bio || '',
        profilePic: user.profilePic || '',
        hqLocation: user.hqLocation || '',
        websiteUrl: user.websiteUrl || '',
        registrationNumber: user.registrationNumber || '',
        preferredLanguage: user.preferredLanguage || locale || 'en',
      });
      setSkills(user.skills || []);
    }
  }, [user?.id]);

  if (!user) return null;

  const isBusiness = user.role === 'business';
  const isVerified = Boolean(user.isVerified || user.verificationLabel === 'verified');
  const suggestedSkills = locale === 'en' ? COMMON_SKILLS_EN : COMMON_SKILLS_FR;

  const handleAddSkill = (skillToAdd?: string) => {
    const val = (skillToAdd || skillInput).trim();
    if (val && !skills.includes(val)) {
      setSkills([...skills, val]);
    }
    if (!skillToAdd) {
      setSkillInput('');
    }
  };

  const handleKeyDownSkill = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddSkill();
    }
  };

  const removeSkill = (sk: string) => {
    setSkills(skills.filter(s => s !== sk));
  };

  const resetAvatarToDefault = () => {
    const displayName = formData.name.trim() || user.username || 'User';
    const defaultPic = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=5C3A24&color=FAF3E7&size=256`;
    setFormData(prev => ({ ...prev, profilePic: defaultPic }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
        setFileError(
          locale === 'en'
            ? 'Only JPG, PNG, or WebP images are permitted.'
            : 'Seules les images JPG, PNG ou WebP sont autorisées.'
        );
        e.target.value = '';
        return;
      }
      if (file.size > 5 * 1024 * 1024) { 
        setFileError(locale === 'en' ? 'File too large (Max 5MB)' : 'Fichier trop volumineux (Max 5MB)');
        e.target.value = '';
        return;
      }
      setFileError('');
      
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 300;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_SIZE) {
              height = Math.round(height * (MAX_SIZE / width));
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width = Math.round(width * (MAX_SIZE / height));
              height = MAX_SIZE;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);

          // Compress to lightweight WebP (~15KB) with JPEG fallback
          const webpString = canvas.toDataURL('image/webp', 0.80);
          const base64String = webpString.startsWith('data:image/webp') ? webpString : canvas.toDataURL('image/jpeg', 0.75);
          setFormData(prev => ({ ...prev, profilePic: base64String }));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');

    const spamCheck = spam.validateBeforeSubmit(
      [formData.name, formData.bio, formData.hqLocation, ...skills],
      locale as 'en' | 'fr'
    );
    if (!spamCheck.ok) {
      setPassError(spamCheck.reason);
      return;
    }

    // Password / PIN validation
    if (passwords.newPass || passwords.confirmPass) {
      if (passwords.newPass.length < 4) {
        setPassError(locale === 'en' ? 'Password / PIN must be at least 4 characters' : 'Le mot de passe / code PIN doit comporter au moins 4 caractères');
        return;
      }
      if (passwords.newPass !== passwords.confirmPass) {
        setPassError(locale === 'en' ? 'Passwords / PINs do not match' : 'Les mots de passe / codes PIN ne correspondent pas');
        return;
      }
    }
    
    setLoading(true);
    
    try {
      const updateData: any = {
        bio: formData.bio || '',
        skills: skills,
        profilePic: formData.profilePic,
        phone: formData.phone || '',
        hqLocation: formData.hqLocation || '',
        preferredLanguage: formData.preferredLanguage as 'en' | 'fr',
      };

      if (formData.email && formData.email.trim().length > 0) {
        updateData.email = formData.email.trim();
      }
      
      if (isBusiness) {
        updateData.companyName = formData.name.trim();
        updateData.username = formData.name.trim();
        updateData.companyPhone = formData.phone.trim();
        updateData.phone = formData.phone.trim();
        updateData.websiteUrl = formData.websiteUrl.trim();
        updateData.registrationNumber = formData.registrationNumber.trim();
      } else {
        updateData.username = formData.name.trim();
      }

      // Include new password if set
      if (passwords.newPass) {
        updateData.password = passwords.newPass.trim();
      }

      const updatedUser = await backend.updateUserProfile(user.id, updateData, spamCheck.spamMeta);
      
      // Update global context immediately
      updateUserContext(updatedUser);

      // Broadcast profile update event across the window
      window.dispatchEvent(new CustomEvent('repara_profile_updated', { detail: { user: updatedUser } }));

      // Sync active language context if preferredLanguage changed
      if (updateData.preferredLanguage && updateData.preferredLanguage !== locale) {
        setLocale(updateData.preferredLanguage);
      }
      
      setToastMsg(locale === 'en' ? 'Account Details Saved Successfully!' : 'Modifications enregistrées avec succès !');
      
      // Clear sensitive password inputs
      setPasswords({ newPass: '', confirmPass: '' });

      setTimeout(() => {
        setToastMsg('');
        onClose();
      }, 1200);
      
    } catch (err: any) {
      console.error('Failed to update profile:', err);
      setPassError(err.message || (locale === 'en' ? 'Failed to update profile. Please try again.' : 'Échec de la mise à jour du profil.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0 }} 
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-espresso/80 backdrop-blur-sm"
    >
      <motion.div 
        initial={{ scale: 0.95, y: 15 }} 
        animate={{ scale: 1, y: 0 }} 
        exit={{ scale: 0.95, y: 15 }} 
        transition={{ type: "spring", stiffness: 320, damping: 28 }} 
        className="bg-cream w-full max-w-xl rounded-2xl sm:rounded-[28px] overflow-hidden shadow-2xl relative max-h-[92vh] flex flex-col border border-coffee/10"
      >
        
        {/* Success Toast */}
        <AnimatePresence>
          {toastMsg && (
            <motion.div 
              initial={{ y: -20, opacity: 0 }} 
              animate={{ y: 0, opacity: 1 }} 
              exit={{ y: -20, opacity: 0 }} 
              className="absolute top-4 left-1/2 -translate-x-1/2 bg-coffee text-cream px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl shadow-xl z-50 flex items-center gap-2.5 sm:gap-3 border border-gold/40 max-w-[calc(100vw-2rem)]"
            >
              <CheckCircle2 className="text-gold shrink-0" size={18} />
              <p className="text-xs sm:text-sm font-bold truncate">{toastMsg}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-coffee/10 shrink-0 bg-white/60">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-coffee text-cream flex items-center justify-center shadow-sm shrink-0">
              {isBusiness ? <Briefcase size={15} /> : <UserIcon size={15} />}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-coffee leading-tight">
                {locale === 'en' ? 'Account & Profile Settings' : 'Paramètres du Compte & Profil'}
              </h2>
              <p className="text-[10px] sm:text-[11px] text-coffee/60 font-medium">
                {isBusiness ? (locale === 'en' ? 'Business Account' : 'Compte Entreprise') : (locale === 'en' ? 'Specialist / Client Account' : 'Compte Spécialiste / Client')}
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose} 
            className="p-1.5 sm:p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/10 cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <div className="overflow-y-auto flex-1 px-3 sm:px-6 py-4 sm:py-5">
          <form onSubmit={handleSubmit} className="space-y-6">
            <HoneypotField value={spam.honeypot} onChange={spam.setHoneypot} fieldName="profile_hp" />
            
            {/* Avatar Section */}
            <div className="bg-white rounded-2xl p-4 border border-coffee/10 shadow-sm flex flex-col sm:flex-row items-center gap-4">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/png, image/jpeg, image/webp" 
                className="hidden" 
              />
              <div 
                className="relative group cursor-pointer shrink-0"
                onClick={() => fileInputRef.current?.click()}
                title={locale === 'en' ? 'Click to change photo' : 'Cliquez pour modifier la photo'}
              >
                <img 
                  src={formData.profilePic || `https://ui-avatars.com/api/?name=${encodeURIComponent(formData.name || 'User')}&background=5C3A24&color=FAF3E7`} 
                  alt="Avatar" 
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-coffee shadow-sm group-hover:opacity-90 transition-opacity" 
                />
                <div className="absolute inset-0 bg-coffee/60 rounded-2xl flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white">
                  <Upload size={20} />
                </div>
                {isVerified && (
                  <span className="absolute -bottom-1 -right-1">
                    <GoldenTick size={22} />
                  </span>
                )}
              </div>
              <div className="flex-1 text-center sm:text-left">
                <p className="text-sm font-bold text-coffee mb-1">
                  {isBusiness ? (locale === 'en' ? 'Company Logo' : 'Logo de l\'entreprise') : (locale === 'en' ? 'Profile Photo' : 'Photo de profil')}
                </p>
                <p className="text-xs text-coffee/60 mb-2">
                  {locale === 'en' ? 'Upload JPG or PNG. Auto-compressed for rapid loading.' : 'Formats JPG ou PNG. Optimisé pour un chargement rapide.'}
                </p>
                <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                  <button 
                    type="button" 
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs bg-coffee text-cream px-3 py-1.5 rounded-lg font-semibold hover:bg-espresso transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Upload size={13} />
                    {locale === 'en' ? 'Upload Image' : 'Téléverser'}
                  </button>
                  <button 
                    type="button" 
                    onClick={resetAvatarToDefault}
                    className="text-xs bg-coffee/10 text-coffee px-3 py-1.5 rounded-lg font-semibold hover:bg-coffee/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw size={13} />
                    {locale === 'en' ? 'Reset Avatar' : 'Réinitialiser'}
                  </button>
                </div>
                {fileError && <p className="text-xs font-bold text-red-500 mt-2">{fileError}</p>}
              </div>
            </div>

            {/* General Info Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-coffee mb-1.5">
                  {isBusiness ? (locale === 'en' ? 'Company Name' : 'Nom de l\'entreprise') : (locale === 'en' ? 'Full Name / Username' : 'Nom d\'utilisateur')}
                </label>
                <input 
                  type="text" 
                  required
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder={isBusiness ? "e.g. Douala Pro Services" : (locale === 'en' ? "e.g. Full Name" : "ex. Nom Complet")}
                  className="w-full bg-white border border-coffee/20 rounded-xl px-3.5 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm shadow-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-coffee mb-1.5 flex items-center gap-1">
                  <Phone size={12} className="text-coffee/60" />
                  {locale === 'en' ? 'Phone Number' : 'Numéro de téléphone'}
                </label>
                <input 
                  type="tel" 
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+237 6XX XX XX XX"
                  className="w-full bg-white border border-coffee/20 rounded-xl px-3.5 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm shadow-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-coffee mb-1.5 flex items-center gap-1">
                  <Mail size={12} className="text-coffee/60" />
                  {locale === 'en' ? 'Account Email' : 'Email du compte'}
                </label>
                <input 
                  type="email" 
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                  placeholder="contact@repara.app"
                  className="w-full bg-white border border-coffee/20 rounded-xl px-3.5 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm shadow-sm"
                />
                <span className="text-[10px] text-coffee/50 mt-0.5 block">
                  {locale === 'en' ? 'Used for notifications and account recovery' : 'Utilisé pour les notifications et la récupération'}
                </span>
              </div>

              <div className="relative" ref={locationContainerRef}>
                <label className="block text-xs font-bold text-coffee mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1">
                    <MapPin size={12} className="text-coffee/60" />
                    {locale === 'en' ? 'City / Location (All Cameroon)' : 'Ville / Localisation (Tout le Cameroun)'}
                  </span>
                  <span className="text-[10px] text-coffee/50 font-normal">
                    {locale === 'en' ? 'Type to search towns & regions' : 'Tapez pour suggérer villes et régions'}
                  </span>
                </label>
                <div className="relative">
                  <input 
                    type="text" 
                    list="cameroon-locations-all"
                    autoComplete="off"
                    value={formData.hqLocation}
                    onFocus={() => setShowLocationSuggestions(true)}
                    onChange={e => {
                      setFormData({ ...formData, hqLocation: e.target.value });
                      setShowLocationSuggestions(true);
                    }}
                    placeholder={locale === 'en' ? 'e.g. Douala, Yaoundé, Bafoussam, Bamenda...' : 'ex. Douala, Yaoundé, Bafoussam, Bamenda...'}
                    className="w-full bg-white border border-coffee/20 rounded-xl pl-9 pr-3.5 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm shadow-sm"
                  />
                  <MapPin size={15} className="absolute left-3 top-3 text-coffee/40 pointer-events-none" />
                </div>

                {/* Predictive Text Dropdown with all Cameroon Regions and Towns */}
                {showLocationSuggestions && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-coffee/15 rounded-xl shadow-xl z-50 max-h-60 overflow-y-auto divide-y divide-coffee/5">
                    {(() => {
                      const q = formData.hqLocation.trim().toLowerCase();
                      const filtered = q.length > 0
                        ? ALL_CAMEROON_LOCATIONS.filter(item => 
                            item.search.includes(q) || item.display.toLowerCase().includes(q)
                          ).slice(0, 9)
                        : ALL_CAMEROON_LOCATIONS.slice(0, 10);

                      if (filtered.length === 0) {
                        return (
                          <div className="px-3.5 py-3 text-xs text-coffee/60 italic text-center">
                            {locale === 'en' ? `Use custom location "${formData.hqLocation}"` : `Utiliser la localisation "${formData.hqLocation}"`}
                          </div>
                        );
                      }

                      return filtered.map((loc, idx) => (
                        <button
                          key={`${loc.display}-${idx}`}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setFormData(prev => ({ ...prev, hqLocation: loc.display }));
                            setShowLocationSuggestions(false);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-coffee/5 transition-colors flex items-center justify-between group cursor-pointer"
                        >
                          <div className="flex items-center gap-2 overflow-hidden">
                            <MapPin size={13} className={`shrink-0 ${loc.isCapital || loc.isRegionHeader ? 'text-amber-600' : 'text-coffee/40'} group-hover:text-coffee transition-colors`} />
                            <div className="truncate">
                              <span className="text-xs font-semibold text-coffee block truncate">
                                {loc.display}
                              </span>
                              <span className="text-[10px] text-coffee/50">
                                {loc.region} {loc.isCapital ? '• Regional Capital' : ''}
                              </span>
                            </div>
                          </div>
                          <ChevronRight size={13} className="text-coffee/30 group-hover:text-coffee shrink-0 ml-2" />
                        </button>
                      ));
                    })()}
                  </div>
                )}

                {/* Comprehensive Datalist with all 10 Regions and all main towns */}
                <datalist id="cameroon-locations-all">
                  {ALL_CAMEROON_LOCATIONS.map((loc, idx) => (
                    <option key={`dl-${idx}`} value={loc.display}>
                      {loc.region}
                    </option>
                  ))}
                </datalist>
              </div>
            </div>

            {/* Business Specific Fields */}
            {isBusiness && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/70 p-4 rounded-2xl border border-coffee/10">
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1.5 flex items-center gap-1">
                    <Globe size={12} className="text-coffee/60" />
                    {locale === 'en' ? 'Website URL' : 'Site Web'}
                  </label>
                  <input 
                    type="url" 
                    value={formData.websiteUrl}
                    onChange={e => setFormData({ ...formData, websiteUrl: e.target.value })}
                    placeholder="https://example.com"
                    className="w-full bg-white border border-coffee/20 rounded-xl px-3.5 py-2 text-coffee focus:outline-none focus:border-coffee font-medium text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-coffee mb-1.5 flex items-center gap-1">
                    <FileText size={12} className="text-coffee/60" />
                    {locale === 'en' ? 'Registration / RC Number' : 'Numéro RC / Registre'}
                  </label>
                  <input 
                    type="text" 
                    value={formData.registrationNumber}
                    onChange={e => setFormData({ ...formData, registrationNumber: e.target.value })}
                    placeholder="RC/DLA/2026/B/..."
                    className="w-full bg-white border border-coffee/20 rounded-xl px-3.5 py-2 text-coffee focus:outline-none focus:border-coffee font-medium text-sm"
                  />
                </div>
              </div>
            )}

            {/* Bio / About */}
            <div>
              <label className="block text-xs font-bold text-coffee mb-1.5">
                {isBusiness ? (locale === 'en' ? 'Company Description' : 'Description de l\'entreprise') : (locale === 'en' ? 'Bio & Professional Summary' : 'Bio & Résumé professionnel')}
              </label>
              <textarea 
                rows={3}
                value={formData.bio}
                onChange={e => setFormData({ ...formData, bio: e.target.value })}
                placeholder={isBusiness ? "Describe your enterprise services, fleet, and corporate client support..." : "Tell clients about your experience, certifications, and response time..."}
                className="w-full bg-white border border-coffee/20 rounded-xl px-3.5 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm resize-none shadow-sm"
              />
            </div>

            {/* Skills / Specialties */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-coffee flex items-center gap-1">
                  <Sparkles size={12} className="text-gold" />
                  {locale === 'en' ? 'Skills & Specialties' : 'Compétences & Métiers'}
                </label>
                <span className="text-[10px] text-coffee/50">
                  {skills.length} {locale === 'en' ? 'selected' : 'sélectionné(s)'}
                </span>
              </div>
              
              <div className="w-full bg-white border border-coffee/20 rounded-xl p-2.5 flex flex-wrap gap-1.5 focus-within:border-coffee focus-within:ring-1 focus-within:ring-coffee transition-all shadow-sm">
                {skills.map(sk => (
                  <span key={sk} className="bg-coffee text-cream font-medium px-2.5 py-1 rounded-lg text-xs flex items-center gap-1.5 shadow-xs">
                    {sk} 
                    <button 
                      type="button" 
                      onClick={() => removeSkill(sk)} 
                      className="hover:text-red-300 transition-colors cursor-pointer"
                    >
                      <X size={12}/>
                    </button>
                  </span>
                ))}
                <div className="flex items-center gap-2 flex-1 min-w-[140px]">
                  <input 
                    type="text" 
                    value={skillInput}
                    onChange={e => setSkillInput(e.target.value)}
                    onKeyDown={handleKeyDownSkill}
                    placeholder={locale === 'en' ? 'Add skill & press Enter...' : 'Ajouter un métier & Entrée...'}
                    className="flex-1 outline-none text-xs font-medium text-coffee bg-transparent py-1 px-1"
                  />
                  {skillInput.trim() && (
                    <button
                      type="button"
                      onClick={() => handleAddSkill()}
                      className="text-[10px] font-bold bg-coffee/10 hover:bg-coffee/20 text-coffee px-2 py-1 rounded cursor-pointer"
                    >
                      + Add
                    </button>
                  )}
                </div>
              </div>

              {/* Quick suggestion chips */}
              <div className="mt-2 flex flex-wrap gap-1.5 items-center">
                <span className="text-[10px] text-coffee/50 font-medium mr-1">
                  {locale === 'en' ? 'Suggestions:' : 'Suggestions :'}
                </span>
                {suggestedSkills.filter(s => !skills.includes(s)).slice(0, 5).map(chip => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleAddSkill(chip)}
                    className="text-[10px] bg-coffee/5 hover:bg-coffee/15 text-coffee/80 hover:text-coffee px-2 py-0.5 rounded-md font-medium border border-coffee/10 transition-colors cursor-pointer"
                  >
                    + {chip}
                  </button>
                ))}
              </div>
            </div>

            {/* Language Preference */}
            <div>
              <label className="block text-xs font-bold text-coffee mb-1.5">
                {locale === 'en' ? 'Preferred Language' : 'Langue Préférée'}
              </label>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, preferredLanguage: 'en' })}
                  className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    formData.preferredLanguage === 'en' 
                      ? 'bg-coffee text-cream border-coffee shadow-sm' 
                      : 'bg-white text-coffee/70 border-coffee/20 hover:border-coffee/40'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, preferredLanguage: 'fr' })}
                  className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                    formData.preferredLanguage === 'fr' 
                      ? 'bg-coffee text-cream border-coffee shadow-sm' 
                      : 'bg-white text-coffee/70 border-coffee/20 hover:border-coffee/40'
                  }`}
                >
                  Français
                </button>
              </div>
            </div>

            {/* Verification Status Card */}
            <div className={`rounded-2xl p-4 border shadow-sm ${isVerified ? 'bg-gradient-to-r from-amber-50 to-yellow-50 border-amber-300' : 'bg-white border-coffee/10'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isVerified ? 'bg-amber-100 border border-amber-300' : 'bg-coffee/10 text-coffee'
                  }`}>
                    {isVerified ? (
                      <GoldenTick size={26} />
                    ) : (
                      <ShieldCheck size={22} className="text-coffee/60" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className="text-xs font-bold text-coffee flex items-center gap-1.5">
                        {isVerified ? (
                          locale === 'en' ? 'Verified Account' : 'Compte Vérifié'
                        ) : user.verificationLabel === 'pending' ? (
                          locale === 'en' ? 'Verification In Review' : 'Vérification en cours'
                        ) : user.verificationLabel === 'rejected' ? (
                          locale === 'en' ? 'Verification Declined' : 'Vérification Rejetée'
                        ) : (
                          locale === 'en' ? 'Standard Account (Unverified)' : 'Compte Standard (Non vérifié)'
                        )}
                      </p>
                      {isVerified && <GoldenTickBadge size="sm" locale={locale as any} />}
                    </div>
                    <p className="text-[11px] text-coffee/60">
                      {isVerified
                        ? (locale === 'en' ? 'You have the active Golden Tick badge and full platform trust.' : 'Vous disposez de la Coche Dorée active et de la confiance de la plateforme.')
                        : user.verificationLabel === 'pending'
                        ? (locale === 'en' ? 'Your ID & face scan are pending admin approval.' : 'Vos pièces et votre scan facial sont en cours d\'examen par l\'administration.')
                        : user.verificationLabel === 'rejected'
                        ? (locale === 'en' ? 'Your verification request was rejected. Please review details and try again.' : 'Votre demande a été rejetée. Veuillez revoir vos pièces et réessayer.')
                        : (locale === 'en' ? 'Submit ID & selfie video to get the Golden Tick.' : 'Soumettez vos pièces d\'identité pour la coche dorée.')}
                    </p>
                  </div>
                </div>

                {/* 4-State Verification Action Button */}
                {isVerified ? (
                  <button 
                    type="button" 
                    disabled
                    className="bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shrink-0 shadow-sm opacity-90 cursor-default"
                  >
                    <GoldenTick size={15} />
                    {locale === 'en' ? 'Verified' : 'Vérifié'}
                  </button>
                ) : user.verificationLabel === 'pending' ? (
                  <button 
                    type="button" 
                    disabled
                    className="bg-amber-500/10 text-amber-700 border border-amber-500/30 text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 shrink-0 cursor-default animate-pulse"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                    {locale === 'en' ? 'Pending' : 'En attente'}
                  </button>
                ) : user.verificationLabel === 'rejected' ? (
                  <button 
                    type="button" 
                    onClick={() => setShowVerificationModal(true)} 
                    className="bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors shrink-0 shadow-sm cursor-pointer flex items-center gap-1.5 active:scale-95"
                  >
                    <RefreshCw size={13} />
                    {locale === 'en' ? 'Try Again' : 'Réessayer'}
                  </button>
                ) : (
                  <button 
                    type="button" 
                    onClick={() => setShowVerificationModal(true)} 
                    className="bg-gold hover:bg-gold/80 text-coffee-dark text-xs font-bold px-3.5 py-2 rounded-xl transition-colors shrink-0 shadow-sm cursor-pointer active:scale-95"
                  >
                    {locale === 'en' ? 'Get Verified' : 'Vérifier'}
                  </button>
                )}
              </div>
            </div>

            {/* Security / PIN & Password Section */}
            <div className="bg-white rounded-2xl p-4 border border-coffee/10 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock size={15} className="text-coffee/70" />
                  <h3 className="text-xs font-bold text-coffee">
                    {locale === 'en' ? 'Change PIN / Password' : 'Modifier le code PIN / Mot de passe'}
                  </h3>
                </div>
                <span className="text-[10px] text-coffee/50">
                  {locale === 'en' ? 'Leave empty to keep current PIN' : 'Laisser vide pour ne pas modifier'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="relative">
                  <input 
                    type={showPass ? 'text' : 'password'} 
                    placeholder={locale === 'en' ? 'New PIN / Password (min 4 chars)' : 'Nouveau PIN / mot de passe (min 4 car.)'}
                    value={passwords.newPass}
                    onChange={e => setPasswords({ ...passwords, newPass: e.target.value })}
                    className="w-full bg-cream-alt border border-coffee/20 rounded-xl px-3.5 py-2 text-coffee focus:outline-none focus:border-coffee text-xs font-medium pr-9"
                  />
                  <button 
                    type="button" 
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-coffee/50 hover:text-coffee"
                  >
                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <div>
                  <input 
                    type={showPass ? 'text' : 'password'} 
                    placeholder={locale === 'en' ? 'Confirm New Password' : 'Confirmer le mot de passe'}
                    value={passwords.confirmPass}
                    onChange={e => setPasswords({ ...passwords, confirmPass: e.target.value })}
                    className="w-full bg-cream-alt border border-coffee/20 rounded-xl px-3.5 py-2 text-coffee focus:outline-none focus:border-coffee text-xs font-medium"
                  />
                </div>
              </div>

              {passError && (
                <p className="text-xs font-bold text-red-500 bg-red-50 p-2.5 rounded-lg border border-red-200">
                  {passError}
                </p>
              )}
            </div>

            {/* Submit & Cancel Actions */}
            <div className="pt-2 flex items-center gap-3">
              <button 
                type="button" 
                onClick={onClose}
                disabled={loading}
                className="flex-1 py-3 px-4 rounded-xl border border-coffee/20 hover:bg-coffee/5 text-coffee font-bold text-xs sm:text-sm transition-colors cursor-pointer"
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button 
                type="submit" 
                disabled={loading}
                className="flex-[2] bg-coffee text-cream font-bold py-3 px-5 rounded-xl hover:bg-espresso transition-all disabled:opacity-70 flex justify-center items-center shadow-md hover:shadow-lg cursor-pointer text-xs sm:text-sm"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-cream border-t-transparent rounded-full animate-spin"></span>
                    <span>{locale === 'en' ? 'Saving changes...' : 'Enregistrement...'}</span>
                  </span>
                ) : (
                  <span>{locale === 'en' ? 'Save Changes' : 'Enregistrer les modifications'}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </motion.div>

      {/* Verification Wizard modal */}
      {showVerificationModal && (
        <VerificationModal onClose={() => setShowVerificationModal(false)} />
      )}
    </motion.div>
  );
};
