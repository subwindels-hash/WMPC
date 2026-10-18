'use client';

import { useId, useState, type FormEvent } from 'react';

const DRAFT_KEY = 'wmpc-rfq-draft';

const BENEFITS = [
  'Matched to eligible published suppliers',
  'Request pricing, quantities and lead times',
  'Compare quotes and contact suppliers in Messages',
  'No obligation — request as many quotes as you like',
];

const FIELDS = [
  { name: 'productName', label: 'Product name', type: 'text', required: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'quantity', label: 'Quantity', type: 'number' },
  { name: 'targetPrice', label: 'Target price (₦)', type: 'number' },
  { name: 'deliveryLocation', label: 'Delivery location', type: 'text' },
  { name: 'deadline', label: 'Deadline', type: 'date' },
  { name: 'specifications', label: 'Specifications', type: 'textarea' },
] as const;

type DraftValues = Record<string, string>;

/** Collapsible RFQ (request for quotation) form. Drafts are kept in this browser only. */
export default function RfqRequest() {
  const id = useId();
  const [status, setStatus] = useState('');

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: DraftValues = {};
    for (const field of FIELDS) values[field.name] = String(data.get(field.name) ?? '');
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(values));
      setStatus('Draft saved on this device.');
    } catch {
      setStatus('Could not save the draft in this browser.');
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
          <span id={`${id}-title`} className="text-sm font-extrabold text-slate-900">RFQ · Request for Quotation</span>
          <span aria-hidden="true" className="text-xs font-bold text-primary-700 transition group-open:rotate-180">▾</span>
        </summary>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <h2 className="text-base font-black text-slate-900">Need Something Custom?</h2>
            <p className="mt-2 text-xs leading-5 text-slate-600">
              Post your sourcing request — product, quantity, target price and deadline. Eligible WMPC vendors can review published requests and submit quotes.
            </p>
            <ul className="mt-3 space-y-2 text-xs text-slate-700">
              {BENEFITS.map(text => (
                <li key={text} className="flex gap-2"><span aria-hidden="true" className="font-bold text-emerald-600">✓</span><span>{text}</span></li>
              ))}
            </ul>
          </div>

          <form onSubmit={saveDraft} className="grid gap-3 sm:grid-cols-2" aria-label="Request for quotation">
            {FIELDS.map(field => {
              const fieldId = `${id}-${field.name}`;
              const wide = field.type === 'textarea' ? 'sm:col-span-2' : '';
              return (
                <div key={field.name} className={`flex flex-col gap-1 ${wide}`}>
                  <label htmlFor={fieldId} className="text-[11px] font-bold text-slate-700">{field.label}{'required' in field && field.required ? ' *' : ''}</label>
                  {field.type === 'textarea' ? (
                    <textarea id={fieldId} name={field.name} rows={3} className="rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                  ) : (
                    <input id={fieldId} name={field.name} type={field.type} required={'required' in field && field.required} className="rounded-lg border border-slate-200 px-3 py-2 text-xs" />
                  )}
                </div>
              );
            })}
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <button type="submit" className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">Save request draft</button>
              <p role="status" className="text-[11px] text-slate-500">{status}</p>
            </div>
          </form>
        </div>
      </details>
    </section>
  );
}
