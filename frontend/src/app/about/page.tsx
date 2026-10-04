import type { Metadata } from 'next';
import Link from 'next/link';
import ShareWmpc from '@/components/share/ShareWmpc';
import { DEFAULT_OG_IMAGE, SITE_URL } from '@/lib/seo';

// Customer Marketplace Experience §33 — About WMPC.
// Server-rendered and indexable: this is a public brand surface, not a
// dashboard screen, so it carries real metadata and no client bundle.

export const metadata: Metadata = {
  title: 'About WMPC — Windels Marketplace Community',
  description:
    'WINDELS Marketplace Community connects customers with trusted vendors across Nigeria and beyond — one account, one wallet, one order history across web, mobile, WhatsApp and Telegram.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About Windels Marketplace Community',
    description: 'Everything you need. From people and businesses you can trust.',
    type: 'website',
    url: `${SITE_URL}/about`,
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: 'WINDELS Marketplace Community' }],
  },
};

const PILLARS = [
  {
    title: 'One trusted marketplace',
    body: 'Food, fashion, electronics, beauty, digital goods, services and livestock — from verified vendors with real ratings and reviews, not anonymous listings.',
  },
  {
    title: 'Money you control',
    body: 'A WMPC wallet, gift cards and loyalty points sit alongside cards, bank transfer and the payment providers enabled in your region. Every movement is ledger-backed.',
  },
  {
    title: 'Vendors who get paid',
    body: 'Vendor earnings, settlement and delivery are tracked per vendor order, so buying from several stores at once never mixes anyone’s money up.',
  },
  {
    title: 'Shop where you already are',
    body: 'Web, the WMPC mobile app, WhatsApp and Telegram all talk to the same catalogue, the same cart and the same order history. No channel has its own rules.',
  },
];

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-12 px-6 py-12" data-testid="about-wmpc">
      <header className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">About WMPC</p>
        <h1 className="text-4xl font-bold tracking-tight">Windels Marketplace Community</h1>
        <p className="text-lg text-gray-600">
          Everything you need. From people and businesses you can trust.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">What we are</h2>
        <p className="text-gray-700">
          WMPC is a community marketplace. Independent vendors run their own stores, set their own
          prices and manage their own stock — and WMPC provides the shared infrastructure that makes
          buying from them safe: verified identities, escrowed payments, tracked delivery, honest
          reviews and a support team you can actually reach.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">How WMPC works for you</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {PILLARS.map((pillar) => (
            <article key={pillar.title} className="rounded-xl border bg-white p-5">
              <h3 className="font-semibold">{pillar.title}</h3>
              <p className="mt-2 text-sm text-gray-600">{pillar.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Your data and your privacy</h2>
        <p className="text-gray-700">
          Your orders, wallet, addresses and payment history belong to you and are visible only to
          you. Location is used to show nearby vendors and estimate delivery — never shared with
          other customers, and never exposed at a precision finer than the service requires.
        </p>
      </section>

      <section className="flex flex-wrap gap-3 border-t pt-8">
        <Link href="/search" className="rounded-lg bg-primary-600 px-5 py-2.5 font-medium text-white">
          Start shopping
        </Link>
        <Link href="/stores" className="rounded-lg border px-5 py-2.5 font-medium">
          Browse vendors
        </Link>
        <Link href="/contact" className="rounded-lg border px-5 py-2.5 font-medium">
          Contact WMPC
        </Link>
        {/* §34 — share WMPC itself */}
        <ShareWmpc url="/" label="Share WMPC" className="[&>button]:px-5 [&>button]:py-2.5" />
      </section>
    </main>
  );
}
