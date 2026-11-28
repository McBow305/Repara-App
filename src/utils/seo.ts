import { useEffect } from 'react';

export interface PageSeoConfig {
  title: string;
  description: string;
  canonicalPath?: string;
  noindex?: boolean;
  locale?: 'en' | 'fr';
}

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string) {
  let tag = document.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function usePageSeo({
  title,
  description,
  canonicalPath,
  noindex = false,
  locale = 'en',
}: PageSeoConfig) {
  useEffect(() => {
    document.title = title;
    document.documentElement.lang = locale === 'fr' ? 'fr' : 'en';

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');

    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:locale', locale === 'fr' ? 'fr_CM' : 'en_CM');

    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);

    if (typeof window !== 'undefined') {
      const origin = window.location.origin;
      const cleanPath = canonicalPath || window.location.pathname;
      const fullUrl = `${origin}${cleanPath}`;
      upsertCanonical(fullUrl);
      upsertMeta('property', 'og:url', fullUrl);
    }
  }, [title, description, canonicalPath, noindex, locale]);
}
