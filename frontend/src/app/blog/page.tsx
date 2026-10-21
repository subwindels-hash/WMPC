import type { Metadata } from 'next';
import Link from 'next/link';
import BlogListClient from './BlogListClient';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'WMPC Blog — Buying guides, vendor stories and marketplace news',
  description:
    'Buying guides, vendor stories, product explainers and platform news from the WINDELS Marketplace Community team.',
  path: '/blog',
  type: 'website',
  keywords: ['WMPC blog', 'marketplace news', 'buying guides Nigeria', 'vendor stories', 'e-commerce tips'],
});

export default function BlogPage() {
  return (
    <>
      <JsonLd data={[
        { '@context': 'https://schema.org', '@type': 'Blog', name: 'WMPC Blog', url: 'https://www.windelslife.com/blog', description: 'Buying guides, vendor stories and platform news from WINDELS Marketplace Community.' },
        breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Blog', url: '/blog' }]),
      ]} />
      <div className="bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <nav aria-label="Breadcrumb" className="mb-4 flex gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
            <Link href="/" className="hover:underline">Home</Link>
            <span aria-hidden="true">/</span>
            <span>Blog</span>
          </nav>
          <header className="mb-6">
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary-700">Journal</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Latest from the marketplace</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Buying guides, vendor stories and platform news — published for the WMPC community.</p>
          </header>
          <BlogListClient />
        </div>
      </div>
    </>
  );
}
