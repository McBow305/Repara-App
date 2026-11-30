import React from 'react';
import { X, Smartphone } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const RateAppModal = ({ onClose }: { onClose: () => void }) => {
  const { locale } = useLanguage();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-espresso/80 backdrop-blur-sm">
      <div className="bg-cream w-full max-w-sm rounded-2xl sm:rounded-[24px] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-coffee/10 flex-shrink-0">
          <h2 className="text-lg sm:text-xl font-display font-bold text-coffee">{locale === 'en' ? 'Rate this App' : 'Évaluer l\'Application'}</h2>
          <button onClick={onClose} className="p-1.5 sm:p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5 cursor-pointer" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="p-4 sm:p-6 flex flex-col items-center text-center space-y-3 sm:space-y-4">
           <div className="w-16 h-16 bg-gold text-coffee rounded-2xl flex items-center justify-center shadow-lg mb-2">
              <Smartphone size={32} />
           </div>
           <p className="text-coffee/80 text-sm mb-4">
             {locale === 'en' ? 'Love using Repara? Please take a moment to rate us on your preferred app store.' : 'Vous aimez utiliser Repara ? Prenez un moment pour nous évaluer sur votre boutique d\'applications préférée.'}
           </p>
           <a href="#rate-ios" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); onClose(); }} className="w-full bg-coffee text-cream text-sm font-bold py-3 rounded-xl hover:bg-espresso transition-colors block">
             App Store (iOS)
           </a>
           <a href="#rate-android" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); onClose(); }} className="w-full bg-cream-alt border border-coffee/20 text-coffee text-sm font-bold py-3 rounded-xl hover:bg-coffee/5 transition-colors block">
             Google Play (Android)
           </a>
        </div>
      </div>
    </div>
  );
};
