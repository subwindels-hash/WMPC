import type { MetadataRoute } from 'next';
import { SITE_URL, PRIVATE_ROUTE_PREFIXES } from '@/lib/seo';
import { PUBLIC_ROUTES } from '@/lib/publicRoutes';

/**
 * Unified robots.txt for SEO + AEO + GEO.
 *
 * Disallows every private / authenticated surface (private routes list is
 * the single source of truth in lib/seo.ts so the middleware, sitemap and
 * robots.txt stay in sync). Allows the public content tree and points
 * crawlers to the XML sitemap index.
 *
 * Generative-ai agents (GPTBot, Google-Extended, ClaudeBot, PerplexityBot,
 * Applebot-Extended, etc.) are not blanket-blocked: GEO requires AI
 * crawlers to be able to read brand facts, product descriptions, FAQs
 * and public help content to cite WMPC. If a future policy decision is
 * made to opt out, it belongs here as a single Disallow line per user
 * agent — not scattered across pages.
 */
export default function robots(): MetadataRoute.Robots {
  const privatePaths = [
    ...new Set([
      ...PRIVATE_ROUTE_PREFIXES,
      // Dynamic segments that are never public.
      '/r/',
      // Query-only surfaces that should never appear as standalone URLs.
      '/*?add=',
      '/*?buy=',
      '/*?modal=',
      '/*?drawer=',
    ]),
  ];

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: privatePaths,
      },
      // Generative AI / answer-engine bots: allow public pages so they can
      // cite WMPC content in answers (GEO), but explicitly block auth-only
      // paths and cart/checkout for privacy.
      {
        userAgent: ['GPTBot', 'ChatGPT-User', 'Google-Extended', 'PerplexityBot', 'ClaudeBot', 'Claude-Web', 'Applebot-Extended', 'Bytespider', 'cohere-ai', 'Amazonbot', 'Diffbot', 'FacebookBot'],
        allow: '/',
        disallow: privatePaths,
      },
      // Block AI scrapers that disrespect rate limits / offer opt-out.
      {
        userAgent: ['CCBot', 'anthropic-ai'],
        disallow: ['/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
