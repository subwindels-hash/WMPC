/**
 * Unified SEO + AEO + GEO Configuration
 * ---------------------------------------
 * Single source of truth for all discoverability metadata across WMPC:
 *   SEO  — Search Engine Optimization (titles, meta, canonical, sitemap)
 *   AEO  — Answer Engine Optimization (FAQPage, QAPage, SpeakableSpec,
 *          direct-answer blocks so Google/Perplexity/Bing/ChatGPT can cite
 *          concise answers to customer questions)
 *   GEO  — Generative Engine Optimization (AI-citation-friendly content
 *          signals: Organization, WebSite, BreadcrumbList, Author,
 *          AboutPage, ContactPage schema; consistent brand identifiers
 *          across every public page)
 *
 * Do NOT split this into three parallel systems. SEO, AEO and GEO share
 * the same metadata surface — the functions below compose Next.js Metadata
 * and JSON-LD structured data from one registry.
 */

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.windelslife.com').replace(/\/$/, '');
export const SITE_NAME = 'WINDELS Marketplace Community';
export const SITE_NAME_SHORT = 'WMPC';
export const DEFAULT_TITLE = 'WINDELS Marketplace Community — Shop. Sell. Succeed.';
export const DEFAULT_DESCRIPTION =
  'Discover trusted vendors, products, services, live shopping and secure commerce on WINDELS Marketplace Community.';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/brand/windels-social-card.png`;

/** Default locale + regions the marketplace primarily serves. */
export const PRIMARY_LOCALE = 'en_US';
export const DEFAULT_COUNTRY = 'NG';

/** Consistent brand identity used by Organization / WebSite JSON-LD. */
export const ORGANIZATION = {
  name: SITE_NAME,
  legalName: 'Windels Marketplace Community',
  alternateName: SITE_NAME_SHORT,
  url: SITE_URL,
  logo: `${SITE_URL}/icon-512.png`,
  slogan: 'Shop. Sell. Succeed.',
  description:
    'Windels Marketplace Community (WMPC) is a global multi-vendor marketplace connecting verified vendors, creators and service providers with buyers in supported countries worldwide.',
  foundingDate: '2024',
  // Do NOT invent address/phone/email here. Populate these only once the
  // business publishes verified contact details via the admin SEO panel.
  address: null as null | {
    streetAddress?: string;
    addressLocality?: string;
    addressRegion?: string;
    postalCode?: string;
    addressCountry: string;
  },
  contactPoint: null as null | { telephone?: string; email?: string; contactType: string; areaServed?: string; availableLanguage?: string[] },
  sameAs: [] as string[], // Verified social profiles — added via admin when available.
};

/**
 * Route classification used by robots, canonical resolution, and the admin
 * SEO audit. Anything under PRIVATE_ROUTE_PREFIXES returns a noindex header
 * (X-Robots-Tag: noindex, nofollow) via middleware AND is disallowed in
 * robots.txt so private pages can never leak into a search index.
 */
export const PRIVATE_ROUTE_PREFIXES = [
  '/dashboard',
  '/admin',
  '/control-admin',
  '/super-admin',
  '/checkout',
  '/cart',
  '/wallet',
  '/orders',
  '/messages',
  '/account',
  '/profile',
  '/api/',
  '/_next/',
  '/customer',
  '/vendor/login',
  '/vendor/products',
  '/vendor/analytics',
  '/vendor/fulfillment',
  '/vendor/kitchen',
  '/vendor/bulk-upload',
  '/vendor/coupons',
  '/vendor/promotions',
  '/vendor/flash-sales',
  '/vendor/subscription-commerce',
  '/vendor/success',
  '/vendor/onboarding',
  '/delivery/login',
  '/cms',
  '/secrets',
  '/backup',
  '/r/', // Short-link redirect surface (never indexed directly).
];

/** Query params that should be stripped from canonical URLs. */
export const NON_CANONICAL_QUERY_PARAMS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'gclid', 'fbclid', 'ref', 'ref_src', 'source', 'sess_id', 'sessionid',
  'add', 'buy', 'modal', 'drawer', 'tab',
];

// ── Schema.org type helpers ──────────────────────────────────────────────

export interface FaqPair {
  question: string;
  answer: string; // Plain-text concise answer (used for AEO direct answers).
}

/** Build a valid Schema.org FAQPage JSON-LD block (AEO). */
export function faqSchema(items: FaqPair[]) {
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  };
}

/** Build a valid Schema.org BreadcrumbList JSON-LD block. */
export function breadcrumbSchema(items: Array<{ name: string; url?: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url ? `${SITE_URL}${item.url.startsWith('/') ? '' : '/'}${item.url}` : undefined,
    })),
  };
}

/** Organization JSON-LD — emitted once on the homepage (GEO). */
export function organizationSchema() {
  const base: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: ORGANIZATION.name,
    legalName: ORGANIZATION.legalName,
    alternateName: ORGANIZATION.alternateName,
    url: ORGANIZATION.url,
    logo: ORGANIZATION.logo,
    slogan: ORGANIZATION.slogan,
    description: ORGANIZATION.description,
    foundingDate: ORGANIZATION.foundingDate,
  };
  if (ORGANIZATION.address) base.address = { '@type': 'PostalAddress', ...ORGANIZATION.address };
  if (ORGANIZATION.contactPoint) base.contactPoint = { '@type': 'ContactPoint', ...ORGANIZATION.contactPoint };
  if (ORGANIZATION.sameAs.length) base.sameAs = ORGANIZATION.sameAs;
  return base;
}

/** WebSite JSON-LD with SearchAction (GEO + Sitelinks Searchbox). */
export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: 'en',
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

/** About / Contact pages — schema.org AboutPage / ContactPage. */
export function aboutPageSchema() {
  // mainEntity references Organization by @id rather than inlining the full
  // object, so Google sees one Organization on the page (prevents duplicates).
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: 'About WMPC',
    url: `${SITE_URL}/about`,
    mainEntity: { '@id': `${SITE_URL}/#organization` },
  };
}
export function contactPageSchema() {
  return { '@context': 'https://schema.org', '@type': 'ContactPage', name: 'Contact WMPC', url: `${SITE_URL}/contact` };
}

