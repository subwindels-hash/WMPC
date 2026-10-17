import type { Metadata } from 'next';
import Link from 'next/link';
import { ROLE_LABELS } from '@/lib/constants';
import { BrandLockup } from '@/components/brand/BrandLogo';

export const metadata: Metadata = {
  title: 'Administrative Portals',
  description: 'Dedicated administrative sign-in gateway for Admin, Super Admin and Control Admin personnel.',
  robots: { index: false, follow: false },
};

const ADMIN_PORTALS = [
  { role: 'ADMIN', href: '/admin/login', icon: '⚙️', copy: 'Operational management, moderation and support.' },
  { role: 'SUPER_ADMIN', href: '/super-admin/login', icon: '🔐', copy: 'Platform governance and full administrative control.' },
  { role: 'CONTROL_ADMIN', href: '/control-admin/login', icon: '🛡️', copy: 'Permission-limited administrative access.' },
];

export default function AdminPortalPage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950 px-4 py-12 text-white">
      <div className="pointer-events-none absolute -left-32 top-0 h-80 w-80 rounded-full bg-primary-600/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-primary-500/10 blur-3xl" aria-hidden="true" />

      <div className="relative mx-auto max-w-5xl">
        <header className="text-center">
          <Link href="/" className="inline-flex items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-10" priority />
          </Link>
          <p className="mt-6 text-[11px] font-black uppercase tracking-[0.22em] text-primary-300">Restricted Access</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Administrative Portals</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-400">
            Dedicated gateway for authorized WMPC platform administrators, governance officers and control operators.
          </p>
        </header>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ADMIN_PORTALS.map((portal) => (
            <Link
              key={portal.role}
              href={portal.href}
              className="group rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-primary-400/40 hover:bg-white/[0.08]"
            >
              <span className="text-2xl" aria-hidden="true">{portal.icon}</span>
              <h2 className="mt-2 text-sm font-extrabold text-white">{ROLE_LABELS[portal.role] ?? portal.role}</h2>
              <p className="mt-1 text-[11px] leading-5 text-slate-400">{portal.copy}</p>
              <span className="mt-3 inline-block text-[10px] font-bold text-primary-300 opacity-0 transition group-hover:opacity-100">Continue →</span>
            </Link>
          ))}
        </div>

        <p className="mt-8 text-center text-[10px] leading-4 text-slate-500">
          All administrative sessions are logged and monitored under RBAC/ABAC governance.{' '}
          <Link href="/portal" className="font-semibold text-primary-300 hover:underline">Return to user portals</Link>.
        </p>
      </div>
    </main>
  );
}
