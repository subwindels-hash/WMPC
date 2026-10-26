'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
interface Article { slug: string; title: string; summary: string; readMinutes: number }
export default function EducationPage() {
  const [items, setItems] = useState<Article[]>([]);
  useEffect(() => { api.get('/pharmacy/education').then((r) => setItems(r.data?.data ?? [])).catch(() => setItems([])); }, []);
  return (
    <PublicFeaturePage path="/health/education" eyebrow="WMPC Health · Education" title="Health education library" description="General health information for patients. Education only — it does not diagnose or treat and never replaces your own clinician.">
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((a) => (
          <Link key={a.slug} href={`/health/education/${a.slug}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-primary-300">
            <h2 className="text-sm font-bold text-slate-900">{a.title}</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">{a.summary}</p>
            <p className="mt-2 text-[11px] font-semibold text-slate-400">{a.readMinutes} min read</p>
          </Link>
        ))}
      </div>
    </PublicFeaturePage>
  );
}
