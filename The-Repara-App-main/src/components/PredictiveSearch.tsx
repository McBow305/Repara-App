import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Sparkles, ListChecks, Flame } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { authedFetch } from '../services/apiClient';
import { BLUE_COLLAR_CATALOG } from '../data/blueCollarCatalog';

export interface SearchSuggestionSource {
  title_en: string;
  title_fr: string;
  category_en: string;
  category_fr: string;
}

interface CatalogMatch {
  kind: 'catalog';
  title: string;
  category: string;
  liveCount: number;
}
interface AiMatch {
  kind: 'ai';
  title: string;
  category: string;
  diagnosis?: string;
}
type Suggestion = CatalogMatch | AiMatch;

interface Props {
  onSearch?: (query: string, category?: string) => void;
  /** Live gigs already loaded on the page, if any - used only to attach an
   *  "N available now" count to catalog suggestions. Suggestions themselves
   *  never depend on this being populated. */
  suggestionSource?: SearchSuggestionSource[];
  placeholder?: string;
}

// A handful of varied picks shown as "Popular searches" before the person
// has typed anything - covers both Local Services and Digital Gigs so the
// empty state isn't a wall of plumbing-only suggestions.
const POPULAR_PICKS_EN = ['Plumber', 'Electrician', 'AC Technician', 'Tailor', 'Logo Designer', 'Hairdresser', 'Website Developer', 'Auto Mechanic'];

// Natural-language "describe your problem" queries are long/sentence-like;
// short keyword queries get instant catalog matches only, so we don't burn
// an AI call (and 500ms of latency) on every 3-letter keystroke.
const AI_TRIGGER_LENGTH = 10;

