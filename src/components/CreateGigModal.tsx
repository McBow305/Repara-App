import React, { useState, useRef, useEffect } from 'react';
import { X, Save, Sparkles, FileVideo, Image as ImageIcon, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { ServiceGig } from '../services/types';
import { translateTextToLocale, translateCategory, getLocalizedGig } from '../services/gigTranslator';
import { motion, AnimatePresence } from 'motion/react';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';

export const POPULAR_CATEGORIES = [
  { value: 'Plumber', en: 'Plumber', fr: 'Plombier' },
  { value: 'Electrician', en: 'Electrician', fr: 'Électricien' },
  { value: 'AC Technician', en: 'AC & Refrigeration', fr: 'Climatisation & Froid' },
  { value: 'Carpenter', en: 'Carpentry & Woodwork', fr: 'Menuiserie & Bois' },
  { value: 'Mason', en: 'Masonry & Construction', fr: 'Maçonnerie & Gros Œuvre' },
  { value: 'Painter', en: 'Painting & Finishing', fr: 'Peinture & Finition' },
  { value: 'Tiler', en: 'Tiling & Flooring', fr: 'Carrelage & Revêtement' },
  { value: 'Welder', en: 'Welding & Metalwork', fr: 'Soudure & Métallerie' },
  { value: 'Generator Repair', en: 'Generator Repair', fr: 'Groupes Électrogènes' },
  { value: 'Solar Panels', en: 'Solar Panels & Inverters', fr: 'Panneaux Solaires & Onduleurs' },
  { value: 'Mechanic (Auto/Bike)', en: 'Mechanic (Auto/Bike)', fr: 'Mécanicien (Auto/Moto)' },
  { value: 'Cleaner', en: 'Cleaning & Janitorial', fr: 'Nettoyage & Entretien' },
  { value: 'Tailor', en: 'Tailor & Fashion', fr: 'Tailleur & Couture' },
  { value: 'General Helper', en: 'General Helper & Handyman', fr: 'Aide Générale & Bricolage' },
];

export const CreateGigModal = ({ onClose, onGigCreated, existingGig }: { onClose: () => void, onGigCreated?: () => void, existingGig?: ServiceGig | null }) => {
  const { locale } = useLanguage();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [successToast, setSuccessToast] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState<{ url: string, type: 'image' | 'video' } | null>(null);
  const [fileError, setFileError] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const spam = useSpamGuard({ minDwellMs: 300, cooldownMs: 900 });

  useEffect(() => {
    if (existingGig) {
      const localized = getLocalizedGig(existingGig, locale);
      setTitle(localized.title);
      setCategory(existingGig.category_en || existingGig.category_fr || '');
      setPrice(
        existingGig.price !== undefined && existingGig.price !== null
          ? existingGig.price.toString()
          : ''
      );
      setDescription(localized.description);
      if (existingGig.mediaUrl) {
        setCoverImage({ 
          url: existingGig.mediaUrl, 
          type: existingGig.mediaType === 'video' || existingGig.mediaUrl.endsWith('.mp4') ? 'video' : 'image' 
        });
      }
    }
  }, [existingGig, locale]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFileError('');

    const spamCheck = spam.validateBeforeSubmit([title, description, category], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setFileError(spamCheck.reason);
      return;
    }

    setLoading(true);
    
    try {
      const titleEn = locale === 'en' ? title : translateTextToLocale(title, 'en');
      const titleFr = locale === 'fr' ? title : translateTextToLocale(title, 'fr');
      const descEn = locale === 'en' ? description : translateTextToLocale(description, 'en');
      const descFr = locale === 'fr' ? description : translateTextToLocale(description, 'fr');
      const catEn = translateCategory(category, 'en');
      const catFr = translateCategory(category, 'fr');

      const gigData: Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'> = {
        sellerId: user.id,
        title_en: titleEn,
        title_fr: titleFr,
        category_en: catEn,
        category_fr: catFr,
        description_en: descEn,
        description_fr: descFr,
        price: Number(price) || 0,
        mediaUrl: coverImage?.url || 'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fm=webp&fit=crop&q=78&w=960',
        mediaType: coverImage?.type || 'image',
        size: existingGig?.size || 10,
      };

      if (existingGig) {
        await backend.updateGig(existingGig.id, gigData, spamCheck.spamMeta, {
          sourceLocale: locale,
          autoTranslate: true,
        });
      } else {
        await backend.createGig(gigData, spamCheck.spamMeta, {
          sourceLocale: locale,
          autoTranslate: true,
        });
      }

      setSuccessToast(
        existingGig
          ? (locale === 'en' ? 'Gig updated successfully!' : 'Service mis à jour avec succès !')
          : (locale === 'en' ? 'Gig published successfully!' : 'Service publié avec succès !')
      );

      if (onGigCreated) onGigCreated();
      setTimeout(() => {
        onClose();
      }, 700);
    } catch (e: any) {
      console.error('Failed to create/edit gig', e);
      setFileError(e.message || (locale === 'en' ? 'Failed to save gig. Please try again.' : 'Échec de l\'enregistrement du service.'));
    } finally {
      setLoading(false);
    }
  };

  const handleAiGenerate = () => {
    if(!title || !category) return;
    setAiGenerating(true);
    // Simulate AI generation delay
    setTimeout(() => {
      // In a real app we'd call an image generation API. We simulate using a placeholder.
      setCoverImage({ url: `https://images.unsplash.com/photo-1581092921461-eab62e97a780?q=78&w=1200&fm=webp&auto=format&fit=crop`, type: 'image' });
      setAiGenerating(false);
    }, 2000);
  };

  const processMediaFile = (file: File) => {
    const allowedImages = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const allowedVideos = ['video/mp4', 'video/webm', 'video/quicktime'];
    if (!allowedImages.includes(file.type) && !allowedVideos.includes(file.type)) {
      setFileError(
        locale === 'en'
          ? 'Unsupported file format. Please upload JPG, PNG, WebP, MP4, or WebM.'
          : 'Format non supporté. Utilisez JPG, PNG, WebP, MP4 ou WebM.'
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFileError(locale === 'en' ? 'File too large (Max 15MB)' : 'Fichier trop volumineux (Max 15MB)');
      return;
    }
    const isVideo = file.type.startsWith('video/');
    setFileError('');

    if (isVideo) {
      // Create thumbnail from video and safely handle video storage
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      const objectUrl = URL.createObjectURL(file);
      video.src = objectUrl;

      video.onloadeddata = () => {
        video.currentTime = Math.min(1.0, (video.duration || 1) / 2);
      };

      video.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 640;
          let width = video.videoWidth || 640;
          let height = video.videoHeight || 360;

          if (width > MAX_SIZE) {
            height = Math.round(height * (MAX_SIZE / width));
            width = MAX_SIZE;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(video, 0, 0, width, height);
          const webpThumb = canvas.toDataURL('image/webp', 0.78);
          const thumbUrl = webpThumb.startsWith('data:image/webp') ? webpThumb : canvas.toDataURL('image/jpeg', 0.75);

          if (file.size <= 450 * 1024) {
            const reader = new FileReader();
            reader.onloadend = () => {
              setCoverImage({ url: reader.result as string, type: 'video' });
            };
            reader.readAsDataURL(file);
          } else {
            // For larger videos, store the high-res generated thumbnail preview to stay within document limits
            setCoverImage({ url: thumbUrl, type: 'video' });
          }
        } catch (err) {
          console.error('Video thumbnail extraction error:', err);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };

      video.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        setFileError(locale === 'en' ? 'Could not read video file.' : 'Impossible de lire le fichier vidéo.');
      };
    } else {
      // Process photo: resize to max 640px and compress to 0.70 JPEG (~40KB)
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 640;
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
          const webpUrl = canvas.toDataURL('image/webp', 0.78);
          setCoverImage({ url: webpUrl.startsWith('data:image/webp') ? webpUrl : canvas.toDataURL('image/jpeg', 0.72), type: 'image' });
        };
        img.onerror = () => {
          setFileError(locale === 'en' ? 'Could not load image.' : 'Impossible de charger l\'image.');
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processMediaFile(file);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
        setFileError(locale === 'en' ? 'Unsupported file format' : 'Format non supporté');
        return;
      }
      processMediaFile(file);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-espresso/80 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "spring", stiffness: 300, damping: 25 }} className="bg-cream w-full max-w-2xl rounded-2xl sm:rounded-[24px] overflow-hidden shadow-2xl flex flex-col max-h-[92vh] relative">
        
        {/* Success Toast */}
        <AnimatePresence>
          {successToast && (
            <motion.div 
              initial={{ y: -20, opacity: 0 }} 
              animate={{ y: 0, opacity: 1 }} 
              exit={{ y: -20, opacity: 0 }} 
              className="absolute top-4 left-1/2 -translate-x-1/2 bg-coffee text-cream px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl shadow-xl z-50 flex items-center gap-2.5 sm:gap-3 border border-gold/40 max-w-[calc(100vw-2rem)]"
            >
              <CheckCircle2 className="text-gold shrink-0" size={18} />
              <p className="text-xs sm:text-sm font-bold truncate">{successToast}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-coffee/10 shrink-0">
          <h2 className="text-lg sm:text-xl font-display font-bold text-coffee">
            {existingGig 
                ? (locale === 'en' ? 'Edit Gig' : 'Modifier le service')
                : (locale === 'en' ? 'Create New Gig' : 'Créer un nouveau service')
            }
          </h2>
          <button onClick={onClose} className="p-1.5 sm:p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5 cursor-pointer" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-5">
           <HoneypotField value={spam.honeypot} onChange={spam.setHoneypot} fieldName="gig_hp" />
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
               {category && !POPULAR_CATEGORIES.some(c => c.value.toLowerCase() === category.toLowerCase()) && (
                 <option value={category}>{category}</option>
               )}
               {POPULAR_CATEGORIES.map(cat => (
                 <option key={cat.value} value={cat.value}>
                   {locale === 'en' ? cat.en : cat.fr}
                 </option>
               ))}
             </select>
           </div>

           <div>
             <label className="block text-sm font-bold text-coffee mb-1">
               {locale === 'en' ? 'Starting Price (FCFA)' : 'Prix de départ (FCFA)'}
             </label>
             <input required type="number" value={price} onChange={e => setPrice(e.target.value)} placeholder="25000" className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coffee transition-all text-coffee placeholder-coffee/40" />
           </div>

           <div>
             <label className="block text-sm font-bold text-coffee mb-1">
               {locale === 'en' ? 'Description' : 'Description'}
             </label>
             <textarea required value={description} onChange={e => setDescription(e.target.value)} rows={4} placeholder={locale === 'en' ? 'Describe what you offer in this gig...' : 'Décrivez ce que vous offrez dans ce service...'} className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-coffee transition-all text-coffee placeholder-coffee/40 resize-none"></textarea>
           </div>

           <div>
             <div className="flex items-center justify-between mb-2">
               <label className="block text-sm font-bold text-coffee">
                 {locale === 'en' ? 'Media (Image / Video)' : 'Média (Image / Vidéo)'}
               </label>
               <button 
                 type="button"
                 onClick={handleAiGenerate}
                 disabled={!title || !category || aiGenerating}
                 className="flex items-center gap-1.5 text-xs font-bold text-gold hover:text-gold/80 transition-colors disabled:opacity-50"
               >
                 <Sparkles size={14} />
                 {aiGenerating 
                    ? (locale === 'en' ? 'Generating...' : 'Génération...') 
                    : (locale === 'en' ? 'AI Generate' : 'Générer avec IA')}
               </button>
             </div>
             
             {coverImage ? (
               <div className="relative rounded-xl overflow-hidden border border-coffee/20 group">
                  {coverImage.type === 'image' ? (
                     <img src={coverImage.url} alt="Cover" className="w-full h-48 object-cover" />
                  ) : (
                     <video src={coverImage.url} controls className="w-full h-48 object-cover" />
                  )}
                  <div className="absolute top-2 right-2 flex gap-2">
                    <button type="button" onClick={() => setCoverImage(null)} className="bg-red-500/80 hover:bg-red-500 text-white rounded-full p-2 transition-colors shadow-lg">
                      <X size={20} />
                    </button>
                  </div>
               </div>
             ) : (
               <div 
                 onDragOver={onDragOver}
                 onDrop={onDrop}
                 onClick={() => fileInputRef.current?.click()}
                 className="border-2 border-dashed border-[#4B3027] rounded-xl p-8 flex flex-col items-center justify-center bg-white text-[#4B3027]/80 hover:bg-cream-alt transition-colors cursor-pointer"
               >
                 <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/png, image/jpeg, video/mp4" className="hidden" />
                 {aiGenerating ? (
                    <div className="flex flex-col items-center">
                       <span className="w-8 h-8 border-4 border-gold border-t-transparent rounded-full animate-spin mb-3"></span>
                       <p className="text-sm font-medium text-gold">{locale === 'en' ? 'Creating magic...' : 'Création magique...'}</p>
                    </div>
                 ) : (
                    <>
                     <div className="flex gap-2 mb-2 text-[#4B3027]">
                        <ImageIcon size={28} />
                        <FileVideo size={28} />
                     </div>
                     <p className="text-sm font-bold">{locale === 'en' ? 'Click to upload or drag & drop' : 'Cliquez pour télécharger ou glisser-déposer'}</p>
                     <p className="text-xs mt-1 font-medium opacity-70">.JPG, .PNG, .MP4 (Max 2MB)</p>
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
