'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import { isLandingPage, pageName, WEBSITE_PAGES } from '@/lib/websitePages';
import { errorMessage, SMALL } from './fields';

interface Saved { page: string; published: boolean; scheduledAt: string | null }
const editor = (page: string) => (page === '/' ? '/dashboard/admin/homepage-builder' : `/dashboard/admin/homepage-builder?page=${encodeURIComponent(page)}`);

/** Every public page of the site, each opening in the website builder. */
export default function WebsitePages() {
  const router = useRouter();
  const [saved, setSaved] = useState<Saved[]>([]);
  const [query, setQuery] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/homepage-builder', { params: { list: 'pages' } })
      .then((res) => setSaved(Array.isArray(res.data?.data) ? res.data.data : []))
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const state = new Map(saved.map((row) => [row.page, row]));
  const pages = [...new Set([...WEBSITE_PAGES, ...saved.map((row) => row.page).filter(isLandingPage)])]
    .filter((page) => `${pageName(page)} ${page}`.toLowerCase().includes(query.trim().toLowerCase()));
  const landing = `/pages/${slug.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;

  return <section aria-label="Website pages" className="space-y-3 rounded-xl border bg-white p-4">
    <div>
      <h2 className="text-lg font-black text-slate-900">Website pages</h2>
      <p className="text-sm text-slate-600">Choose a page to design. The header, menu and footer for all pages are in the <Link className="underline" href={editor('/')}>Homepage Builder</Link>.</p>
    </div>
    {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-xs font-bold">Find a page<input className="mt-1 block rounded-lg border px-3 py-2 text-sm font-normal" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (isLandingPage(landing)) router.push(editor(landing)); }}>
        <label className="text-xs font-bold">New landing page name<input className="mt-1 block rounded-lg border px-3 py-2 text-sm font-normal" value={slug} maxLength={60} onChange={(e) => setSlug(e.target.value)} /></label>
        <button type="submit" className={SMALL} disabled={!isLandingPage(landing)}>Create</button>
      </form>
    </div>
    <ul className="max-h-96 divide-y overflow-y-auto">
      {pages.map((page) => {
        const row = state.get(page);
        return <li key={page} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span><span className="font-semibold">{pageName(page)}</span> <span className="text-xs text-slate-500">{page}</span></span>
          <span className="flex items-center gap-3">
            <span className="text-xs text-slate-500">{row?.scheduledAt ? 'Scheduled' : row?.published ? 'Published' : row ? 'Draft' : 'Not customised'}</span>
            <Link className={SMALL} href={editor(page)} aria-label={`Edit ${pageName(page)}`}>Edit</Link>
          </span>
        </li>;
      })}
    </ul>
  </section>;
}