/** Product schema helper — never invents price/reviews/availability. */
export function productSchema(p: {
  name: string;
  description?: string | null;
  image?: string | string[] | null;
  sku?: string | null;
  brand?: string | null;
  categoryName?: string | null;
  price?: number | string | null;
  currency?: string | null;
  availability?: 'in_stock' | 'out_of_stock' | 'preorder' | string;
  url: string;
  aggregateRating?: { ratingValue: number; reviewCount: number } | null;
}) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    description: p.description || undefined,
    url: p.url.startsWith('http') ? p.url : `${SITE_URL}${p.url}`,
  };
  if (p.image) schema.image = Array.isArray(p.image) ? p.image : [p.image];
  if (p.sku) schema.sku = p.sku;
  if (p.brand) schema.brand = { '@type': 'Brand', name: p.brand };
  if (p.categoryName) schema.category = p.categoryName;

  if (p.price != null && !Number.isNaN(Number(p.price))) {
    const availabilityMap: Record<string, string> = {
      in_stock: 'https://schema.org/InStock',
      out_of_stock: 'https://schema.org/OutOfStock',
      preorder: 'https://schema.org/PreOrder',
    };
    schema.offers = {
      '@type': 'Offer',
      priceCurrency: p.currency || 'NGN',
      price: Number(p.price),
      availability: availabilityMap[p.availability || 'in_stock'] || 'https://schema.org/InStock',
      url: schema.url,
      seller: { '@type': 'Organization', name: SITE_NAME },
    };
  }
  // Only include AggregateRating when we have real review data (>=1 review).
  if (p.aggregateRating && p.aggregateRating.reviewCount > 0 && p.aggregateRating.ratingValue > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(p.aggregateRating.ratingValue),
      reviewCount: Number(p.aggregateRating.reviewCount),
    };
  }
  return schema;
}

