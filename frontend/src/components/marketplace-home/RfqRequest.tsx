'use client';

import { RfqSection } from '@/components/b2b-home/B2BSections';

/**
 * Collapsible homepage RFQ. Uses the same RFQ form as the WMPC Global B2B Marketplace
 * theme: signed-in users post to /marketplace/rfq; guests save a draft on this device.
 */
export default function RfqRequest() {
  return (
    <details className="group rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-slate-900">RFQ · Request for Quotation</span>
        <span aria-hidden="true" className="text-xs font-bold text-primary-700 transition group-open:rotate-180">▾</span>
      </summary>
      <div className="mt-4">
        <RfqSection locationLabel="" />
      </div>
    </details>
  );
}
