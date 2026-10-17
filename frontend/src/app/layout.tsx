import type { Metadata, Viewport } from 'next';
import Providers from './Providers';
import { DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE, DEFAULT_TITLE, SITE_NAME, SITE_URL } from '@/lib/seo';
import './globals.css';
import MarketplaceFooter from '@/components/layout/MarketplaceFooter';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: DEFAULT_TITLE, template: `%s · ${SITE_NAME}` },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ['WINDELS', 'WMPC', 'marketplace', 'Nigeria', 'shopping', 'vendors', 'services', 'secure commerce'],
  authors: [{ name: 'WINDELS Group', url: SITE_URL }],
  creator: 'WINDELS Group',
  publisher: 'WINDELS Group',
  category: 'marketplace',
  referrer: 'origin-when-cross-origin',
  formatDetection: { email: false, address: false, telephone: false },
  openGraph: {
    type: 'website', locale: 'en_NG', url: SITE_URL, siteName: SITE_NAME,
    title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION,
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: { card: 'summary_large_image', title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, images: [DEFAULT_OG_IMAGE] },
  icons: { icon: [{ url: '/icon.png', sizes: '32x32', type: 'image/png' }], apple: [{ url: '/apple-icon.png', sizes: '180x180' }] },
  manifest: '/manifest.webmanifest',
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : undefined,
  },
};

export const viewport: Viewport = { themeColor: '#5b21b6', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en-NG"><body className="font-sans antialiased bg-gray-50 text-gray-900"><Providers>{children}<MarketplaceFooter /></Providers></body></html>;
}
