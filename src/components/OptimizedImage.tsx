import React, { useState } from 'react';

const CDN_BASE = ((import.meta as any).env?.VITE_CDN_URL || '').trim().replace(/\/+$/, '');

export function resolveAssetUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return '';
  if (/^https?:\/\/via\.placeholder\.com/i.test(pathOrUrl)) {
    return '';
  }
  if (/^https?:\/\/images\.unsplash\.com\//i.test(pathOrUrl)) {
    try {
      const u = new URL(pathOrUrl);
      if (!u.searchParams.has('fm')) {
        u.searchParams.set('fm', 'webp');
      }
      if (!u.searchParams.has('auto')) {
        u.searchParams.set('auto', 'format');
      }
      if (!u.searchParams.has('q')) {
        u.searchParams.set('q', '78');
      }
      return u.toString();
    } catch {
      return pathOrUrl;
    }
  }
  if (CDN_BASE && pathOrUrl.startsWith('/') && !pathOrUrl.startsWith('//')) {
    return `${CDN_BASE}${pathOrUrl}`;
  }
  return pathOrUrl;
}

function toAvifUnsplash(url: string): string | null {
  if (!/^https?:\/\/images\.unsplash\.com\//i.test(url)) return null;
  try {
    const u = new URL(url);
    u.searchParams.set('fm', 'avif');
    u.searchParams.set('auto', 'format');
    if (!u.searchParams.has('q')) u.searchParams.set('q', '70');
    return u.toString();
  } catch {
    return null;
  }
}

export interface OptimizedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  alt: string;
  fallbackText?: string;
  fallbackName?: string;
  priority?: boolean;
  avifSrc?: string;
  webpSrc?: string;
}

export const OptimizedImage: React.FC<OptimizedImageProps> = React.memo(({
  src = '',
  alt,
  fallbackText,
  fallbackName,
  priority = false,
  avifSrc,
  webpSrc,
  className = '',
  style,
  ...rest
}) => {
  const [errored, setErrored] = useState(false);

  const normalizedSrc = resolveAssetUrl(src);
  const derivedAvif = avifSrc ? resolveAssetUrl(avifSrc) : toAvifUnsplash(normalizedSrc);
  const derivedWebp = webpSrc ? resolveAssetUrl(webpSrc) : (normalizedSrc.endsWith('.webp') ? normalizedSrc : null);

  if (!normalizedSrc || errored) {
    const label = (fallbackText || fallbackName || alt || 'R').trim().slice(0, 2).toUpperCase();
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex items-center justify-center bg-coffee text-cream font-display font-bold select-none ${className}`}
        style={style}
      >
        {label}
      </div>
    );
  }

  return (
    <picture className="contents">
      {derivedAvif && <source type="image/avif" srcSet={derivedAvif} />}
      {derivedWebp && <source type="image/webp" srcSet={derivedWebp} />}
      <img
        src={normalizedSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'low'}
        className={className}
        style={style}
        onError={() => setErrored(true)}
        {...rest}
      />
    </picture>
  );
});

OptimizedImage.displayName = 'OptimizedImage';
