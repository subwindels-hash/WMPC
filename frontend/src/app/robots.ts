import type { MetadataRoute } from 'next';

// Session 5 — SEO (Step 46). robots.txt via the Next.js Metadata API.
const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/dashboard', '/checkout', '/cart', '/wallet', '/orders', '/messages', '/security'],
      },
    ],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