export const PredictiveSearch = ({ onSearch, suggestionSource = [], placeholder }: Props) => {
  const { locale } = useLanguage();
  const [query, setQuery] = useState('');
  const [aiSuggestions, setAiSuggestions] = useState<AiMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // How many live gigs currently match each catalog title, so a suggestion
  // can show "(3 available)" - purely additive, never required for the
  // suggestion to appear in the first place.
  const liveCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const gig of suggestionSource) {
      const key = (locale === 'en' ? gig.title_en : gig.title_fr).toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
      const enKey = gig.title_en.toLowerCase();
      if (enKey !== key) counts.set(enKey, (counts.get(enKey) || 0) + 1);
    }
    return counts;
  }, [suggestionSource, locale]);

  const countFor = (title: string) => liveCounts.get(title.toLowerCase()) || 0;

  // Instant, always-available matches from the pre-installed catalog -
  // recomputed synchronously on every keystroke, no network round-trip.
  const catalogMatches: CatalogMatch[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const seen = new Set<string>();
    const starts: CatalogMatch[] = [];
    const contains: CatalogMatch[] = [];

    for (const entry of BLUE_COLLAR_CATALOG) {
      const title = locale === 'en' ? entry.title_en : entry.title_fr;
      const category = locale === 'en' ? entry.category_en : entry.category_fr;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;

      const titleLower = title.toLowerCase();
      const match: CatalogMatch = { kind: 'catalog', title, category, liveCount: countFor(title) };
      if (titleLower.startsWith(q)) {
        seen.add(key);
        starts.push(match);
      } else if (titleLower.includes(q) || category.toLowerCase().includes(q)) {
        seen.add(key);
        contains.push(match);
      }
    }

    // Also surface real gig titles that aren't already covered by the
    // catalog (e.g. a seller's more specific listing title).
    for (const gig of suggestionSource) {
      const title = locale === 'en' ? gig.title_en : gig.title_fr;
      const category = locale === 'en' ? gig.category_en : gig.category_fr;
      const key = title.toLowerCase();
      if (seen.has(key)) continue;
      if (key.includes(q)) {
        seen.add(key);
        contains.push({ kind: 'catalog', title, category, liveCount: countFor(title) || 1 });
      }
    }

    // Rank live-available matches first within each bucket, then cap to 6.
    const rank = (arr: CatalogMatch[]) => [...arr].sort((a, b) => b.liveCount - a.liveCount);
    return [...rank(starts), ...rank(contains)].slice(0, 6);
  }, [query, suggestionSource, locale, liveCounts]);

  const popularPicks: CatalogMatch[] = useMemo(() => {
    return POPULAR_PICKS_EN.map(titleEn => {
      const entry = BLUE_COLLAR_CATALOG.find(e => e.title_en === titleEn)!;
      const title = locale === 'en' ? entry.title_en : entry.title_fr;
      const category = locale === 'en' ? entry.category_en : entry.category_fr;
      return { kind: 'catalog' as const, title, category, liveCount: countFor(title) };
    });
  }, [locale, liveCounts]);

  // Slower AI diagnosis layer, only for longer/sentence-like queries -
  // complements the catalog for "describe your problem" natural language.
  useEffect(() => {
    const q = query.trim();
    if (q.length < AI_TRIGGER_LENGTH) {
      setAiSuggestions([]);
      return;
    }

    setLoading(true);
    const debounce = setTimeout(async () => {
      try {
        const response = await authedFetch('/api/smart-diagnose', {
          method: 'POST',
          body: JSON.stringify({ query: q, locale })
        });
        if (!response.ok) throw new Error('API Error');
        const data = await response.json();
        let arr: AiMatch[] = [];
        try {
          arr = (JSON.parse(data.text || '[]') as any[]).map(s => ({ kind: 'ai' as const, title: s.title, category: s.category, diagnosis: s.diagnosis }));
        } catch {
          arr = [];
        }
        setAiSuggestions(arr);
        setIsOpen(true);
      } catch (err) {
        console.error("AI Search Error:", err);
      } finally {
        setLoading(false);
      }
    }, 500);

    return () => clearTimeout(debounce);
  }, [query, locale]);

  const showingPopular = !query.trim();
  const combined: Suggestion[] = showingPopular ? popularPicks : [...catalogMatches, ...aiSuggestions];

  const selectSuggestion = (s: Suggestion) => {
    setQuery(s.title);
    setIsOpen(false);
    setHighlightIdx(-1);
    if (onSearch) onSearch(s.title, s.category);
  };

  const submitSearch = () => {
    setIsOpen(false);
    setHighlightIdx(-1);
    if (onSearch) onSearch(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx(i => Math.min(i + 1, combined.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx(i => Math.max(i - 1, -1));
    } else if (e.key === 'Enter') {
      if (highlightIdx >= 0 && combined[highlightIdx]) {
        selectSuggestion(combined[highlightIdx]);
      } else {
        submitSearch();
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative w-full z-50">
      <div className="relative flex items-center">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightIdx(-1);
            setIsOpen(true);
            if (e.target.value === '' && onSearch) onSearch('');
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder || (locale === 'en' ? 'Search a service or describe a problem...' : 'Cherchez un service ou décrivez un problème...')}
          className="w-full bg-cream-alt border border-coffee/10 rounded-xl pl-10 pr-20 sm:pr-24 py-2.5 text-sm focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-shadow shadow-sm placeholder-coffee/40 font-medium text-coffee"
          role="combobox"
          aria-expanded={isOpen}
          aria-autocomplete="list"
        />
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-coffee/40" size={16} />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5 sm:gap-2">
          {loading && (
            <span className="w-4 h-4 border-2 border-gold border-t-transparent rounded-full animate-spin inline-block shrink-0"></span>
          )}
          {!loading && query && (
            <Sparkles className="text-gold opacity-50 hidden sm:block" size={16} />
          )}
          <button
            onClick={submitSearch}
            className="bg-coffee hover:bg-espresso text-cream text-xs font-bold px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors shadow-sm whitespace-nowrap shrink-0"
          >
            {locale === 'en' ? 'Search' : 'Chercher'}
          </button>
        </div>
      </div>

      {isOpen && combined.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-coffee/10 overflow-hidden max-h-[70vh] overflow-y-auto">
          {showingPopular ? (
            <>
              <div className="bg-coffee/5 px-4 py-2 border-b border-coffee/5 flex items-center gap-2 sticky top-0">
                <Flame size={13} className="text-gold" />
                <span className="text-xs font-bold text-coffee/60 uppercase tracking-wider">
                  {locale === 'en' ? 'Popular searches' : 'Recherches populaires'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 p-3">
                {popularPicks.map((s, idx) => (
                  <button
                    type="button"
                    key={`pop-${idx}`}
                    onClick={() => selectSuggestion(s)}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${highlightIdx === idx ? 'bg-coffee text-cream border-coffee' : 'bg-cream-alt text-coffee border-coffee/10 hover:border-coffee/40'}`}
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              {catalogMatches.length > 0 && (
                <>
                  <div className="bg-coffee/5 px-4 py-2 border-b border-coffee/5 flex items-center gap-2 sticky top-0">
                    <ListChecks size={13} className="text-coffee/50" />
                    <span className="text-xs font-bold text-coffee/60 uppercase tracking-wider">
                      {locale === 'en' ? 'Suggestions' : 'Suggestions'}
                    </span>
                  </div>
                  {catalogMatches.map((s, idx) => (
                    <button
                      type="button"
                      key={`cat-${idx}`}
                      onClick={() => selectSuggestion(s)}
                      onMouseEnter={() => setHighlightIdx(idx)}
                      className={`w-full text-left p-3 border-b border-coffee/5 transition-colors flex items-center justify-between gap-2 ${highlightIdx === idx ? 'bg-cream-alt' : 'hover:bg-cream-alt'}`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-coffee text-sm truncate">{s.title}</span>
                        {s.liveCount > 0 && (
                          <span className="text-[10px] font-bold text-gold whitespace-nowrap shrink-0">
                            {locale === 'en' ? `${s.liveCount} available` : `${s.liveCount} disponible${s.liveCount > 1 ? 's' : ''}`}
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] font-bold bg-coffee/10 px-2 py-0.5 rounded text-coffee uppercase shrink-0">{s.category}</span>
                    </button>
                  ))}
                </>
              )}

              {aiSuggestions.length > 0 && (
                <>
                  <div className="bg-gold/10 px-4 py-2 border-b border-coffee/5 flex items-center gap-2 sticky top-0">
                    <Sparkles size={13} className="text-gold" />
                    <span className="text-xs font-bold text-coffee/60 uppercase tracking-wider">
                      {locale === 'en' ? 'AI Diagnosis' : 'Diagnostic IA'}
                    </span>
                  </div>
                  {aiSuggestions.map((s, idx) => {
                    const combinedIdx = catalogMatches.length + idx;
                    return (
                      <button
                        type="button"
                        key={`ai-${idx}`}
                        onClick={() => selectSuggestion(s)}
                        onMouseEnter={() => setHighlightIdx(combinedIdx)}
                        className={`w-full text-left p-4 border-b border-coffee/5 transition-colors ${highlightIdx === combinedIdx ? 'bg-cream-alt' : 'hover:bg-cream-alt'}`}
                      >
                        <div className="flex justify-between items-start mb-1 gap-2">
                          <h4 className="font-bold text-coffee text-sm truncate">{s.title}</h4>
                          <span className="text-[10px] font-bold bg-coffee/10 px-2 py-0.5 rounded text-coffee uppercase shrink-0">{s.category}</span>
                        </div>
                        {s.diagnosis && (
                          <p className="text-xs text-coffee/60 mt-1.5 bg-gold/10 p-2 rounded border border-gold/20">{s.diagnosis}</p>
                        )}
                      </button>
                    );
                  })}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
