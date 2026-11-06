import React, { useState, useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { Cookie, X, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

export const CookieConsent = () => {
  const { locale } = useLanguage();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem('repara_cookie_consent');
    if (!consent) {
      // Show banner after brief delay
      const timer = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAccept = (type: 'all' | 'necessary') => {
    localStorage.setItem('repara_cookie_consent', type);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <AnimatePresence>
      <motion.aside
        initial={{ y: 80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 80, opacity: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 25 }}
        aria-label={locale === 'en' ? 'Cookie Consent Notice' : 'Avis sur les témoins de connexion'}
        className="fixed bottom-2 left-2 right-2 sm:bottom-4 sm:left-4 sm:right-4 md:left-auto md:right-6 md:max-w-md z-[100] bg-espresso text-cream p-3.5 sm:p-5 rounded-2xl border-2 border-gold/40 shadow-2xl backdrop-blur-lg max-w-[calc(100vw-1rem)]"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-gold/20 flex items-center justify-center shrink-0 border border-gold/30">
            <Cookie className="text-gold" size={20} />
          </div>
          <div className="flex-1 text-xs leading-relaxed">
            <h3 className="font-bold text-sm text-cream mb-1 flex items-center gap-1.5">
              <ShieldCheck size={16} className="text-gold" />
              {locale === 'en' ? 'Privacy & Cookie Notice' : 'Respect de la Vie Privée & Témoins'}
            </h3>
            <p className="text-cream/80">
              {locale === 'en' 
                ? 'Repara uses only essential local storage to keep your session authenticated and remember your language. We do not use third-party advertising or marketing trackers.'
                : 'Repara utilise uniquement des témoins essentiels pour maintenir votre session active et enregistrer votre langue. Aucun traçage publicitaire tiers n\'est utilisé.'}
            </p>
            <div className="mt-2">
              <button 
                onClick={() => navigate('/legal?tab=cookies')} 
                className="text-gold underline hover:text-yellow-300 font-semibold"
              >
                {locale === 'en' ? 'Read our Cookie Policy' : 'Consulter notre politique des témoins'}
              </button>
            </div>
          </div>
          <button 
            onClick={() => handleAccept('necessary')}
            className="text-cream/50 hover:text-cream p-1 rounded-lg transition-colors"
            aria-label="Close cookie consent banner"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex gap-2 mt-4 pt-3 border-t border-cream/10">
          <button
            onClick={() => handleAccept('necessary')}
            className="flex-1 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-cream font-bold text-xs transition-colors"
          >
            {locale === 'en' ? 'Essential Only' : 'Essentiels Uniquement'}
          </button>
          <button
            onClick={() => handleAccept('all')}
            className="flex-1 py-2 px-3 rounded-xl bg-gold hover:bg-yellow-400 text-coffee-dark font-bold text-xs shadow-md transition-colors"
          >
            {locale === 'en' ? 'Accept All' : 'Tout Accepter'}
          </button>
        </div>
      </motion.aside>
    </AnimatePresence>
  );
};
