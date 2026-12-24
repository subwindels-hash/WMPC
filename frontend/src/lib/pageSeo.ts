/**
 * Search titles and descriptions set in the website builder. A page keeps its
 * built-in metadata for every field left empty, and whenever the API is away.
 */
import type { Metadata } from 'next';
import { serverApiBase } from './serverApi';

interface PageSeo { title?: string; description?: string; image?: string; noindex?: boolean }

async function publishedSeo(page: string): Promise<PageSeo | null> {
  try {
    const res = await fetch(`${serverApiBase()}/storefront/homepage?page=${encodeURIComponent(page)}`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    return (await res.json())?.data?.layout?.page?.seo ?? null;
  } catch {
    return null;
  }
}

export function applySeo(base: Metadata, seo: PageSeo | null): Metadata {
  if (!seo) return base;
  const text = {
    ...(seo.title ? { title: seo.title } : {}),
    ...(seo.description ? { description: seo.description } : {}),
  };
  const images = seo.image ? { images: [seo.image] } : {};
  return {
    ...base,
    ...text,
    // Stops the site-wide title suffix being added to the editor's own title.
    ...(seo.title ? { title: { absolute: seo.title } } : {}),
    ...(base.openGraph || seo.title || seo.description || seo.image ? { openGraph: { ...base.openGraph, ...text, ...images } } : {}),
    ...(base.twitter || seo.image ? { twitter: { ...base.twitter, ...text, ...images } } : {}),
    ...(seo.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

export function withPageSeo(page: string, base: Metadata) {
  return async function generateMetadata(): Promise<Metadata> {
    return applySeo(base, await publishedSeo(page));
  };
}
