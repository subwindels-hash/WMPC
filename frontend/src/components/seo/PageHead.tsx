'use client';

/**
 * Client-side metadata updater for pages that must be 'use client' (the
 * product detail page, events, dynamic routes, etc.).
 *
 * Next.js 15 supports server-exported `metadata`, but client pages cannot
 * export it. This component writes <title>, meta description, canonical,
 * Open Graph and Twitter tags into document.head on mount/update and
 * cleans up after itself so each client-rendered page still emits correct
 * SEO + AEO + GEO signals. Server-rendered metadata is preferred where
 * possible; this is a fallback so nothing is missed.
 *
 * The component does NOT touch robots on private pages — that is enforced
 * by X-Robots-Tag HTTP headers from middleware.ts, which is the strongest
 * signal available and survives any client re-render.
 */

import { useEffect } from 'react';
import { SITE_NAME, SITE_URL, DEFAULT_OG_IMAGE } from '@/lib/seo';

interface PageHeadProps {
  title: string;
  description: string;
  path: string;
  image?: string;
  type?: 'website' | 'article' | 'product';
  keywords?: string[];
  noIndex?: boolean;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function removeMeta(attr: 'name' | 'property', key: string) {
  if (typeof document === 'undefined') return;
  document.head.querySelector(`meta[${attr}="${key}"]`)?.remove();
}

export default function PageHead({
  title,
  description,
  path,
  image = DEFAULT_OG_IMAGE,
  type = 'website',
  keywords,
  noIndex = false,
}: PageHeadProps) {
  useEffect(() => {
    const fullTitle = title.includes(SITE_NAME) || title.includes('WMPC') ? title : `${title} · ${SITE_NAME}`;
    const absolute = `${SITE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
    const absImage = image.startsWith('http') ? image : `${SITE_URL}${image.startsWith('/') ? '' : '/'}${image}`;

    document.title = fullTitle;

    upsertMeta('name', 'description', description);
    if (keywords?.length) upsertMeta('name', 'keywords', keywords.slice(0, 15).join(', '));
    upsertMeta('name', 'robots', noIndex ? 'noindex, nofollow, noarchive' : 'index, follow, max-image-preview:large');
    upsertLink('canonical', absolute);

    // Open Graph
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:url', absolute);
    upsertMeta('property', 'og:image', absImage);
    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:locale', 'en_US');

    // Twitter
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', absImage);

    return () => {
      // Leave the tags in place on unmount — the next PageHead (or server
      // metadata) will overwrite. Removing them can cause a flash of empty
      // metadata during client navigations.
    };
  }, [title, description, path, image, type, keywords, noIndex]);

  return null;
}