/** Article / BlogPosting schema. */
export function articleSchema(p: {
  type?: 'Article' | 'BlogPosting' | 'NewsArticle';
  headline: string;
  description?: string | null;
  image?: string | null;
  datePublished?: string | null;
  dateModified?: string | null;
  authorName?: string | null;
  url: string;
  publisherName?: string;
  publisherLogo?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': p.type || 'BlogPosting',
    headline: p.headline.slice(0, 110),
    description: p.description || undefined,
    image: p.image || DEFAULT_OG_IMAGE,
    datePublished: p.datePublished || undefined,
    dateModified: p.dateModified || p.datePublished || undefined,
    author: p.authorName ? { '@type': 'Person', name: p.authorName } : { '@type': 'Organization', name: SITE_NAME },
    publisher: {
      '@type': 'Organization',
      name: p.publisherName || SITE_NAME,
      logo: { '@type': 'ImageObject', url: p.publisherLogo || `${SITE_URL}/icon-512.png` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': p.url.startsWith('http') ? p.url : `${SITE_URL}${p.url}` },
    inLanguage: 'en',
  };
}

/** Service schema for /services pages. */
export function serviceSchema(p: {
  name: string;
  description: string;
  url: string;
  provider?: string;
  areaServed?: string[];
  serviceType?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: p.name,
    description: p.description,
    url: p.url.startsWith('http') ? p.url : `${SITE_URL}${p.url}`,
    provider: { '@type': 'Organization', name: p.provider || SITE_NAME },
    areaServed: p.areaServed || ['Worldwide'],
    serviceType: p.serviceType || p.name,
  };
}

/** Organization/Store for a vendor storefront. */
export function localBusinessSchema(p: {
  name: string;
  description?: string | null;
  url: string;
  image?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  telephone?: string | null;
  priceRange?: string;
  addressCountry?: string;
}) {
  const out: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    name: p.name,
    url: p.url.startsWith('http') ? p.url : `${SITE_URL}${p.url}`,
    description: p.description || undefined,
    image: p.image || undefined,
    priceRange: p.priceRange || undefined,
  };
  if (p.addressLocality || p.addressRegion || p.telephone) {
    out.address = {
      '@type': 'PostalAddress',
      addressLocality: p.addressLocality || undefined,
      addressRegion: p.addressRegion || undefined,
      addressCountry: p.addressCountry || undefined,
    };
  }
  if (p.telephone) out.telephone = p.telephone;
  return out;
}

/** Breadcrumb helper for category pages. */
export function categoryBreadcrumb(categoryName: string, categorySlug?: string) {
  return breadcrumbSchema([
    { name: 'Home', url: '/' },
    { name: 'Categories', url: '/categories' },
    { name: categoryName, url: categorySlug ? `/categories/${categorySlug}` : undefined },
  ]);
}

/**
 * Compose a Next.js Metadata object from shared defaults + per-page values.
 * Ensures canonical URLs, open graph, twitter, robots are consistent and
 * never omit privacy-safe defaults.
 */
import type { Metadata } from 'next';

export interface PageSeoInput {
  title: string;
  description: string;
  path: string; // canonical path, e.g. '/products/123'
  image?: string;
  type?: 'website' | 'article' | 'profile'; // Next.js OpenGraph accepts these three
  noIndex?: boolean; // Set true for auth-only / utility pages
  keywords?: string[];
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
  section?: string;
  alternates?: Metadata['alternates'];
}

export function buildMetadata(input: PageSeoInput): Metadata {
  const url = `${SITE_URL}${input.path}`;
  const image = input.image || DEFAULT_OG_IMAGE;
  const index = input.noIndex ? false : true;
  return {
    title: input.title,
    description: input.description,
    keywords: input.keywords?.slice(0, 15),
    alternates: {
      canonical: input.path,
      ...input.alternates,
    },
    robots: {
      index,
      follow: index,
      googleBot: { index, follow: index, 'max-image-preview': 'large', 'max-snippet': -1 },
    },
    openGraph: {
      title: input.title,
      description: input.description,
      url,
      siteName: SITE_NAME,
      locale: PRIMARY_LOCALE,
      type: input.type || 'website',
      images: [{ url: image, width: 1200, height: 630, alt: input.title }],
      publishedTime: input.publishedTime,
      modifiedTime: input.modifiedTime,
      authors: input.authors,
      section: input.section,
    },
    twitter: {
      card: 'summary_large_image',
      title: input.title,
      description: input.description,
      images: [image],
    },
  };
}
