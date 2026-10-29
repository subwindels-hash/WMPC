import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import BuilderRenderer, { builderMetadata } from '@/components/builder/BuilderRenderer';
import PopupRuntime, { type PopupPayload } from '@/components/builder/PopupRuntime';
import type { RenderedDocument } from '@/lib/builder/types';
import { serverApiBase } from '@/lib/serverApi';

// ============================================================
// Customer-facing storefront route: /s/<store>/<page…>
//
// A React SERVER component. It fetches the PUBLISHED document, the store's
// header/footer chrome and any eligible popups — all with their queries
// already resolved against the live catalog — renders them to HTML and emits
// SEO metadata. The only client JavaScript is the popup runtime, and only
// when the store actually has a popup (spec §36, §37, §42).
// ============================================================

export const revalidate = 60; // ISR: fast pages, fresh within a minute (§39)

function apiBase(): string {
  // Server-side fetches need an absolute origin: the public '/api/v1' is a
  // browser-proxy path that Node's fetch cannot resolve (see lib/serverApi).
  return serverApiBase();
}

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiBase()}${path}`, { next: { revalidate }, headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const payload = await response.json();
    return (payload?.data ?? null) as T | null;
  } catch {
    return null;
  }
}

function storeSearchParams(store: string): Record<string, string> {
  if (!store || store === 'marketplace') return {};
  if (/^\d+$/.test(store)) return { vendorId: store };
  return { store };
}

async function fetchDocument(store: string, slugParts: string[] | undefined): Promise<RenderedDocument | null> {
  const slug = (slugParts ?? []).join('/') || 'home';
  const params = new URLSearchParams({
    kind: slug === 'home' ? 'HOME' : 'PAGE',
    slug,
    ...storeSearchParams(store),
  });
  return getJson<RenderedDocument>(`/builder/render?${params.toString()}`);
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
  const sp = new URLSearchParams(storeSearchParams(store)).toString();
  const vendorQuery = sp ? `?${sp}` : '';

  // Page, chrome and popups are fetched in parallel — the chrome must not
  // serialise behind the page body.
  const [document, chrome, popups] = await Promise.all([
    fetchDocument(store, slug),
    getJson<{ header: RenderedDocument | null; footer: RenderedDocument | null }>(`/builder/chrome${vendorQuery}`),
    getJson<PopupPayload[]>(`/builder/popups${vendorQuery}`),
  ]);
  if (!document) notFound();

  const structuredData = document.seo?.structuredData;
  return (
    <>
      {structuredData && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      )}
      {chrome?.header && <BuilderRenderer document={chrome.header} scopeId={`wb-header-${chrome.header.id}`} />}
      <BuilderRenderer document={document} scopeId={`wb-${document.id}`} />
      {chrome?.footer && <BuilderRenderer document={chrome.footer} scopeId={`wb-footer-${chrome.footer.id}`} />}
      {popups && popups.length > 0 && <PopupRuntime popups={popups} />}
    </>
  );
}
