'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
interface Article { title: string; summary: string; sections: Array<{ heading: string; body: string }>; whenToSeekCare: string; notice?: string }
export default function ArticlePage() {
  const params = useParams<{ slug: string }>();
  const [article, setArticle] = useState<Article | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => { api.get(`/pharmacy/education/${params.slug}`).then((r) => setArticle(r.data?.data)).catch(() => setMissing(true)); }, [params.slug]);
  return (
    <PublicFeaturePage path="/health/education" eyebrow="WMPC Health · Education" title={article?.title ?? 'Health education'} description={article?.summary}>
      {missing ? <p className="rounded-xl bg-white p-5 text-xs">This article was not found. <Link className="font-bold text-primary-700" href="/health/education">Back to the library</Link></p>
        : !article ? <p className="text-xs text-slate-500">Loading…</p> : (
        <article className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {article.sections.map((s) => (<section key={s.heading}><h2 className="text-sm font-bold text-slate-900">{s.heading}</h2><p className="mt-1 text-xs leading-6 text-slate-700">{s.body}</p></section>))}
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900"><strong>When to seek care:</strong> {article.whenToSeekCare}</p>
          <p className="text-[11px] text-slate-400">{article.notice}</p>
        </article>)}
    </PublicFeaturePage>
  );
}
