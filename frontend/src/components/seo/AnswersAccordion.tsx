'use client';

import { useState } from 'react';
import type { FaqPair } from '@/lib/seo';
import JsonLd from './JsonLd';
import { faqSchema } from '@/lib/seo';

/**
 * "Answers" accordion — a collapsible FAQ section designed to sit just above
 * the global footer. Renders as a compact heading that, once opened, reveals
 * direct answers in dropdown/accordion style. The FAQPage JSON-LD is always
 * emitted (for AEO/GEO) regardless of whether the panel is open, because
 * search/answer engines need structured data regardless of UI state.
 */
export default function AnswersAccordion({
  items,
  eyebrow = 'Answers',
  heading = 'Answers about WMPC',
  caption = 'Quick answers that cover what new visitors and buyers most often ask.',
}: {
  items: FaqPair[];
  eyebrow?: string;
  heading?: string;
  caption?: string;
}) {
  const [open, setOpen] = useState(false);
  const [openItems, setOpenItems] = useState<Set<number>>(new Set());

  if (!items.length) return null;
  const schema = faqSchema(items);

  const toggleItem = (idx: number) => {
    setOpenItems((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx); else next.add(idx);
      return next;
    });
  };

  return (
    <section
      aria-label={heading}
      className="border-t border-slate-200 bg-white"
    >
      {schema && <JsonLd data={schema} />}
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="answers-panel"
          className="flex w-full items-start justify-between gap-4 text-left"
        >
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">{eyebrow}</p>
            <h2 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">{heading}</h2>
            {!open && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{caption}</p>}
          </div>
          <span
            aria-hidden="true"
            className={`mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-300 text-slate-600 transition-transform ${open ? 'rotate-45 bg-slate-100' : ''}`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-5 w-5">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
          </span>
        </button>

        {open && (
          <div id="answers-panel" className="mt-5 space-y-2">
            <p className="text-sm leading-6 text-slate-600">{caption}</p>
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50/60">
              {items.map((item, idx) => {
                const isOpen = openItems.has(idx);
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      onClick={() => toggleItem(idx)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left"
                    >
                      <span className="text-sm font-semibold text-slate-900">{item.question}</span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4">
                          <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 text-sm leading-6 text-slate-600">{item.answer}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
