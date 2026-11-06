import React, { useState, useRef, useEffect } from 'react';
import { X, Save, Sparkles, FileVideo, Image as ImageIcon, Plus, Trash2, Infinity as InfinityIcon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { GigMedia, GigPackage, GigType, PackageTier, ServiceGig } from '../services/types';
import { motion } from 'motion/react';

const DIGITAL_CATEGORIES = [
  { en: 'Graphic Design', fr: 'Design Graphique' },
  { en: 'Web & App Dev', fr: 'Dev Web & App' },
  { en: 'Writing & Translation', fr: 'Rédaction & Traduction' },
  { en: 'Digital Marketing', fr: 'Marketing Digital' },
  { en: 'Video & Audio Editing', fr: 'Montage Vidéo & Audio' },
  { en: 'Virtual Assistance', fr: 'Assistance Virtuelle' },
  { en: 'Business & Legal Consulting', fr: 'Conseil Juridique & Affaires' },
];

const LOCAL_CATEGORIES = [
  { en: 'Home Repair & Maintenance', fr: 'Réparation & Entretien Domicile' },
  { en: 'Tailoring / Couture', fr: 'Couture' },
  { en: 'Beauty & Grooming', fr: 'Beauté & Soins' },
  { en: 'Events', fr: 'Événements' },
  { en: 'Tutoring / Exam Prep', fr: 'Tutorat / Préparation Examens' },
  { en: 'Moving & Errands', fr: 'Déménagement & Courses' },
  { en: 'Automotive / Moto Repair', fr: 'Réparation Auto / Moto' },
];

const MAX_MEDIA = 2;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const emptyPackage = (tier: PackageTier): GigPackage => ({
  tier,
  name_en: tier === 'basic' ? 'Basic' : tier === 'standard' ? 'Standard' : 'Premium',
  name_fr: tier === 'basic' ? 'Basique' : tier === 'standard' ? 'Standard' : 'Premium',
  description_en: '',
  description_fr: '',
  price: 0,
  deliveryDays: 3,
  revisions: 1,
});

/** Compresses an image client-side (matches the app's existing upload pattern -
 *  media is stored inline as a data URL, no separate object storage yet). */
const readAndCompress = (file: File): Promise<GigMedia> => {
  return new Promise((resolve, reject) => {
    const type: 'image' | 'video' = file.type.startsWith('video/') ? 'video' : 'image';
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onloadend = () => {
      if (type === 'video') {
        resolve({ url: reader.result as string, type });
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 900;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > MAX_SIZE) { height *= MAX_SIZE / width; width = MAX_SIZE; }
        } else {
          if (height > MAX_SIZE) { width *= MAX_SIZE / height; height = MAX_SIZE; }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        resolve({ url: canvas.toDataURL('image/jpeg', 0.82), type });
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
};

export const CreateGigModal = ({ onClose, onGigCreated, existingGig }: { onClose: () => void, onGigCreated?: () => void, existingGig?: ServiceGig | null }) => {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [gigType, setGigType] = useState<GigType>('digital');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [serviceRadius, setServiceRadius] = useState('10');
  const [media, setMedia] = useState<GigMedia[]>([]);
  const [packages, setPackages] = useState<GigPackage[]>([emptyPackage('basic')]);
  const [fileError, setFileError] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);

  const categories = gigType === 'digital' ? DIGITAL_CATEGORIES : LOCAL_CATEGORIES;

  useEffect(() => {
    if (existingGig) {
      setGigType(existingGig.gigType || 'digital');
      setTitle(locale === 'en' ? existingGig.title_en : existingGig.title_fr);
      setCategory(existingGig.category_en);
      setDescription(locale === 'en' ? existingGig.description_en : existingGig.description_fr);
      setMedia(existingGig.media?.length ? existingGig.media : []);
      setPackages(existingGig.packages?.length ? existingGig.packages : [emptyPackage('basic')]);
      if (existingGig.serviceRadius) setServiceRadius(String(existingGig.serviceRadius));
    }
  }, [existingGig, locale]);

  // Local services only ever have one fixed-price entry - force that shape
  // whenever the toggle switches to 'local'.
  useEffect(() => {
    if (gigType === 'local' && packages.length > 1) {
      setPackages([packages[0]]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gigType]);

  const updatePackage = (tier: PackageTier, patch: Partial<GigPackage>) => {
    setPackages(prev => prev.map(p => p.tier === tier ? { ...p, ...patch } : p));
  };

  const addTier = (tier: PackageTier) => {
    setPackages(prev => [...prev, emptyPackage(tier)]);
  };

  const removeTier = (tier: PackageTier) => {
    setPackages(prev => prev.filter(p => p.tier !== tier));
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return;
    setFileError('');
    const remaining = MAX_MEDIA - media.length;
    if (remaining <= 0) {
      setFileError(locale === 'en' ? `Max ${MAX_MEDIA} media files` : `Maximum ${MAX_MEDIA} fichiers média`);
      return;
    }
    const toProcess = Array.from(files).slice(0, remaining);
    for (const file of toProcess) {
      if (!['image/jpeg', 'image/png', 'video/mp4'].includes(file.type)) {
        setFileError(locale === 'en' ? 'Unsupported file format' : 'Format non supporté');
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setFileError(locale === 'en' ? 'File too large (Max 2MB)' : 'Fichier trop volumineux (Max 2MB)');
        continue;
      }
      try {
        const item = await readAndCompress(file);
        setMedia(prev => prev.length < MAX_MEDIA ? [...prev, item] : prev);
      } catch {
        setFileError(locale === 'en' ? 'Could not process file' : 'Impossible de traiter le fichier');
      }
    }
  };

  const removeMedia = (idx: number) => setMedia(prev => prev.filter((_, i) => i !== idx));

  const handleAiGenerate = () => {
    if (!title || !category || media.length >= MAX_MEDIA) return;
    setAiGenerating(true);
    setTimeout(() => {
      setMedia(prev => [...prev, { url: `https://images.unsplash.com/photo-1581092921461-eab62e97a780?q=80&w=2070&auto=format&fit=crop`, type: 'image' }]);
      setAiGenerating(false);
    }, 1500);
  };

  const onDragOver = (e: React.DragEvent) => e.preventDefault();
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (media.length === 0) {
      setFileError(locale === 'en' ? 'Add at least one photo or video' : 'Ajoutez au moins une photo ou vidéo');
      return;
    }
    if (!packages[0]?.price) {
      setFileError(locale === 'en' ? 'Set a price for the Basic package' : 'Définissez un prix pour le forfait Basique');
      return;
    }
    setLoading(true);

    try {
      const gigData: Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'> = {
        sellerId: user.id,
        gigType,
        title_en: title,
        title_fr: title, // Simplified, in reality would have proper translations
        category_en: category,
        category_fr: categories.find(c => c.en === category)?.fr || category,
        description_en: description,
        description_fr: description,
        packages,
        media,
        ...(gigType === 'local' ? { serviceRadius: Number(serviceRadius) || 0 } : {}),
      };

      if (existingGig) {
        await backend.updateGig(existingGig.id, gigData);
      } else {
        await backend.createGig(gigData);
      }
      if (onGigCreated) onGigCreated();
      onClose();
    } catch (err) {
      console.error('Failed to create/edit gig', err);
    } finally {
      setLoading(false);
    }
  };

  const tierLabel = (tier: PackageTier) => {
    const map = { basic: locale === 'en' ? 'Basic' : 'Basique', standard: 'Standard', premium: 'Premium' };
    return map[tier];
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso/80 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "spring", stiffness: 300, damping: 25 }} className="bg-cream w-full max-w-2xl rounded-[24px] overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between p-6 border-b border-coffee/10 shrink-0">
          <h2 className="text-xl font-display font-bold text-coffee">
            {existingGig
              ? (locale === 'en' ? 'Edit Gig' : 'Modifier le service')
              : (locale === 'en' ? 'Create New Gig' : 'Créer un nouveau service')
            }
          </h2>
          <button onClick={onClose} className="p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-5">

          {/* Gig type */}
          <div>
            <label className="block text-sm font-bold text-coffee mb-2">
              {locale === 'en' ? 'Gig Type' : 'Type de service'}
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(['digital', 'local'] as GigType[]).map(gt => (
                <button
                  key={gt}
                  type="button"
                  onClick={() => { setGigType(gt); setCategory(''); }}
                  className={`py-3 rounded-xl text-sm font-bold border-2 transition-colors ${gigType === gt ? 'bg-coffee text-cream border-coffee' : 'bg-white text-coffee/70 border-coffee/15 hover:border-coffee/40'}`}
                >
                  {gt === 'digital'
                    ? (locale === 'en' ? 'Digital Gig' : 'Gig Numérique')
                    : (locale === 'en' ? 'Local Service' : 'Service Local')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-coffee mb-1">
              {locale === 'en' ? 'Gig Title' : 'Titre du service'}
            </label>
            <input required type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder={locale === 'en' ? 'e.g. Expert AC Repair and Maintenance' : 'ex. Réparation et entretien experts de climatiseurs'} className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coffee transition-all text-coffee placeholder-coffee/40" />
          </div>

          <div>
            <label className="block text-sm font-bold text-coffee mb-1">
              {locale === 'en' ? 'Category' : 'Catégorie'}
            </label>
            <select required value={category} onChange={e => setCategory(e.target.value)} className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coffee transition-all text-coffee">
              <option value="">{locale === 'en' ? 'Select a category...' : 'Sélectionnez une catégorie...'}</option>
              {categories.map(c => (
                <option key={c.en} value={c.en}>{locale === 'en' ? c.en : c.fr}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-coffee mb-1">
              {locale === 'en' ? 'Description' : 'Description'}
            </label>
            <textarea required value={description} onChange={e => setDescription(e.target.value)} rows={4} placeholder={locale === 'en' ? 'Describe what you offer in this gig...' : 'Décrivez ce que vous offrez dans ce service...'} className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coffee transition-all text-coffee placeholder-coffee/40 resize-none"></textarea>
          </div>

          {gigType === 'local' && (
            <div>
              <label className="block text-sm font-bold text-coffee mb-1">
                {locale === 'en' ? 'Service Radius (km)' : 'Rayon de service (km)'}
              </label>
              <input type="number" min="0" value={serviceRadius} onChange={e => setServiceRadius(e.target.value)} className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coffee transition-all text-coffee" />
            </div>
          )}

          {/* Packages */}
          <div>
            <label className="block text-sm font-bold text-coffee mb-2">
              {gigType === 'digital'
                ? (locale === 'en' ? 'Packages' : 'Forfaits')
                : (locale === 'en' ? 'Starting Price' : 'Prix de départ')}
            </label>
            <div className="space-y-3">
              {packages.map(pkg => (
                <div key={pkg.tier} className="bg-white border border-coffee/15 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-gold">{tierLabel(pkg.tier)}</span>
                    {pkg.tier !== 'basic' && (
                      <button type="button" onClick={() => removeTier(pkg.tier)} className="text-coffee/40 hover:text-red-500 transition-colors">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                  {gigType === 'digital' && (
                    <input
                      type="text"
                      value={locale === 'en' ? pkg.name_en : pkg.name_fr}
                      onChange={e => updatePackage(pkg.tier, locale === 'en' ? { name_en: e.target.value } : { name_fr: e.target.value })}
                      placeholder={locale === 'en' ? 'Package name' : 'Nom du forfait'}
                      className="w-full bg-cream-alt/60 border border-coffee/10 rounded-lg px-3 py-1.5 text-sm text-coffee"
                    />
                  )}
                  <textarea
                    value={locale === 'en' ? pkg.description_en : pkg.description_fr}
                    onChange={e => updatePackage(pkg.tier, locale === 'en' ? { description_en: e.target.value } : { description_fr: e.target.value })}
                    rows={2}
                    placeholder={locale === 'en' ? 'What\'s included in this tier...' : 'Ce qui est inclus dans ce forfait...'}
                    className="w-full bg-cream-alt/60 border border-coffee/10 rounded-lg px-3 py-1.5 text-sm text-coffee resize-none"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-coffee/50 uppercase">{locale === 'en' ? 'Price (FCFA)' : 'Prix (FCFA)'}</label>
                      <input required type="number" min="0" value={pkg.price || ''} onChange={e => updatePackage(pkg.tier, { price: Number(e.target.value) })} className="w-full bg-cream-alt/60 border border-coffee/10 rounded-lg px-2 py-1.5 text-sm text-coffee mt-0.5" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-coffee/50 uppercase">{locale === 'en' ? 'Delivery (days)' : 'Livraison (jours)'}</label>
                      <input required type="number" min="1" value={pkg.deliveryDays || ''} onChange={e => updatePackage(pkg.tier, { deliveryDays: Number(e.target.value) })} className="w-full bg-cream-alt/60 border border-coffee/10 rounded-lg px-2 py-1.5 text-sm text-coffee mt-0.5" />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-coffee/50 uppercase flex items-center gap-1">{locale === 'en' ? 'Revisions' : 'Révisions'}</label>
                      {pkg.revisions === -1 ? (
                        <button type="button" onClick={() => updatePackage(pkg.tier, { revisions: 1 })} className="w-full flex items-center justify-center gap-1 bg-cream-alt/60 border border-coffee/10 rounded-lg px-2 py-1.5 text-sm text-coffee mt-0.5">
                          <InfinityIcon size={14} />
                        </button>
                      ) : (
                        <input type="number" min="0" value={pkg.revisions} onChange={e => updatePackage(pkg.tier, { revisions: Number(e.target.value) })} className="w-full bg-cream-alt/60 border border-coffee/10 rounded-lg px-2 py-1.5 text-sm text-coffee mt-0.5" />
                      )}
                    </div>
                  </div>
                  {gigType === 'digital' && (
                    <label className="flex items-center gap-1.5 text-xs text-coffee/60">
                      <input type="checkbox" checked={pkg.revisions === -1} onChange={e => updatePackage(pkg.tier, { revisions: e.target.checked ? -1 : 1 })} />
                      {locale === 'en' ? 'Unlimited revisions' : 'Révisions illimitées'}
                    </label>
                  )}
                </div>
              ))}
            </div>

            {gigType === 'digital' && (
              <div className="flex gap-2 mt-3">
                {!packages.some(p => p.tier === 'standard') && (
                  <button type="button" onClick={() => addTier('standard')} className="flex items-center gap-1 text-xs font-bold text-coffee bg-coffee/5 hover:bg-coffee/10 px-3 py-1.5 rounded-lg transition-colors">
                    <Plus size={13} /> {locale === 'en' ? 'Add Standard' : 'Ajouter Standard'}
                  </button>
                )}
                {!packages.some(p => p.tier === 'premium') && (
                  <button type="button" onClick={() => addTier('premium')} className="flex items-center gap-1 text-xs font-bold text-coffee bg-coffee/5 hover:bg-coffee/10 px-3 py-1.5 rounded-lg transition-colors">
                    <Plus size={13} /> {locale === 'en' ? 'Add Premium' : 'Ajouter Premium'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Media gallery */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-bold text-coffee">
                {locale === 'en' ? `Gallery (${media.length}/${MAX_MEDIA})` : `Galerie (${media.length}/${MAX_MEDIA})`}
              </label>
              <button
                type="button"
                onClick={handleAiGenerate}
                disabled={!title || !category || aiGenerating || media.length >= MAX_MEDIA}
                className="flex items-center gap-1.5 text-xs font-bold text-gold hover:text-gold/80 transition-colors disabled:opacity-50"
              >
                <Sparkles size={14} />
                {aiGenerating
                  ? (locale === 'en' ? 'Generating...' : 'Génération...')
                  : (locale === 'en' ? 'AI Generate' : 'Générer avec IA')}
              </button>
            </div>

            {media.length > 0 && (
              <div className="grid grid-cols-2 gap-2 mb-3">
                {media.map((m, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-coffee/20 aspect-square group">
                    {m.type === 'image' ? (
                      <img src={m.url} alt={`Media ${idx + 1}`} className="w-full h-full object-cover" />
                    ) : (
                      <video src={m.url} className="w-full h-full object-cover" />
                    )}
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 bg-coffee text-cream text-[10px] font-bold px-1.5 py-0.5 rounded">
                        {locale === 'en' ? 'Cover' : 'Couverture'}
                      </span>
                    )}
                    <button type="button" onClick={() => removeMedia(idx)} className="absolute top-1 right-1 bg-red-500/90 hover:bg-red-500 text-white rounded-full p-1 transition-colors">
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {media.length < MAX_MEDIA && (
              <div
                onDragOver={onDragOver}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[#4B3027] rounded-xl p-6 flex flex-col items-center justify-center bg-white text-[#4B3027]/80 hover:bg-cream-alt transition-colors cursor-pointer"
              >
                <input type="file" multiple ref={fileInputRef} onChange={e => handleFiles(e.target.files)} accept="image/png, image/jpeg, video/mp4" className="hidden" />
                {aiGenerating ? (
                  <div className="flex flex-col items-center">
                    <span className="w-8 h-8 border-4 border-gold border-t-transparent rounded-full animate-spin mb-3"></span>
                    <p className="text-sm font-medium text-gold">{locale === 'en' ? 'Creating magic...' : 'Création magique...'}</p>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2 mb-2 text-[#4B3027]">
                      <ImageIcon size={24} />
                      <FileVideo size={24} />
                    </div>
                    <p className="text-sm font-bold">{locale === 'en' ? 'Click to upload or drag & drop' : 'Cliquez pour télécharger ou glisser-déposer'}</p>
                    <p className="text-xs mt-1 font-medium opacity-70">.JPG, .PNG, .MP4 ({locale === 'en' ? 'Max 2MB each' : 'Max 2Mo chacun'})</p>
                  </>
                )}
              </div>
            )}
            {fileError && <p className="text-sm font-bold text-red-500 mt-2">{fileError}</p>}
          </div>

          <div className="pt-4 border-t border-coffee/10 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="px-5 py-2 text-sm font-bold text-coffee/60 hover:text-coffee transition-colors">
              {locale === 'en' ? 'Cancel' : 'Annuler'}
            </button>
            <button type="submit" disabled={loading} className="flex items-center gap-2 px-6 py-2 bg-coffee text-cream text-sm font-bold rounded-xl hover:bg-espresso transition-colors disabled:opacity-70">
              {loading ? (
                <span className="w-4 h-4 border-2 border-cream border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <Save size={16} />
              )}
              {existingGig
                ? (locale === 'en' ? 'Save Changes' : 'Sauvegarder les modifications')
                : (locale === 'en' ? 'Publish Gig' : 'Publier le service')
              }
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
