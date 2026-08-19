import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import BuilderRenderer, { builderMetadata } from '@/components/builder/BuilderRenderer';
import type { RenderedDocument } from '@/lib/builder/types';

// ============================================================
// Customer-facing storefront route: /s/<store>/<page…>
//
// A React SERVER component. It fetches the PUBLISHED document (queries already
// resolved against the live catalog by the API), renders it to HTML and emits
// SEO metadata — no builder code, no client fetch waterfall, no flash of empty
// layout. A visitor cannot tell the page was assembled in a visual editor
// (spec §36, §37, §42).
// ============================================================

export const revalidate = 60; // ISR: fast pages, fresh within a minute (§39)

function apiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '');
}

async function fetchDocument(store: string, slugParts: string[] | undefined): Promise<RenderedDocument | null> {
  const slug = (slugParts ?? []).join('/') || 'home';
  const vendorId = /^\d+$/.test(store) ? store : '';
  const params = new URLSearchParams({
    kind: slug === 'home' ? 'HOME' : 'PAGE',
    slug,
    ...(vendorId ? { vendorId } : {}),
  });
  try {
    const response = await fetch(`${apiBase()}/builder/render?${params.toString()}`, {
      next: { revalidate },
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    const payload = await response.json();
    return (payload?.data ?? null) as RenderedDocument | null;
  } catch {
    return null;
  }
}

type PageProps = { params: Promise<{ store: string; slug?: string[] }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { store, slug } = await params;
  const document = await fetchDocument(store, slug);
  if (!document) return { title: 'Page not found' };
  return builderMetadata(document) as Metadata;
}

export default async function StorefrontPage({ params }: PageProps) {
  const { store, slug } = await params;
  const document = await fetchDocument(store, slug);
  if (!document) notFound();

  const structuredData = document.seo?.structuredData;
  return (
    <>
      {structuredData && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      )}
      <BuilderRenderer document={document} scopeId={`wb-${document.id}`} />
    </>
  );
}
