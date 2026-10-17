import type { MetadataRoute } from 'next';

// Session 5 — PWA (Step 48). Web app manifest via the Next.js Metadata API.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'WINDELS MarketPlace Community',
    short_name: 'WMPC',
    description: 'Enterprise Commerce Operating System — marketplace, fintech, AI.',
    id: 'https://www.windelslife.com/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#f9fafb',
    theme_color: '#e67817',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    categories: ['shopping', 'finance', 'business'],
  };
}
