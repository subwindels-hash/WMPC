import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetailPageClient from '@/components/products/ProductDetailPage.client';
import Compatibility from '@/components/mobility/Compatibility';
import JsonLd from '@/components/seo/JsonLd';
import { SITE_URL, breadcrumbSchema, buildMetadata, productSchema } from '@/lib/seo';
import { serverApiBase } from '@/lib/serverApi';

/**
 * Product detail page — server component that emits per-product metadata
 * and JSON-LD (Product, BreadcrumbList) for SEO + AEO + GEO, then hands
 * rendering to the client-side ProductDetailPageClient which owns the
 * interactive gallery, buy box, reviews and recommendations.
 *
 * The server fetch is best-effort: if the backend is unreachable we still
 * render the client page (which retries) but fall back to generic
 * metadata so no product 404s as a crawl error just because of a cold
 * build.
 */

// Absolute server-side origin (lib/serverApi): the public '/api/v1' proxy
// path is not resolvable by Node's fetch, which silently emptied SEO data.
const apiBase = serverApiBase();
const siteUrl = SITE_URL;

async function fetchProduct(id: number) {
  try {
    const res = await fetch(`${apiBase}/products/${id}`, {
      next: { revalidate: 600, tags: [`product:${id}`] },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as null | {
      id: number;
      name: string;
      description?: string | null;
      price?: number | string | null;
      display_price?: number | string | null;
      currency?: string | null;
      stock?: number | null;
      images?: string[] | null;
      cover_image?: string | null;
      slug?: string | null;
      sku?: string | null;
      average_rating?: number | string | null;
      rating_count?: number | null;
      vendor_id?: number | null;
      vendor?: { business_name?: string | null; vendor_profile?: { business_name?: string | null; is_verified?: boolean } | null };
      category?: { name?: string | null } | null;
    };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const productId = Number(id);
  const path = `/products/${productId}`;
  const fallback = buildMetadata({
    title: 'Product — WMPC',
    description: 'Product details on WINDELS Marketplace Community — shop verified vendors with secure checkout and tracked delivery.',
    path,
    type: 'website',
  });
  if (!Number.isSafeInteger(productId) || productId <= 0) return fallback;
  const product = await fetchProduct(productId);
  if (!product) return fallback;
  const price = Number(product.display_price ?? product.price);
  const rating = Number(product.average_rating);
  const reviewCount = Number(product.rating_count);
  const title = `${product.name.slice(0, 55)} | WMPC Marketplace`;
  const description = (product.description || `Buy ${product.name} from verified vendors on WMPC.`).slice(0, 155);
  const image = (product.cover_image || (Array.isArray(product.images) ? product.images[0] : null) || undefined);
  return buildMetadata({
    title,
    description,
    path,
    image,
    type: 'website',
    keywords: [product.name, product.category?.name, 'buy online worldwide', 'WMPC marketplace'].filter(Boolean) as string[],
  });
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const productId = Number(id);
  if (!Number.isSafeInteger(productId) || productId <= 0) notFound();
  const product = await fetchProduct(productId);

  // JSON-LD: Product schema is emitted server-side even when the interactive
  // client UI hydrates later, so crawlers and generative engines always see
  // structured data. We only include Offer and AggregateRating when data is
  // real (never invent prices, availability or reviews).
  const jsonLdBlocks: Record<string, unknown>[] = [];
  if (product) {
    const price = Number(product.display_price ?? product.price);
    const rating = Number(product.average_rating);
    const reviewCount = Number(product.rating_count);
    const stock = Number(product.stock);
    const image = product.cover_image || (Array.isArray(product.images) ? product.images[0] : undefined);
    jsonLdBlocks.push(
      productSchema({
        name: product.name,
        description: product.description,
        image,
        sku: product.sku,
        brand: product.vendor?.vendor_profile?.business_name || product.vendor?.business_name || 'WMPC',
        categoryName: product.category?.name || undefined,
        price: Number.isFinite(price) && price > 0 ? price : null,
        currency: product.currency || 'NGN',
        availability: !Number.isFinite(stock) || stock <= 0 ? 'out_of_stock' : 'in_stock',
        url: `/products/${productId}`,
        aggregateRating: reviewCount > 0 && rating > 0 ? { ratingValue: rating, reviewCount } : null,
      }),
    );
    jsonLdBlocks.push(
      breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Products', url: '/products' },
        { name: product.category?.name || 'All products', url: '/categories' },
        { name: product.name },
      ]),
    );
  }

  return (
    <>
      {jsonLdBlocks.length > 0 && <JsonLd data={jsonLdBlocks} />}
      <ProductDetailPageClient />
      <Compatibility productId={Number(productId)} />
    </>
  );
}

// ISR: revalidate product pages every 10 minutes, allow on-demand revalidation.
export const revalidate = 600;
