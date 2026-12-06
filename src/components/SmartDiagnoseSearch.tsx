import React, { useState, useEffect, useRef } from 'react';
import { Search, Sparkles, Clock, X, Trash2, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useSpamGuard, HoneypotField, hasSuspiciousSpamContent } from '../utils/spamProtection';
import { getCsrfHeaders } from '../services/backend';
import { SearchDropdownSkeleton } from './Skeletons';

const RECENT_SEARCHES_KEY = 'repara_recent_searches';
const MAX_RECENT_SEARCHES = 5;

function getStoredSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((s) => typeof s === 'string' && s.trim().length > 0)
          .slice(0, MAX_RECENT_SEARCHES);
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function saveStoredSearch(newQuery: string): string[] {
  const clean = newQuery.trim();
  if (!clean) return getStoredSearches();
  try {
    const prev = getStoredSearches();
    const filtered = prev.filter((s) => s.toLowerCase() !== clean.toLowerCase());
    const updated = [clean, ...filtered].slice(0, MAX_RECENT_SEARCHES);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [clean];
  }
}

function removeStoredSearch(queryToRemove: string): string[] {
  try {
    const prev = getStoredSearches();
    const updated = prev.filter((s) => s.toLowerCase() !== queryToRemove.toLowerCase());
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
}

function clearAllStoredSearches(): string[] {
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // ignore
  }
  return [];
}

interface Props {
  onSearch?: (query: string, category?: string) => void;
}

