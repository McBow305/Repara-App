import React, { useState, useEffect, useRef } from 'react';
import { Search, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { authedFetch } from '../services/apiClient';

interface Props {
  onSearch?: (query: string, category?: string) => void;
}

export const SmartDiagnoseSearch = ({ onSearch }: Props) => {
  const { locale } = useLanguage();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<{title: string, category: string, diagnosis?: string}[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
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

  useEffect(() => {
    const fetchSuggestions = async () => {
      if (!query.trim()) {
        setSuggestions([]);
        return;
      }
      if (query.trim().length < 3) return;

      setLoading(true);
      try {
        const response = await authedFetch('/api/smart-diagnose', {
          method: 'POST',
          body: JSON.stringify({ query: query.trim(), locale })
        });
        
        if (!response.ok) {
          throw new Error('API Error');
        }

        const data = await response.json();
        let arr = [];
        try {
            arr = JSON.parse(data.text || '[]');
        } catch(e) {
            arr = [];
        }
        setSuggestions(arr);
        setIsOpen(true);
      } catch (err) {
        console.error("AI Search Error:", err);
      } finally {
        setLoading(false);
      }
    };

    const debounce = setTimeout(() => {
      fetchSuggestions();
    }, 500);

    return () => clearTimeout(debounce);
  }, [query, locale]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      setIsOpen(false);
      if (onSearch) onSearch(query);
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
            setIsOpen(true);
            if(e.target.value === '' && onSearch) onSearch('');
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if(suggestions.length > 0) setIsOpen(true);
          }}
          placeholder={locale === 'en' ? 'Describe problem (e.g. "My sink is leaking")...' : 'Décrivez le problème (ex. "Mon évier fuit")...'}
          className="w-full bg-cream-alt border border-coffee/10 rounded-xl pl-10 pr-24 py-2.5 text-sm focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-shadow shadow-sm placeholder-coffee/40 font-medium text-coffee"
        />
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-coffee/40" size={16} />
        
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-2">
          {loading && (
             <span className="w-4 h-4 border-2 border-gold border-t-transparent rounded-full animate-spin inline-block"></span>
          )}
          {!loading && query && (
             <Sparkles className="text-gold opacity-50" size={16} />
          )}
          <button 
             onClick={() => {
               setIsOpen(false);
               if (onSearch) onSearch(query);
             }}
             className="bg-coffee hover:bg-espresso text-cream text-xs font-bold px-3 py-1.5 rounded-lg transition-colors shadow-sm"
          >
             {locale === 'en' ? 'Search' : 'Rechercher'}
          </button>
        </div>
      </div>

      {isOpen && suggestions.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-coffee/10 overflow-hidden animate-in slide-in-from-top-2 duration-200">
          <div className="bg-coffee/5 px-4 py-2 border-b border-coffee/5 flex items-center gap-2">
            <Sparkles size={14} className="text-gold" />
            <span className="text-xs font-bold text-coffee/60 uppercase tracking-wider">
               {locale === 'en' ? 'AI Diagnostics & Suggestions' : 'Diagnostics par IA'}
            </span>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {suggestions.map((s, idx) => (
              <div 
                key={idx}
                className="p-4 border-b border-coffee/5 hover:bg-cream-alt cursor-pointer transition-colors"
                onClick={() => {
                  setQuery(s.title);
                  setIsOpen(false);
                  if (onSearch) onSearch(s.title, s.category);
                }}
              >
                <div className="flex justify-between items-start mb-1">
                  <h4 className="font-bold text-coffee text-sm">{s.title}</h4>
                  <span className="text-[10px] font-bold bg-coffee/10 px-2 py-0.5 rounded text-coffee uppercase">
                    {s.category}
                  </span>
                </div>
                {s.diagnosis && (
                  <p className="text-xs text-coffee/60 mt-1.5 bg-gold/10 p-2 rounded border border-gold/20 flex gap-2">
                     <span className="text-lg">💡</span> <span>{s.diagnosis}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
