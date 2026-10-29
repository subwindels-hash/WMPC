'use client';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { groups } from '@/components/digital-services/catalog';

export default function DigitalServices() {
  return <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'DELIVERY']}><DashboardLayout>
    <div className="space-y-8">
      <header className="rounded-2xl bg-slate-900 p-6 text-white sm:p-8"><p className="text-xs font-bold uppercase tracking-widest text-orange-300">WMPC · Your account</p><h1 className="mt-2 text-3xl font-bold">Digital Services</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Discover the services planned for your WMPC account. Purchases will only be offered after providers and complete workflows have been verified.</p><div className="mt-5 flex flex-wrap gap-3"><Link className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900" href="/dashboard/digital-services/usage">Usage & transaction history →</Link><Link className="rounded-lg border border-slate-500 px-4 py-2 text-sm font-semibold" href="/wallet">Your wallet</Link></div></header>
      {groups.map(group => <section key={group.title}><h2 className="text-xl font-bold text-slate-900">{group.title}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{group.items.map(([slug, name, icon, description]) => <Link key={slug} href={`/dashboard/digital-services/${slug}`} className="rounded-xl border border-slate-200 bg-white p-5 transition hover:border-orange-300"><div className="flex items-start justify-between gap-3"><span aria-hidden="true" className="text-2xl">{icon}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">Unavailable</span></div><h3 className="mt-3 font-bold text-slate-900">{name}</h3><p className="mt-1 text-sm text-slate-600">{description}</p><span className="mt-4 block text-sm font-semibold text-orange-800">View details →</span></Link>)}</div></section>)}
    </div>
  </DashboardLayout></ProtectedRoute>;
}
