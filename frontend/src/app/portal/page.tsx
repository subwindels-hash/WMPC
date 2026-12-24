import type { Metadata } from 'next';
import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/constants';
import { BrandLockup } from '@/components/brand/BrandLogo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/portal', {
  title: 'Sign in to your account',
  description: 'Choose the WMPC portal for customers, vendors and delivery partners.',
  robots: { index: false, follow: false },
});

const PORTALS = [
  { role: 'CUSTOMER', href: '/customer/login', icon: '🛍️', copy: 'Shop, track orders, manage returns and your account.' },
  { role: 'VENDOR', href: '/vendor/login', icon: '🏪', copy: 'Manage your store, catalogue, orders and payouts.' },
  { role: 'DELIVERY', href: '/delivery/login', icon: '🚚', copy: 'Accept delivery jobs and manage your earnings.' },
];

export default function PortalPage() {
  return (
    <main className="relative min-h-screen bg-gray-50 px-4 py-12 text-gray-900">

      <div className="relative mx-auto max-w-5xl">
        <header className="text-center">
          <Link href="/" className="inline-flex items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-10" priority />
          </Link>
          <h1 className="mt-7 text-3xl font-black tracking-tight text-gray-900 sm:text-4xl">Choose your account</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-gray-500">
            One marketplace, one secure sign-in. Customers, vendors and delivery partners each have a
            dedicated workspace.
          </p>
        </header>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PORTALS.map((portal) => (
            <Link
              key={portal.role}
              href={portal.href}
              className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-primary-400 hover:shadow-md"
            >
              <span className="text-2xl" aria-hidden="true">{portal.icon}</span>
              <h2 className="mt-2 text-sm font-extrabold text-gray-900">{ROLE_LABELS[portal.role] ?? portal.role}</h2>
              <p className="mt-1 text-[11px] leading-5 text-gray-500">{portal.copy}</p>
              <span className="mt-3 inline-block text-[10px] font-bold text-primary-700 opacity-0 transition group-hover:opacity-100">Continue →</span>
            </Link>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 text-xs shadow-sm sm:flex-row">
          <p className="text-gray-500">New to WMPC? Create a free customer account in minutes.</p>
          <div className="flex gap-2">
            <Link href="/register" className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white hover:bg-primary-800">Create account</Link>
            <Link href="/help" className="rounded-lg bg-gray-100 px-4 py-2 text-[11px] font-bold text-gray-900 ring-1 ring-gray-200 hover:bg-gray-200">Get help</Link>
          </div>
        </div>

        <p className="mt-6 text-center text-[10px] leading-4 text-gray-500">
          Protected by encryption and monitored for fraud. Need help accessing your account?{' '}
          <Link href="/contact" className="font-semibold text-primary-300 hover:underline">Contact support</Link>.
        </p>
      </div>
    </main>
  );
}
