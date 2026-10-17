'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';

interface Category { id: number; name: string; slug?: string }
const FALLBACK: Category[] = ['Electronics', 'Fashion', 'Home & Kitchen', 'Beauty', 'Phones & Tablets', 'Computing', 'Groceries', 'Baby & Kids', 'Sports', 'Automotive', 'Books', 'Digital Products']
  .map((name, i) => ({ id: i + 1, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') }));
const ICONS = ['📱', '👕', '🏠', '💄', '📲', '💻', '🛒', '🧸', '⚽', '🚙', '📚', '🎧'];

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>(FALLBACK);
  useEffect(() => {
    api.get('/products/categories').then((r) => {
      const data = r.data?.data;
      if (Array.isArray(data) && data.length) setCategories(data);
    }).catch(() => undefined);
  }, []);

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="bg-gradient-to-br from-primary-950 via-primary-950 to-slate-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-primary-300">Shop by category</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">Every category. Every theme. One marketplace.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Browse verified vendors across all WMPC categories — the same catalogue appears in every homepage theme.</p>
        </div>
      </section>
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-10 sm:grid-cols-3 sm:px-6 lg:grid-cols-4 lg:px-8">
        {categories.map((c, i) => (
          <Link key={c.id} href={`/products?category=${c.slug ?? c.id}`} className="group rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:ring-primary-300">
            <div className="text-4xl">{ICONS[i % ICONS.length]}</div>
            <h2 className="mt-3 text-sm font-extrabold group-hover:text-primary-700">{c.name}</h2>
            <p className="mt-1 text-xs text-slate-500">Shop now →</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
