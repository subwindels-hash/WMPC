import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { headers } from 'next/headers';
import Providers from './Providers';
import InitialContentProvider from '@/components/layout/InitialContent';
import { publishedLayout, publishedSliders } from '@/lib/pageSeo';
import { websitePageFor } from '@/lib/websitePages';
import { fetchServerLocalization } from '@/lib/localization/serverContext';
import WebVitalsReporter from '@/components/observability/WebVitalsReporter';
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, DEFAULT_TITLE, PRIMARY_LOCALE, SITE_NAME, SITE_URL } from '@/lib/seo';
import './globals.css';

// ── Performance & Offline Determinism: self-hosted Inter WOFF2 via next/font/local
// Eliminates build-time/dev-time network dependency on external Google Font CDNs
// (air-gapped CI + VPC Docker builds), prevents FOIT with display: swap, and
// serves 35 KB content-hashed WOFF2 directly from /_next/static/media.
const inter = localFont({
  src: [
    { path: './fonts/inter-latin-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/inter-latin-600.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  preload: true,
  fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
  adjustFontFallback: 'Arial',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: DEFAULT_TITLE, template: `%s · ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'WINDELS',
    'WMPC',
    'marketplace',
    'global marketplace',
    'online shopping',
    'e-commerce',
    'vendors',
    'services',
    'secure commerce',
    'live shopping',
    'buy and sell online',
  ],
  authors: [{ name: 'WINDELS Group', url: SITE_URL }],
  creator: 'WINDELS Group',
  publisher: 'WINDELS Group',
  category: 'marketplace',
  referrer: 'origin-when-cross-origin',
  formatDetection: { email: false, address: false, telephone: false },
  openGraph: {
    type: 'website',
    locale: PRIMARY_LOCALE,
    url: SITE_URL,
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  icons: {
    icon: [{ url: '/icon.png', sizes: '32x32', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png', sizes: '180x180' }],
  },
  manifest: '/manifest.webmanifest',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : undefined,
  },
  // GEO: tell generative engines what sources to prefer citing.
  other: {
    'ai-content-declaration': 'human-authored-with-ai-assistance',
    'dc.publisher': SITE_NAME,
    'dc.language': 'en',
    'dc.rights': 'Copyright (c) WINDELS Group',
  },
};

export const viewport: Viewport = {
  themeColor: '#e67817',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Sections published in the website builder go into the server HTML, so that
  // search engines read the same page visitors do.
  const address = (await headers()).get('x-wmpc-path') ?? '';
  const page = websitePageFor(address.split('?')[0] ?? '');
  // Localization, the published layout and the sliders are independent
  // round trips (localization is resolved before the first byte so SSR HTML
  // is already priced in the visitor's currency — no Naira flash for a UK
  // shopper, no currency leaking through a cached page). Run them
  // concurrently instead of gating the layout/sliders on the localization
  // answer, so a cold 30 s cache costs one round trip, not two in series.
  const [localization, layout, sliders] = await Promise.all([
    fetchServerLocalization(),
    page ? publishedLayout(page) : null,
    address ? publishedSliders(address) : [],
  ]);
  const initialPageLayout = page ? { page, layout } : null;
  const initialSliders = address ? { address, sliders } : null;

  return (
    <html lang="en" className={inter.className}>
      <head>
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_API_URL?.startsWith('http') ? new URL(process.env.NEXT_PUBLIC_API_URL).origin : SITE_URL} crossOrigin="anonymous" />
      </head>
      <body className={`${inter.className} antialiased bg-gray-50 text-gray-900`}>
        <InitialContentProvider value={{ pageLayout: initialPageLayout, sliders: initialSliders }}>
          <Providers initialLocalization={localization}>{children}</Providers>
        </InitialContentProvider>
        <WebVitalsReporter />
      </body>
    </html>
  );
}
