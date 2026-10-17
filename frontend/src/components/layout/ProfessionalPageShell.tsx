import Link from 'next/link';
import type { ReactNode } from 'react';

export interface ShellSection { heading: string; body: ReactNode }

/**
 * Shared professional layout for WMPC's public information pages
 * (About, Help, FAQ, Shipping, Terms, Privacy, …): hero band, content
 * sections and a help CTA — consistent on every theme.
 */
export default function ProfessionalPageShell({ eyebrow, title, intro, sections, children }: {
  eyebrow: string; title: string; intro: string; sections?: ShellSection[]; children?: ReactNode;
}) {
  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="bg-gradient-to-br from-violet-950 via-indigo-950 to-slate-950 text-white">
        <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-violet-300">{eyebrow}</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">{intro}</p>
        </div>
      </section>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        {sections?.map((s) => (
          <section key={s.heading} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-base font-extrabold">{s.heading}</h2>
            <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">{s.body}</div>
          </section>
        ))}
        {children}
        <section className="rounded-2xl bg-violet-700 p-6 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="font-extrabold">Still need help?</h2>
            <p className="mt-1 text-sm text-violet-100">Our global support team replies within one business day.</p>
          </div>
          <div className="mt-4 flex gap-2 sm:mt-0">
            <Link href="/help" className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-violet-800">Help Centre</Link>
            <Link href="/contact" className="rounded-lg bg-violet-900 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/30">Contact us</Link>
          </div>
        </section>
      </div>
    </main>
  );
}
