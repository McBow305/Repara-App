import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight, Verified, Clock, RefreshCw, MapPin, Infinity as InfinityIcon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ServiceGig, User, GigPackage } from '../services/types';
import { motion, AnimatePresence } from 'motion/react';

export const GigDetailModal = ({
  gig,
  seller,
  onClose,
  onBook,
}: {
  gig: ServiceGig;
  seller: User | null;
  onClose: () => void;
  onBook: (gig: ServiceGig, pkg: GigPackage) => void;
}) => {
  const { locale } = useLanguage();
  const [mediaIdx, setMediaIdx] = useState(0);
  const [selectedTier, setSelectedTier] = useState(gig.packages[0]?.tier);

  const media = gig.media?.length ? gig.media : [];
  const selectedPackage = gig.packages.find(p => p.tier === selectedTier) || gig.packages[0];
  const isTiered = gig.gigType === 'digital' && gig.packages.length > 1;

  const nextMedia = () => setMediaIdx(i => (i + 1) % media.length);
  const prevMedia = () => setMediaIdx(i => (i - 1 + media.length) % media.length);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-espresso/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: 'spring', damping: 25 }}
        className="bg-cream w-full max-w-3xl rounded-[28px] overflow-hidden shadow-2xl flex flex-col relative max-h-[92vh]"
      >
        <button onClick={onClose} className="absolute top-4 right-4 p-2 bg-black/50 text-white hover:bg-black/70 rounded-full transition-colors z-20">
          <X size={20} />
        </button>

        <div className="overflow-y-auto flex-1">
          {/* Gallery */}
          <div className="relative h-64 sm:h-80 bg-coffee/10 shrink-0">
            {media.length > 0 ? (
              <>
                {media[mediaIdx].type === 'image' ? (
                  <img src={media[mediaIdx].url} alt={gig.title_en} className="w-full h-full object-cover" />
                ) : (
                  <video src={media[mediaIdx].url} controls className="w-full h-full object-cover" />
                )}
                {media.length > 1 && (
                  <>
                    <button onClick={prevMedia} className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow-md transition-colors">
                      <ChevronLeft size={18} className="text-coffee" />
                    </button>
                    <button onClick={nextMedia} className="absolute right-3 top-1/2 -translate-y-1/2 bg-white/90 hover:bg-white rounded-full p-2 shadow-md transition-colors">
                      <ChevronRight size={18} className="text-coffee" />
                    </button>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                      {media.map((_, i) => (
                        <button key={i} onClick={() => setMediaIdx(i)} className={`w-1.5 h-1.5 rounded-full transition-all ${i === mediaIdx ? 'bg-white w-4' : 'bg-white/50'}`} />
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-coffee/30 text-sm">
                {locale === 'en' ? 'No media' : 'Aucun média'}
              </div>
            )}
          </div>

          <div className="p-6 sm:p-8">
            {/* Seller mini-card */}
            <div className="flex items-center gap-3 mb-5">
              <img src={seller?.profilePic || 'https://via.placeholder.com/40'} alt="Seller" className="w-9 h-9 rounded-full object-cover" />
              <div>
                <p className="text-sm font-semibold text-coffee flex items-center gap-1">
                  {seller?.username || seller?.companyName}
                  {seller?.isVerified && <Verified size={13} className="text-gold fill-coffee-dark" />}
                </p>
                {gig.gigType === 'local' && gig.serviceRadius ? (
                  <p className="text-xs text-coffee/50 flex items-center gap-1">
                    <MapPin size={10} /> {locale === 'en' ? `${gig.serviceRadius}km radius` : `Rayon de ${gig.serviceRadius}km`}
                  </p>
                ) : null}
              </div>
            </div>

            <h2 className="font-display font-bold text-2xl text-coffee mb-2">
              {locale === 'en' ? gig.title_en : gig.title_fr}
            </h2>
            <span className="inline-block text-xs font-bold text-coffee/50 bg-coffee/5 px-2 py-1 rounded mb-4">
              {locale === 'en' ? gig.category_en : gig.category_fr}
            </span>
            <p className="text-sm text-coffee/70 leading-relaxed mb-6">
              {locale === 'en' ? gig.description_en : gig.description_fr}
            </p>

            {/* Package selector */}
            <h3 className="font-display font-bold text-base text-coffee mb-3">
              {isTiered ? (locale === 'en' ? 'Choose a package' : 'Choisissez un forfait') : (locale === 'en' ? 'Price' : 'Prix')}
            </h3>
            <div className={`grid gap-3 mb-2 ${isTiered ? 'sm:grid-cols-3' : 'grid-cols-1'}`}>
              {gig.packages.map(pkg => {
                const active = pkg.tier === selectedTier;
                const tierLabel = pkg.tier === 'basic' ? (locale === 'en' ? 'Basic' : 'Basique') : pkg.tier === 'standard' ? 'Standard' : 'Premium';
                return (
                  <button
                    type="button"
                    key={pkg.tier}
                    onClick={() => setSelectedTier(pkg.tier)}
                    className={`text-left rounded-2xl border-2 p-4 transition-all ${active ? 'border-coffee bg-coffee/5 shadow-sm' : 'border-coffee/10 bg-white hover:border-coffee/30'}`}
                  >
                    {isTiered && (
                      <span className="text-[11px] font-bold uppercase tracking-wider text-gold">{tierLabel}</span>
                    )}
                    {gig.gigType === 'digital' && (
                      <p className="font-display font-bold text-sm text-coffee mt-0.5">{locale === 'en' ? pkg.name_en : pkg.name_fr}</p>
                    )}
                    <p className="font-display font-bold text-xl text-coffee mt-1">{pkg.price.toLocaleString()} FCFA</p>
                    {(locale === 'en' ? pkg.description_en : pkg.description_fr) && (
                      <p className="text-xs text-coffee/60 mt-1.5 line-clamp-2">{locale === 'en' ? pkg.description_en : pkg.description_fr}</p>
                    )}
                    <div className="flex items-center gap-3 mt-3 text-xs text-coffee/60">
                      <span className="flex items-center gap-1"><Clock size={12} /> {pkg.deliveryDays}{locale === 'en' ? 'd' : 'j'}</span>
                      <span className="flex items-center gap-1">
                        {pkg.revisions === -1 ? <InfinityIcon size={12} /> : <RefreshCw size={12} />}
                        {pkg.revisions === -1 ? (locale === 'en' ? 'Unlimited' : 'Illimité') : pkg.revisions}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky booking bar */}
        <div className="border-t border-coffee/10 bg-white p-4 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 shrink-0">
          <div className="shrink-0">
            <p className="text-xs text-coffee/50">{locale === 'en' ? 'Total' : 'Total'}</p>
            <p className="font-display font-bold text-xl text-coffee">{(selectedPackage?.price || 0).toLocaleString()} FCFA</p>
          </div>
          <button
            onClick={() => selectedPackage && onBook(gig, selectedPackage)}
            className="w-full sm:w-auto px-4 sm:px-8 py-3 bg-gold text-coffee-dark font-bold text-xs sm:text-sm rounded-xl hover:bg-yellow-400 shadow-[0_0_15px_rgba(255,215,0,0.3)] transition-colors whitespace-nowrap text-center"
          >
            {gig.gigType === 'local'
              ? (locale === 'en' ? 'Request Booking' : 'Demander une réservation')
              : (locale === 'en' ? 'Continue' : 'Continuer')}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
