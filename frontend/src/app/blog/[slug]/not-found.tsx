import type { Metadata } from 'next';
import Link from 'next/link';
import { buildMetadata } from '@/lib/seo';

/**
 * Not-found surface for an article slug that is missing, unpublished,
 * archived or still scheduled. Deliberately says nothing about why — a draft
 * must not be distinguishable from a URL that never existed.
 */
export const metadata: Metadata = buildMetadata({
  title: 'Article not found — WMPC Journal',
  description: 'This article is not available. Browse the WMPC Journal for buying guides, vendor stories and marketplace news.',
  path: '/blog',
  noIndex: true,
});

export default function ArticleNotFound() {
  return (
    <div className="bg-slate-50 px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary-700">WMPC Journal</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Article not found</h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-600">
          This article does not exist, or it has not been published. Browse the Journal for buying guides, vendor
          stories, marketplace news and practical advice.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href="/blog" className="rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-800">
            Back to the Blog
          </Link>
          <Link href="/help" className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50">
            Visit the Help Center
          </Link>
        </div>
      </div>
    </div>
  );
}
