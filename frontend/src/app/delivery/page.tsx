import type { Metadata } from 'next';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/delivery');

const OPTIONS = [
  ['📦', 'Standard delivery', 'Tracked delivery through vetted local and international partners, with clear delivery windows at checkout.'],
  ['⚡', 'Express delivery', 'Same-day and next-day options in supported cities, prioritised from dispatch to doorstep.'],
  ['🌍', 'Cross-border shipping', 'Customs-aware international delivery with duties and delivery estimates shown before you pay.'],
  ['🏬', 'Vendor fulfilment', 'Pick, pack and dispatch from your own warehouse or use a WMPC fulfilment partner.'],
  ['🔄', 'Returns logistics', 'Prepaid or tracked return labels and drop-off points, with status updates until the refund is released.'],
  ['🚚', 'Courier network', 'Verified couriers and fleet partners with performance monitoring and proof of delivery.'],
];

export default function DeliveryPage() {
  return (
    <PublicFeaturePage
      path="/delivery"
      actions={
        <>
          <Link href="/track-order" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-primary-100">Track an order</Link>
          <Link href="/delivery/login" className="rounded-lg bg-white/10 px-5 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">Courier sign in</Link>
        </>
      }
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Delivery that keeps its promise</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Every WMPC order is fulfilled by verified vendors and delivery partners, with tracking from dispatch to
          doorstep. Delivery options and costs are shown before checkout, and eligible orders are covered by buyer
          protection until they arrive.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {OPTIONS.map(([icon, title, copy]) => (
            <article key={title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-xl" aria-hidden="true">{icon}</span>
              <h3 className="mt-2 text-sm font-extrabold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-600">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">For buyers</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
            <li>• Live tracking and delivery notifications by email and in-app.</li>
            <li>• Clear delivery estimates before you pay.</li>
            <li>• Protected delivery on eligible orders.</li>
            <li>• Easy returns with tracked labels.</li>
          </ul>
          <Link href="/track-order" className="mt-4 inline-block text-[11px] font-bold text-primary-700 hover:underline">Track your order →</Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">For vendors &amp; couriers</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
            <li>• Print labels, book pickups and manage dispatch in one place.</li>
            <li>• Fulfilment SLAs and performance insight per vendor.</li>
            <li>• Courier job assignment, earnings and proof of delivery.</li>
            <li>• Returns inspection and refund status in the same workflow.</li>
          </ul>
          <div className="mt-4 flex gap-3">
            <Link href="/sell" className="text-[11px] font-bold text-primary-700 hover:underline">Start selling →</Link>
            <Link href="/delivery/login" className="text-[11px] font-bold text-primary-700 hover:underline">Courier portal →</Link>
          </div>
        </div>
      </section>

      <section className="rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold">Need a delivery partner?</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-slate-300">
            Join the WMPC courier network or speak to our logistics team about fulfilment for your business.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
          <Link href="/contact" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-primary-100">Talk to logistics</Link>
          <Link href="/services" className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white hover:bg-primary-600">Browse services</Link>
        </div>
      </section>
    </PublicFeaturePage>
  );
}
