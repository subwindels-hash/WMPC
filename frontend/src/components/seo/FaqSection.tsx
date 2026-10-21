import type { FaqPair } from '@/lib/seo';
import JsonLd from './JsonLd';
import { faqSchema } from '@/lib/seo';

/**
 * Answer-Engine-Optimised FAQ section.
 *
 * Renders questions with concise, direct answers *and* emits a Schema.org
 * FAQPage JSON-LD block so Google, Bing, Perplexity, ChatGPT and other
 * answer/generative engines can pick up the page as an answer source.
 *
 * Rules for content:
 *   • Each answer must stand alone (no "see above").
 *   • Lead with the direct answer in 1–2 sentences; add context after.
 *   • Do not invent policy, pricing, availability or support details.
 *   • Keep questions in natural language — exactly what a user types.
 */
export default function FaqSection({
  items,
  heading = 'Frequently asked questions',
  caption,
}: {
  items: FaqPair[];
  heading?: string;
  caption?: string;
}) {
  if (!items.length) return null;
  const schema = faqSchema(items);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm" aria-labelledby="faq-heading">
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Answers</p>
      <h2 id="faq-heading" className="mt-1 text-base font-extrabold text-slate-900">{heading}</h2>
      {caption && <p className="mt-2 text-sm leading-6 text-slate-600">{caption}</p>}
      {schema && <JsonLd data={schema} />}
      <dl className="mt-5 divide-y divide-slate-200">
        {items.map(({ question, answer }) => (
          <div key={question} className="py-4">
            <dt className="text-sm font-semibold text-slate-900">{question}</dt>
            <dd className="mt-2 text-sm leading-6 text-slate-600">{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
