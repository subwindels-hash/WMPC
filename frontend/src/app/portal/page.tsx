import type { Metadata } from 'next';
import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/constants';

export const metadata: Metadata = {
  title: 'Sign in to your account',
  description: 'Choose the WMPC portal for customers, vendors, delivery partners and marketplace administrators.',
  robots: { index: false, follow: false },
};

const PORTALS = [
  { role: 'CUSTOMER', href: '/customer/login', icon: '🛍️', copy: 'Shop, track orders, manage returns and your account.' },
  { role: 'VENDOR', href: '/vendor/login', icon: '🏪', copy: 'Manage your store, catalogue, orders and payouts.' },
  { role: 'DELIVERY', href: '/delivery/login', icon: '🚚', copy: 'Accept delivery jobs and manage your earnings.' },
  { role: 'ADMIN', href: '/admin/login', icon: '⚙️', copy: 'Operational management, moderation and support.' },
  { role: 'SUPER_ADMIN', href: '/super-admin/login', icon: '🔐', copy: 'Platform governance and full administrative control.' },
  { role: 'CONTROL_ADMIN', href: '/control-admin/login', icon: '🛡️', copy: 'Permission-limited administrative access.' },
];

export default function PortalPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950 px-4 py-12 text-white">
      <div className="pointer-events-none absolute -left-32 top-0 h-80 w-80 rounded-full bg-violet-600/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" aria-hidden="true" />

      <div className="relative mx-auto max-w-5xl">
        <header className="text-center">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
            <span className="flex h-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-fuchsia-500 px-3 text-xl font-black text-white">
              <span className="-mr-1 -rotate-12">W</span>
              <span className="rotate-12">W</span>
            </span>
            <span className="text-left">
              <strong className="block text-sm font-extrabold leading-none tracking-tight text-white">
                WINDELS <span className="text-violet-300">MARKETPLACE</span>
              </strong>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">Shop. Sell. Succeed.</span>
            </span>
          </Link>
          <h1 className="mt-7 text-3xl font-black tracking-tight sm:text-4xl">Choose your account</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-400">
            One marketplace, one secure sign-in. Customers, vendors, delivery partners and administrators each have a
            dedicated workspace.
          </p>
        </header>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PORTALS.map((portal) => (
            <Link
              key={portal.role}
              href={portal.href}
              className="group rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-violet-400/40 hover:bg-white/[0.08]"
            >
              <span className="text-2xl" aria-hidden="true">{portal.icon}</span>
              <h2 className="mt-2 text-sm font-extrabold text-white">{ROLE_LABELS[portal.role] ?? portal.role}</h2>
              <p className="mt-1 text-[11px] leading-5 text-slate-400">{portal.copy}</p>
              <span className="mt-3 inline-block text-[10px] font-bold text-violet-300 opacity-0 transition group-hover:opacity-100">Continue →</span>
            </Link>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-xs sm:flex-row">
          <p className="text-slate-400">New to WMPC? Create a free customer account in minutes.</p>
          <div className="flex gap-2">
            <Link href="/register" className="rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-slate-950 hover:bg-violet-100">Create account</Link>
            <Link href="/help" className="rounded-lg bg-white/10 px-4 py-2 text-[11px] font-bold text-white ring-1 ring-white/15 hover:bg-white/20">Get help</Link>
          </div>
        </div>

        <p className="mt-6 text-center text-[10px] leading-4 text-slate-500">
          Protected by encryption and monitored for fraud. Need help accessing your account?{' '}
          <Link href="/contact" className="font-semibold text-violet-300 hover:underline">Contact support</Link>.
        </p>
      </div>
    </main>
  );
}
