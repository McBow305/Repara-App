import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Language } from '../services/types';

type TranslationKey =
  | 'auth.login'
  | 'auth.signup'
  | 'business.vetted'
  | 'member.since'
  | 'stats.response'
  | 'stats.time'
  | 'nav.discover'
  | 'nav.bookings'
  | 'nav.post'
  | 'nav.messages'
  | 'nav.profile';

const translations: Record<Language, Record<TranslationKey, string>> = {
  en: {
    'auth.login': 'Log In',
    'auth.signup': 'Sign Up',
    'business.vetted': 'Vetted Specialist',
    'member.since': 'Member since',
    'stats.response': 'Response Rate',
    'stats.time': 'Avg. Response Time',
    'nav.discover': 'Discover',
    'nav.bookings': 'Bookings',
    'nav.post': 'Post',
    'nav.messages': 'Messages',
    'nav.profile': 'Profile',
  },
  fr: {
    'auth.login': 'Connexion',
    'auth.signup': "S'inscrire",
    'business.vetted': 'Spécialiste Vérifié',
    'member.since': 'Membre depuis',
    'stats.response': 'Taux de réponse',
    'stats.time': 'Temps de réponse moy.',
    'nav.discover': 'Découvrir',
    'nav.bookings': 'Réservations',
    'nav.post': 'Publier',
    'nav.messages': 'Messages',
    'nav.profile': 'Profil',
  },
};

interface LanguageContextType {
  locale: Language;
  setLocale: (locale: Language) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const STORAGE_KEY = 'repara_locale';

const getInitialLocale = (): Language => {
  if (typeof window === 'undefined') return 'fr';
  const saved = window.localStorage.getItem(STORAGE_KEY) as Language | null;
  if (saved === 'en' || saved === 'fr') return saved;
  const browserLang = window.navigator.language?.toLowerCase() || '';
  return browserLang.startsWith('fr') ? 'fr' : 'en';
};

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [locale, setLocaleState] = useState<Language>(getInitialLocale);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, locale);
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (newLocale: Language) => {
    setLocaleState(newLocale);
  };

  const t = (key: TranslationKey): string => {
    return translations[locale][key] ?? translations.en[key] ?? key;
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
