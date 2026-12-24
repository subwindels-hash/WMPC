/**
 * Search titles and descriptions set in the website builder. A page keeps its
 * built-in metadata for every field left empty, and whenever the API is away.
 */
import type { Metadata } from 'next';
import { serverApiBase } from './serverApi';
import type { PublicSlider } from '@/components/sliders/types';
import type { PublishedLayout } from '@/components/homepage-builder/types';

interface PageSeo { title?: string; description?: string; image?: string; noindex?: boolean }

/** A page's published builder layout as the server sees it, or null. */
export async function publishedLayout(page: string): Promise<PublishedLayout | null> {
  try {
    const res = await fetch(`${serverApiBase()}/storefront/homepage?page=${encodeURIComponent(page)}`, {
      next: { revalidate: 60 },
      // A slow API must not hold up the page; the browser asks again anyway.
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    return (await res.json())?.data?.layout ?? null;
  } catch {
    return null;
  }
}

/** Saved sliders assigned to an address. Not cached here: an ended campaign should stop. */
export async function publishedSliders(address: string): Promise<PublicSlider[]> {
  try {
    const res = await fetch(`${serverApiBase()}/storefront/homepage?sliders=${encodeURIComponent(address)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    return res.ok ? (await res.json())?.data?.sliders ?? [] : [];
  } catch {
    return [];
  }
}

const publishedSeo = async (page: string): Promise<PageSeo | null> => (await publishedLayout(page))?.page?.seo ?? null;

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
