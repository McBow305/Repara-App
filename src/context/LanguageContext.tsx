import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Language } from '../services/types';

interface LanguageContextType {
  locale: Language;
  setLocale: (lang: Language) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const translations: Record<Language, Record<string, string>> = {
  en: {
    'nav.buy': 'Buy a service',
    'nav.sell': 'Sell a service',
    'switch.sell': 'Switch to Selling',
    'switch.buy': 'Switch to Buying',
    'app.desc': 'Find the best repair services',
    'auth.login': 'Log In',
    'auth.signup': 'Sign Up',
    'order.now': 'Order Now',
    'badge.verified': 'verified',
    'badge.pending': 'pending',
    'badge.not_verified': 'not verified',
    'business.hero_title': 'Repara for Business',
    'business.vetted': 'Vetted Specialists',
    'stats.response': 'Response Rate',
    'stats.time': 'Delivered on Time',
    'member.since': 'Member since',
    'action.completed': 'Work Completed',
    // We can add many more, using English text as fallback for keys if needed.
  },
  fr: {
    'nav.buy': 'Acheter un service',
    'nav.sell': 'Vendre un service',
    'switch.sell': 'Passer Vendeur',
    'switch.buy': 'Passer Acheteur',
    'app.desc': 'Trouvez les meilleurs services de réparation',
    'auth.login': 'Connexion',
    'auth.signup': "S'inscrire",
    'order.now': 'Commander',
    'badge.verified': 'vérifié',
    'badge.pending': 'en attente',
    'badge.not_verified': 'non vérifié',
    'business.hero_title': 'Repara pour Entreprises',
    'business.vetted': 'Spécialistes Agréés',
    'stats.response': 'Taux de réponse',
    'stats.time': 'Livré à temps',
    'member.since': 'Membre depuis',
    'action.completed': 'Travail Terminé',
  }
};

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [locale, setLocaleState] = useState<Language>('en');

  useEffect(() => {
    const saved = localStorage.getItem('repara_lang') as Language;
    if (saved === 'en' || saved === 'fr') {
      setLocaleState(saved);
    }
  }, []);

  const setLocale = (lang: Language) => {
    setLocaleState(lang);
    localStorage.setItem('repara_lang', lang);
  };

  const t = (key: string): string => {
    const table = translations[locale] || translations['en'];
    // Return key itself if translation not found to fail gracefully
    return table[key] || translations['en'][key] || key;
  };

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within LanguageProvider');
  return context;
};
