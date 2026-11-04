'use client';

import Link from 'next/link';

/** An API outage is not the same as a missing article. */
export default function BlogError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="bg-slate-50 px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-2xl font-black text-slate-900">The Journal is temporarily unavailable</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">We could not load this page. Please try again in a moment.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-800">Try again</button>
          <Link href="/blog" className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50">Back to the Blog</Link>
        </div>
      </div>
    </main>
  );
}
