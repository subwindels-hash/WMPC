'use client';

import Link from 'next/link';
import { safeInternalPath } from '@/lib/safeInternalPath';

function safeComparisonPath(value: unknown): string | null {
  if (typeof value !== 'string'
    || !/^\/(?:products|services\/listings|store|stores|gift-cards)\/[a-z0-9][a-z0-9/_?=&%.-]*$/i.test(value)
    || /%(?:2f|5c|2e|25|0[ad])/i.test(value)
    || /(?:^|\/)\.{1,2}(?:\/|$)/.test(value)) return null;
  return safeInternalPath(value);
}

/** Comparison evidence is supplied by the read-only backend. Keep the source
 * link on each row rather than showing an unattributed model recommendation. */
export default function AssistantComparisonCards({ rows, onNavigate }: { rows?: unknown[]; onNavigate?: () => void }) {
  const candidates: Array<Record<string, unknown> & { href: string }> = [];
  for (const value of Array.isArray(rows) ? rows : []) {
    if (!value || typeof value !== 'object') continue;
    const row = value as Record<string, unknown>;
    const href = typeof row.title === 'string' ? safeComparisonPath(row.url) : null;
    if (href) candidates.push({ ...row, href });
    if (candidates.length >= 5) break;
  }
  if (!candidates.length) return null;
  const strings = (value: unknown) => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string').slice(0, 8) : [];
  return (
    <section aria-label="Evidence-backed comparison" className="mt-3 space-y-3 border-t border-slate-200 pt-3">
      <p className="text-xs font-bold text-slate-900">Comparison evidence</p>
      {candidates.map((row, index) => {
        const priced = typeof row.price === 'number' && Number.isFinite(row.price) && row.price >= 0;
        const rated = typeof row.rating === 'number' && row.rating >= 1 && row.rating <= 5 && typeof row.ratingCount === 'number' && row.ratingCount > 0;
        const reasons = strings(row.reasons);
        const caveats = strings(row.caveats);
        return (
          <article key={String(row.sourceKey ?? row.url) + index} className="rounded-lg border border-slate-300 bg-white p-3 text-xs text-slate-800">
            <p className="font-bold text-slate-900">{String(row.title)}</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="font-semibold">Listed price</dt>
              <dd>{priced ? `${typeof row.currency === 'string' ? row.currency : 'Currency not supplied'} ${Number(row.price).toLocaleString(undefined, { maximumFractionDigits: 2 })}${typeof row.priceUnit === 'string' ? ` / ${row.priceUnit}` : ''}` : 'Not supplied'}</dd>
              <dt className="font-semibold">Vendor</dt><dd>{typeof row.vendor === 'string' ? row.vendor : 'Not supplied'} · {row.verified === true ? 'Marked verified on WMPC' : 'Not marked verified'}</dd>
              <dt className="font-semibold">Listed rating</dt><dd>{rated ? `${Number(row.rating).toFixed(1)}/5 (${Number(row.ratingCount)} reviews)` : 'No rated-review evidence supplied'}</dd>
              <dt className="font-semibold">Location</dt><dd>{typeof row.city === 'string' ? row.city : 'Not supplied'}</dd>
              <dt className="font-semibold">Stock</dt><dd>{typeof row.stock === 'number' && Number.isFinite(row.stock) && row.stock >= 0 ? `${row.stock} listed` : 'Not supplied'}</dd>
            </dl>
            {Boolean(row.specifications) && typeof row.specifications === 'object' && row.specifications !== null && Object.entries(row.specifications).length > 0 && <div className="mt-2"><p className="font-semibold">Published specifications</p><dl>{Object.entries(row.specifications).slice(0, 8).filter(([, value]) => typeof value === 'string').map(([name, value]) => <div key={name}><dt className="inline font-semibold">{name}: </dt><dd className="inline">{String(value)}</dd></div>)}</dl></div>}
            {reasons.length > 0 && <div className="mt-2"><p className="font-semibold">Why shown</p><ul className="list-disc pl-4">{reasons.map((reason, n) => <li key={n}>{reason}</li>)}</ul></div>}
            {caveats.length > 0 && <div className="mt-2"><p className="font-semibold">Missing information and limitations</p><ul className="list-disc pl-4">{caveats.map((caveat, n) => <li key={n}>{caveat}</li>)}</ul></div>}
            <Link href={row.href} onClick={onNavigate} className="mt-2 inline-block font-bold text-slate-900 underline">View listing: {String(row.title)}</Link>
          </article>
        );
      })}
      <p className="text-[11px] text-slate-600">Published listing data, not an independent quality assessment. Confirm prices and availability on the listing before checkout.</p>
    </section>
  );
}
