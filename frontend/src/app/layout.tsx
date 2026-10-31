import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import Providers from './Providers';
import WebVitalsReporter from '@/components/observability/WebVitalsReporter';
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, DEFAULT_TITLE, PRIMARY_LOCALE, SITE_NAME, SITE_URL } from '@/lib/seo';
import './globals.css';

// ── Performance: self-hosted Inter via next/font
// Display swap prevents FOIT, preload + subset latin cuts font payload
// by ~60% vs full unicode. Variable font is served as a single WOFF2
// with automatic fallback via next/font's size-adjust.
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  preload: true,
  fallback: ['system-ui', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
  adjustFontFallback: true,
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
    'Nigeria marketplace',
    'global marketplace',
    'online shopping',
    'e-commerce',
    'vendors',
    'services',
    'secure commerce',
    'gift cards Nigeria',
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
    languages: {
      'en-NG': '/',
    },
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
    'dc.language': 'en-NG',
    'dc.rights': 'Copyright (c) WINDELS Group',
  },
};

export const viewport: Viewport = {
  themeColor: '#e67817',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG" className={inter.className}>
      <head>
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_API_URL?.startsWith('http') ? new URL(process.env.NEXT_PUBLIC_API_URL).origin : SITE_URL} crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://fonts.gstatic.com" />
      </head>
      <body className="font-sans antialiased bg-gray-50 text-gray-900">
        <Providers>{children}</Providers>
        <WebVitalsReporter />
      </body>
    </html>
  );
}
