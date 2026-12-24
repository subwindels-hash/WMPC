import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/software-licensing', buildMetadata({
  title: 'Software Licensing — WMPC',
  description: 'Buy, manage and verify software licenses for digital products on WMPC.',
  path: '/software-licensing',
}));

const features = [
  { title: 'For buyers', body: 'Find your purchased licenses, manage installations and access eligible software updates from your library.', href: '/library/licenses', action: 'Go to My Licenses' },
  { title: 'For software creators', body: 'Publish digital software with license plans, manage releases and support, and review license activity.', href: '/vendor/products', action: 'Explore vendor tools' },
  { title: 'Public verification', body: 'Check whether a WMPC managed software license is currently valid. Verification does not reveal the key holder or purchase history.', href: '/license/verify', action: 'Verify a license' },
];

export default function SoftwareLicensingPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-14 text-slate-900 sm:py-20">
      <div className="mx-auto max-w-6xl">
        <Link href="/" className="text-sm font-semibold text-orange-800 hover:underline">← WMPC Marketplace</Link>
        <section className="mt-8 overflow-hidden rounded-3xl bg-slate-950 px-6 py-12 text-white sm:px-12 sm:py-16">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-orange-300">WMPC · Digital software</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">Software licensing, built into the marketplace.</h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-300">A dedicated place to discover licensed digital products, manage your software purchases, and help creators deliver and support their products.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/software" className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-bold text-white hover:bg-orange-400">Browse the software store</Link>
            <Link href="/license/verify" className="rounded-xl border border-white/30 px-5 py-3 text-sm font-bold text-white hover:bg-white/10">Verify a license</Link>
          </div>
        </section>
        <section aria-label="Licensing options" className="mt-8 grid gap-4 md:grid-cols-3">
          {features.map((feature) => <article key={feature.title} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold">{feature.title}</h2>
            <p className="mt-3 flex-1 text-sm leading-6 text-slate-600">{feature.body}</p>
            <Link href={feature.href} className="mt-6 text-sm font-bold text-orange-800 hover:underline">{feature.action} →</Link>
          </article>)}
        </section>
        <p className="mt-8 text-xs leading-5 text-slate-500">License availability and capabilities depend on the product and seller. Always review the product’s terms before purchase.</p>
      </div>
    </main>
  );
}
