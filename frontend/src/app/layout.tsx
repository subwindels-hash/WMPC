import type { Metadata, Viewport } from 'next';
import Providers from './Providers';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'WINDELS MarketPlace Community',
    template: '%s · WINDELS MarketPlace Community',
  },
  description:
    'WINDELS MarketPlace Community — the Enterprise Commerce Operating System: marketplace, fintech, AI, and governance.',
  applicationName: 'WINDELS MarketPlace Community',
  keywords: ['marketplace', 'Nigeria', 'fintech', 'wallet', 'escrow', 'e-commerce', 'WMPC'],
  authors: [{ name: 'WINDELS Group' }],
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: 'WINDELS MarketPlace Community',
    title: 'WINDELS MarketPlace Community',
    description: 'Enterprise Commerce Operating System — marketplace, fintech, AI.',
  },
  twitter: { card: 'summary_large_image', title: 'WINDELS MarketPlace Community' },
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#4f46e5',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-gray-50 text-gray-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