export const SmartDiagnoseSearch = ({ onSearch }: Props) => {
  const { locale } = useLanguage();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<{ title: string; category: string; diagnosis?: string }[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const spam = useSpamGuard({ minDwellMs: 200, cooldownMs: 400, maxUrls: 1 });

  // Load recent searches on initial mount
  useEffect(() => {
    setRecentSearches(getStoredSearches());
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoading(false);
      return;
    }
    if (trimmed.length < 3) {
      setLoading(false);
      return;
    }
    if (spam.honeypot.trim().length > 0 || hasSuspiciousSpamContent([query], 1)) return;

    const controller = new AbortController();
    const debounce = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch('/api/smart-diagnose', {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            ...getCsrfHeaders(),
          },
          body: JSON.stringify({ query: trimmed, locale, _spam: spam.getSpamPayload() }),
        });

        if (!response.ok) {
          throw new Error('API Error');
        }

        const data = await response.json();
        if (controller.signal.aborted) return;
        let arr = [];
        try {
          arr = JSON.parse(data.text || '[]');
        } catch {
          arr = [];
        }
        setSuggestions(arr);
        setIsOpen(true);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('AI Search Error:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 350);

    return () => {
      clearTimeout(debounce);
      controller.abort();
    };
  }, [query, locale]);

  const commitSearch = (searchVal: string, cat?: string) => {
    const trimmed = searchVal.trim();
    if (trimmed) {
      const updated = saveStoredSearch(trimmed);
      setRecentSearches(updated);
    }
    setIsOpen(false);
    if (onSearch) onSearch(trimmed, cat);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      commitSearch(query);
    }
  };

  const handleRemoveRecent = (e: React.MouseEvent, item: string) => {
    e.stopPropagation();
    const updated = removeStoredSearch(item);
    setRecentSearches(updated);
  };

  const handleClearAllRecent = (e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = clearAllStoredSearches();
    setRecentSearches(updated);
  };

  const hasRecent = recentSearches.length > 0;
  const hasSuggestions = suggestions.length > 0;

  // Filter recent searches if user is typing
  const matchingRecent = query.trim().length > 0
    ? recentSearches.filter((s) => s.toLowerCase().includes(query.trim().toLowerCase()))
    : recentSearches;

  return (
    <div ref={wrapperRef} className="relative w-full z-50">
      <HoneypotField value={spam.honeypot} onChange={spam.setHoneypot} fieldName="diag_hp" />
      <div className="relative flex items-center">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            if (e.target.value === '' && onSearch) onSearch('');
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            setIsOpen(true);
          }}
          placeholder={
            locale === 'en'
              ? 'Describe problem (e.g. "My sink is leaking", "AC repair")...'
              : 'Décrivez le problème (ex. "Mon évier fuit", "Climatiseur")...'
          }
          className="w-full bg-cream-alt border border-coffee/10 rounded-xl pl-8 sm:pl-10 pr-20 sm:pr-28 py-2.5 sm:py-3 text-xs sm:text-sm focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-shadow shadow-sm placeholder-coffee/40 font-medium text-coffee"
        />
        <Search className="absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 text-coffee/40" size={15} />

        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              if (onSearch) onSearch('');
            }}
            className="absolute right-14 sm:right-20 top-1/2 -translate-y-1/2 text-coffee/30 hover:text-coffee p-1 rounded-full hover:bg-black/5 transition-colors cursor-pointer"
            title={locale === 'en' ? 'Clear input' : 'Effacer la saisie'}
          >
            <X size={13} />
          </button>
        )}

        <div className="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 flex items-center gap-1 sm:gap-2">
          {loading && (
            <span className="w-3.5 h-3.5 border-2 border-gold border-t-transparent rounded-full animate-spin inline-block"></span>
          )}
          {!loading && query && (
            <Sparkles className="text-gold opacity-50 hidden sm:inline" size={15} />
          )}
          <button
            type="button"
            onClick={() => commitSearch(query)}
            className="bg-coffee hover:bg-espresso text-cream text-[11px] sm:text-xs font-bold px-2 sm:px-3 py-1.5 rounded-lg transition-colors shadow-sm cursor-pointer whitespace-nowrap"
          >
            {locale === 'en' ? 'Search' : 'Rechercher'}
          </button>
        </div>
      </div>

      {/* Quick Recent Search Chips below input when dropdown is closed */}
      {hasRecent && !isOpen && (
        <div className="flex items-center gap-1.5 flex-wrap pt-2 px-1 text-xs">
          <span className="text-[11px] font-semibold text-coffee/50 flex items-center gap-1 shrink-0">
            <Clock size={11} className="text-coffee/40" />
            {locale === 'en' ? 'Recent:' : 'Récents :'}
          </span>
          {recentSearches.map((s, idx) => (
            <button
              key={`chip-${idx}`}
              type="button"
              onClick={() => {
                setQuery(s);
                commitSearch(s);
              }}
              className="inline-flex items-center gap-1 bg-coffee/5 hover:bg-coffee/10 text-coffee text-[11px] font-medium px-2.5 py-1 rounded-full transition-colors group cursor-pointer border border-coffee/5"
            >
              <span>{s}</span>
              <span
                onClick={(e) => handleRemoveRecent(e, s)}
                className="text-coffee/30 hover:text-red-500 rounded-full p-0.5 hover:bg-black/5"
                title={locale === 'en' ? 'Remove search' : 'Supprimer'}
              >
                <X size={10} />
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Dropdown with Recent Searches and AI Suggestions */}
      {isOpen && (hasRecent || hasSuggestions || loading) && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-2xl border border-coffee/15 overflow-hidden animate-in slide-in-from-top-2 duration-150 divide-y divide-coffee/5 max-h-96 overflow-y-auto">
          {loading && !hasSuggestions && <SearchDropdownSkeleton />}
          
          {/* Recent Searches Section (up to 5 saved queries) */}
          {hasRecent && matchingRecent.length > 0 && (
            <div className="p-2 bg-cream/40">
              <div className="px-3 py-1.5 flex items-center justify-between text-xs text-coffee/60">
                <span className="font-bold flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                  <Clock size={12} className="text-amber-700" />
                  {locale === 'en' ? 'Recent Searches' : 'Recherches Récentes'}
                </span>
                <button
                  type="button"
                  onClick={handleClearAllRecent}
                  className="text-[11px] font-semibold text-coffee/50 hover:text-red-600 transition-colors flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 size={11} />
                  {locale === 'en' ? 'Clear All' : 'Tout Effacer'}
                </button>
              </div>

              <div className="space-y-0.5 mt-1">
                {matchingRecent.map((item, idx) => (
                  <div
                    key={`rec-${idx}`}
                    onClick={() => {
                      setQuery(item);
                      commitSearch(item);
                    }}
                    className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-coffee/5 text-coffee cursor-pointer transition-colors group"
                  >
                    <div className="flex items-center gap-2.5 truncate">
                      <Clock size={13} className="text-coffee/40 group-hover:text-coffee transition-colors shrink-0" />
                      <span className="text-xs font-medium truncate">{item}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      <ArrowUpRight size={13} className="text-coffee/20 group-hover:text-coffee/60 transition-colors" />
                      <button
                        type="button"
                        onClick={(e) => handleRemoveRecent(e, item)}
                        className="p-1 text-coffee/30 hover:text-red-500 rounded-md hover:bg-black/5 transition-colors cursor-pointer"
                        title={locale === 'en' ? 'Delete search' : 'Supprimer'}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Suggestions Section */}
          {hasSuggestions && (
            <div>
              <div className="bg-coffee/5 px-4 py-2 border-b border-coffee/5 flex items-center gap-2">
                <Sparkles size={14} className="text-gold" />
                <span className="text-xs font-bold text-coffee/70 uppercase tracking-wider text-[10px]">
                  {locale === 'en' ? 'AI Diagnostics & Recommended Specialists' : 'Diagnostics & Spécialistes Recommandés'}
                </span>
              </div>
              <div className="divide-y divide-coffee/5">
                {suggestions.map((s, idx) => (
                  <div
                    key={`sug-${idx}`}
                    className="p-3.5 hover:bg-cream-alt cursor-pointer transition-colors"
                    onClick={() => {
                      setQuery(s.title);
                      commitSearch(s.title, s.category);
                    }}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <h4 className="font-bold text-coffee text-sm flex items-center gap-1.5">
                        <Sparkles size={13} className="text-gold shrink-0" />
                        {s.title}
                      </h4>
                      <span className="text-[10px] font-bold bg-coffee/10 px-2 py-0.5 rounded text-coffee uppercase">
                        {s.category}
                      </span>
                    </div>
                    {s.diagnosis && (
                      <p className="text-xs text-coffee/70 mt-1 bg-gold/10 p-2 rounded-lg border border-gold/20 flex gap-2 items-start">
                        <span>💡</span>
                        <span>{s.diagnosis}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
