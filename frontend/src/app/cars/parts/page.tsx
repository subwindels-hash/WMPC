'use client';

import { Suspense, useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { addToCart } from '@/store/cartSlice';
import CompareButton from '@/components/products/CompareButton';
import { errorText, gold, input, money, panel, silver } from '@/components/cars/lib';
import { KINDS, LISTING_TYPES, PART_CONDITIONS, conditionName, type CatalogRow, type Department } from '@/components/mobility/lib';

interface Item {
  id: number; name: string; price: number; currency: string; stock: number; condition: string; vendor_id: number; vendorName: string; images: unknown;
  average_rating: number; rating_count: number; universalFit: boolean; shippingAvailable: boolean; deliveryLocation: string;
  brand: { name: string } | null; category: { name: string } | null;
}
const firstImage = (images: unknown): string | undefined => {
  const list = Array.isArray(images) ? images : (images as { images?: string[] } | null)?.images;
  return list?.[0];
};
const TEXT: Array<[string, string, string]> = [
  ['q', 'Keyword', ''], ['make', 'Brand or make', ''], ['model', 'Model', ''], ['partNumber', 'Part number (OEM or maker)', ''],
  ['year', 'Year', 'AUTOMOTIVE MOTORCYCLE'], ['engine', 'Engine type', 'AUTOMOTIVE'], ['trim', 'Trim', 'AUTOMOTIVE'], ['cc', 'Engine capacity (cc)', 'MOTORCYCLE'],
  ['bicycleType', 'Bicycle type', 'BICYCLE'], ['frameSize', 'Frame size', 'BICYCLE'], ['wheelSize', 'Wheel size', 'BICYCLE'],
  ['minPrice', 'Minimum price', ''], ['maxPrice', 'Maximum price', ''],
];
const NUMERIC = new Set(['year', 'cc', 'minPrice', 'maxPrice']);

function PartsSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const dispatch = useDispatch();
  const query = params.toString();
  const [form, setForm] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ items: Item[]; total: number; page: number; pages: number } | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/mobility/categories').then((r) => setDepartments(r.data.data)).catch(() => undefined);
    api.get('/mobility/catalog').then((r) => setCatalog(r.data.data)).catch(() => undefined);
  }, []);
  const load = useCallback(() => {
    const current = Object.fromEntries(new URLSearchParams(query));
    setForm(current); setError(''); setResult(null);
    api.get('/mobility/search', { params: current }).then((r) => setResult(r.data.data)).catch((e) => setError(errorText(e)));
  }, [query]);
  useEffect(load, [load]);

  const go = (values: Record<string, string>) => {
    const next = new URLSearchParams(Object.entries(values).filter(([, v]) => v !== ''));
    router.push(`/cars/parts?${next}`);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); const { page: _page, ...rest } = form; go(rest); };
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const select = (key: string, title: string, options: Array<[string, string]>) => (
    <label className="block text-xs font-semibold text-slate-700">{title}
      <select className={input} value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)}>
        {key !== 'sort' && <option value="">Any</option>}{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
  const rows = catalog.filter((c) => !form.kind || c.kind === form.kind);
  const makes = [...new Set(rows.map((c) => c.make))];
  const models = [...new Set(rows.filter((c) => c.model && (!form.make || c.make.toLowerCase() === form.make.toLowerCase())).map((c) => c.model))];

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-2xl font-bold text-slate-900">Parts, accessories and bicycles</h1>
      <p className="text-sm text-slate-600">Enter your car, motorcycle or bicycle to see what fits it.</p>
      <form onSubmit={submit} className={`${panel} mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4`}>
        {select('kind', 'Fits a', KINDS)}
        {select('type', 'Listing type', LISTING_TYPES)}
        {select('categoryId', 'Category', departments.flatMap((d) => [[String(d.id), `${d.name} (all)`] as [string, string], ...d.children.map((c) => [String(c.id), `${d.name} › ${c.name}`] as [string, string])]))}
        {select('condition', 'Condition', PART_CONDITIONS)}
        {TEXT.filter(([, , kinds]) => !form.kind || !kinds || kinds.includes(form.kind)).map(([key, title]) => (
          <label key={key} className="block text-xs font-semibold text-slate-700">{title}
            <input className={input} type={NUMERIC.has(key) ? 'number' : 'text'} min={NUMERIC.has(key) ? 0 : undefined} list={key === 'make' ? 'mobility-makes' : key === 'model' ? 'mobility-models' : undefined}
              value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
          </label>
        ))}
        {select('sort', 'Sort', [['newest', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['rating', 'Top rated']])}
        <datalist id="mobility-makes">{makes.map((m) => <option key={m} value={m} />)}</datalist>
        <datalist id="mobility-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
        <div className="flex items-end gap-2 sm:col-span-2"><button className={gold}>Search</button><Link className={silver} href="/cars/parts">Clear</Link></div>
      </form>

      {error && <p role="alert" className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-800">{error} <button className="underline" onClick={load}>Retry</button></p>}
      {!result && !error && <p className="mt-6 text-sm">Loading…</p>}
      {result && (
        <>
          <p className="mt-4 text-sm text-slate-600" aria-live="polite">{result.total} listing(s)</p>
          <ul className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {result.items.map((p) => {
              const image = firstImage(p.images);
              return (
                <li key={p.id} className={`${panel} flex flex-col`}>
                  <Link href={`/products/${p.id}`} className="block">
                    {image && <img src={image} alt={p.name} className="aspect-[4/3] w-full rounded-md object-cover" loading="lazy" />}
                    <h2 className="mt-2 font-semibold text-slate-900">{p.name}</h2>
                  </Link>
                  <p className="text-xs text-slate-600">{[p.brand?.name, p.category?.name, conditionName(p.condition)].filter(Boolean).join(' · ')}</p>
                  <p className="mt-1 font-bold">{money(p.price, p.currency)}</p>
                  <p className="text-xs text-slate-600">
                    {p.stock > 0 ? `${p.stock} available` : 'Out of stock'} · {p.deliveryLocation}
                    {p.rating_count > 0 ? ` · ★ ${Number(p.average_rating).toFixed(1)} (${p.rating_count})` : ''}{p.universalFit ? ' · Universal fit' : ''}
                  </p>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                    {p.shippingAvailable ? (
                      <button className={gold} disabled={p.stock <= 0} onClick={() => {
                        dispatch(addToCart({ productId: p.id, vendorId: p.vendor_id, vendorName: p.vendorName, name: p.name, price: Number(p.price), image, maxStock: p.stock }));
                        toast.success('Added to cart');
                      }}>Add to cart</button>
                    ) : <Link className={silver} href={`/products/${p.id}`}>Collection only</Link>}
                    <CompareButton productId={p.id} compact />
                  </div>
                </li>
              );
            })}
          </ul>
          {result.items.length === 0 && <p className={`${panel} mt-2 text-sm`}>Nothing matches. Try fewer details, or search by part number.</p>}
          {result.pages > 1 && (
            <nav aria-label="Pages" className="mt-4 flex items-center gap-3 text-sm">
              <button className={silver} disabled={result.page <= 1} onClick={() => go({ ...form, page: String(result.page - 1) })}>Previous</button>
              <span>Page {result.page} of {result.pages}</span>
              <button className={silver} disabled={result.page >= result.pages} onClick={() => go({ ...form, page: String(result.page + 1) })}>Next</button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

export default function PartsPage() {
  return <Suspense fallback={<p className="p-6 text-sm">Loading…</p>}><PartsSearch /></Suspense>;
}
