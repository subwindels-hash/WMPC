import type { Metadata } from 'next';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/delivery', pageMetadata('/delivery'));

/**
 * Public delivery page.
 *
 * Everything stated here is something the platform actually does today. There
 * are deliberately no claims about same-day coverage, cross-border shipping,
 * guaranteed delivery dates or a live carrier network: no carrier API has been
 * contracted for WMPC yet, and a delivery date is only ever shown when the
 * pricing engine or a carrier quote produced it.
 */
const STEPS = [
  ['🏠', 'Address first', 'Save addresses with state, city, area and postcode. Checkout re-validates every vendor against the address you pick.'],
  ['🧾', 'Price before payment', 'Each vendor\u2019s delivery fee and window are calculated server-side from the destination, the parcel and the rate that applies. If no rate covers the address, checkout says so instead of inventing a fee.'],
  ['📦', 'Vendor prepares', 'The vendor accepts the order inside their deadline, packs it and marks it ready for dispatch — visible on your order page.'],
  ['🚚', 'Recorded handover', 'A parcel only leaves the vendor with a recorded handover reference, so the status you see comes from something that actually happened.'],
  ['📍', 'Verified tracking', 'One status timeline for every carrier: awaiting acceptance, preparing, ready, in transit, out for delivery, delivered, failed, returning, returned. A map appears only when a carrier sent a fresh coordinate.'],
  ['✅', 'Confirmed delivery', 'Delivery is closed by your verification code, a signature or a photo captured at handover — never by a vendor changing a status.'],
  ['🔄', 'Returns', 'Eligible orders can start a return with a reason and photos; the refund follows receipt and inspection under the published policy.'],
];

const NOT_YET = [
  'Guaranteed same-day or next-day delivery in named cities — offered only where a configured rate and a real carrier arrangement exist.',
  'Cross-border shipping commitments.',
  'Pickup points that do not appear in the pickup-point list — unverified locations are never advertised or selectable.',
  'WMPC-operated warehouse fulfilment. The capability is built into the policy engine but is not offered.',
];

export default function DeliveryPage() {
  return (
    <PublicFeaturePage
      path="/delivery"
      actions={
        <>
          <Link href="/track-order" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">Track an order</Link>
          <Link href="/delivery/login" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">Courier sign in</Link>
        </>
      }
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">How a WMPC delivery works</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Delivery is priced and tracked by WMPC itself. Each fee is calculated before you pay, and each status on the
          tracking page is backed by a recorded event from the vendor, the carrier or you.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map(([icon, title, copy]) => (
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
          <h2 className="text-base font-extrabold text-slate-900">What you can rely on</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
            <li>• The delivery fee you approve at checkout is the fee that is charged; the server validates it against the stored quote.</li>
            <li>• Delivery options and windows come from WMPC&apos;s own rate configuration, labelled as estimates where they are estimates.</li>
            <li>• Status updates on the tracking page, by notification, and on your order.</li>
            <li>• Delivery confirmation before any settlement is released.</li>
            <li>• Returns started from the order, with inspection before a refund.</li>
          </ul>
          <Link href="/track-order" className="mt-4 inline-block text-[11px] font-bold text-primary-700 hover:underline">Track your order →</Link>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-extrabold text-slate-900">For vendors</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-slate-600">
            <li>• Orders &amp; Delivery workspace: accept, reject, pack, ready, record handover.</li>
            <li>• Accept and dispatch deadlines with reminders and escalation.</li>
            <li>• Packing slips and carrier labels where the carrier supports them.</li>
            <li>• Returns receipt and inspection, with refund status in the same workflow.</li>
            <li>• On-time performance and shipping cost for your own store only.</li>
          </ul>
          <div className="mt-4 flex gap-3">
            <Link href="/sell" className="text-[11px] font-bold text-primary-700 hover:underline">Start selling →</Link>
            <Link href="/vendor/delivery" className="text-[11px] font-bold text-primary-700 hover:underline">Open Orders &amp; Delivery →</Link>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="text-base font-extrabold text-amber-900">What we do not promise yet</h2>
        <p className="mt-1 text-xs leading-5 text-amber-900">
          We would rather be explicit than disappoint you. These are not offered on WMPC today:
        </p>
        <ul className="mt-2 space-y-1 text-xs leading-5 text-amber-900">
          {NOT_YET.map((item) => (
            <li key={item}>• {item}</li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] leading-5 text-amber-900">
          Pickup points are listed only once a WMPC operator has verified the location, its opening hours and its
          collection process.
        </p>
      </section>

      <section className="rounded-2xl bg-slate-950 p-6 text-white sm:flex sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-extrabold">Questions about a delivery?</h2>
          <p className="mt-1 max-w-xl text-xs leading-5 text-slate-300">
            Open the tracking page for the parcel first — it shows the recorded status history. If something looks wrong,
            contact support from that page.
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
          <Link href="/contact" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#E5E7EB]">Contact support</Link>
          <Link href="/returns" className="rounded-lg bg-primary-600 px-4 py-2 text-xs font-bold text-white hover:bg-primary-700">Start a return</Link>
        </div>
      </section>
    </PublicFeaturePage>
  );
}
