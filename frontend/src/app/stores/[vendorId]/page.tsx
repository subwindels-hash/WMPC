import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import VendorStorePageClient from '@/components/stores/VendorStorePage.client';
import JsonLd from '@/components/seo/JsonLd';
import { SITE_URL, breadcrumbSchema, buildMetadata, localBusinessSchema } from '@/lib/seo';
import { serverApiBase } from '@/lib/serverApi';

// Absolute server-side origin (lib/serverApi): the public '/api/v1' proxy
// path is not resolvable by Node's fetch, which silently emptied SEO data.
const apiBase = serverApiBase();

async function fetchVendor(vendorId: number) {
  try {
    const res = await fetch(`${apiBase}/storefront/vendors/${vendorId}`, {
      next: { revalidate: 600, tags: [`vendor:${vendorId}`] },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as null | {
      id: number;
      business_name?: string | null;
      description?: string | null;
      logo_url?: string | null;
      cover_url?: string | null;
      city?: string | null;
      state?: string | null;
      country?: string | null;
      phone?: string | null;
      is_verified?: boolean;
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ vendorId: string }> }): Promise<Metadata> {
  const { vendorId } = await params;
  const id = Number(vendorId);
  const path = `/stores/${id}`;
  const fallback = buildMetadata({ title: 'Store — WMPC', description: 'Verified vendor storefront on WINDELS Marketplace Community.', path });
  if (!Number.isSafeInteger(id) || id <= 0) return fallback;
  const v = await fetchVendor(id);
  if (!v) return fallback;
  return buildMetadata({
    title: `${v.business_name || 'Store'} | WMPC Storefront`,
    description: (v.description || `Shop from ${v.business_name || 'this verified vendor'} on WINDELS Marketplace Community.`).slice(0, 155),
    path,
    image: v.cover_url || v.logo_url || undefined,
    type: 'website',
    keywords: [v.business_name, 'WMPC vendor', 'verified store', v.city, v.state].filter(Boolean) as string[],
  });
}

export default async function VendorStorePage({ params }: { params: Promise<{ vendorId: string }> }) {
  const { vendorId } = await params;
  const id = Number(vendorId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const v = await fetchVendor(id);
  const blocks: Record<string, unknown>[] = [];
  if (v?.business_name) {
    blocks.push(localBusinessSchema({
      name: v.business_name,
      description: v.description,
      url: `/stores/${id}`,
      image: v.cover_url || v.logo_url || undefined,
      addressLocality: v.city || undefined,
      addressRegion: v.state || undefined,
      telephone: v.phone || undefined,
      addressCountry: v.country || undefined,
    }));
    blocks.push(breadcrumbSchema([
      { name: 'Home', url: '/' },
      { name: 'Stores & Vendors', url: '/store' },
      { name: v.business_name },
    ]));
  }
  return (
    <>
      {blocks.length > 0 && <JsonLd data={blocks} />}
      <VendorStorePageClient />
    </>
  );
}

export const revalidate = 600;
