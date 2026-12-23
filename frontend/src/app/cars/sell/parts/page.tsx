'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { exact, gold, input, panel, silver, errorText } from '@/components/cars/lib';
import { useAction } from '@/components/cars/useAction';
import Feedback from '@/components/cars/Feedback';
import { LISTING_TYPES, PART_CONDITIONS, describeFitment, kindOfType, type CatalogRow, type Department, type Fitment } from '@/components/mobility/lib';

interface Listing {
  id: number; name: string; price: number; currency: string; stock: number; sku: string | null; condition: string; status: string;
  description: string | null; warranty_info: string | null; model_number: string | null; category_id: number; images: unknown;
  brand: { name: string } | null; status_history: Array<{ note: string | null }>; fitments: Fitment[];
  listing: { listing_type: string; shipping_available: boolean; delivery_location: string; universal_fit: boolean };
}
const EMPTY: Record<string, string> = { listingType: 'AUTOMOTIVE_PART', categoryId: '', name: '', brand: '', model: '', condition: 'NEW', price: '', currency: 'NGN', stock: '1', sku: '', description: '', warrantyInfo: '', deliveryLocation: '' };
const FITMENT_FIELDS: Record<string, Array<[string, string]>> = {
  AUTOMOTIVE: [['make', 'Vehicle make'], ['model', 'Vehicle model'], ['yearFrom', 'From year'], ['yearTo', 'To year'], ['engineType', 'Engine type'], ['trim', 'Trim level'], ['oemNumber', 'OEM part number'], ['partNumber', 'Manufacturer part number']],
  MOTORCYCLE: [['make', 'Motorcycle brand'], ['model', 'Model'], ['yearFrom', 'From year'], ['yearTo', 'To year'], ['engineCc', 'Engine capacity (cc)'], ['partNumber', 'Part number']],
  BICYCLE: [['bicycleType', 'Bicycle type'], ['make', 'Brand'], ['model', 'Model'], ['frameSize', 'Frame size'], ['wheelSize', 'Wheel size'], ['specs', 'Compatibility specifications']],
};
const NUMBERS = new Set(['yearFrom', 'yearTo', 'engineCc']);
const imageList = (images: unknown): string[] => (Array.isArray(images) ? images : (images as { images?: string[] } | null)?.images ?? []) as string[];

export default function SellPartsPage() {
  const [items, setItems] = useState<Listing[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [catalog, setCatalog] = useState<CatalogRow[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<number | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, string>>>([{}]);
  const [ships, setShips] = useState(true);
  const [universal, setUniversal] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const load = useCallback(async () => {
    const [mine, cats, ref] = await Promise.all([api.get('/mobility/listings'), api.get('/mobility/categories'), api.get('/mobility/catalog')]);
    setItems(mine.data.data); setDepartments(cats.data.data); setCatalog(ref.data.data);
  }, []);
  const { error, notice, busy, act } = useAction(load);
  const kind = kindOfType(form.listingType!);
  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const reset = () => { setForm(EMPTY); setEditing(null); setImages([]); setRows([{}]); setShips(true); setUniversal(false); };
  const edit = (p: Listing) => {
    setEditing(p.id); setImages(imageList(p.images)); setShips(p.listing.shipping_available); setUniversal(p.listing.universal_fit);
    setForm({ listingType: p.listing.listing_type, categoryId: String(p.category_id), name: p.name, brand: p.brand?.name ?? '', model: p.model_number ?? '', condition: p.condition, price: String(p.price), currency: p.currency, stock: String(p.stock), sku: p.sku ?? '', description: p.description ?? '', warrantyInfo: p.warranty_info ?? '', deliveryLocation: p.listing.delivery_location });
    const camel: Record<string, string> = { year_from: 'yearFrom', year_to: 'yearTo', engine_type: 'engineType', engine_cc: 'engineCc', oem_number: 'oemNumber', part_number: 'partNumber', bicycle_type: 'bicycleType', frame_size: 'frameSize', wheel_size: 'wheelSize' };
    const allowed = new Set((FITMENT_FIELDS[kindOfType(p.listing.listing_type)] ?? []).map(([k]) => k));
    setRows(p.fitments.length ? p.fitments.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [camel[k] ?? k, v == null ? '' : String(v)]).filter(([k]) => allowed.has(k!)))) : [{}]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploadError('');
    try {
      for (const file of Array.from(files).slice(0, 8 - images.length)) {
        const data = new FormData();
        data.append('file', file);
        const res = await api.post('/vendor-products/media/upload-image', data, { headers: { 'Content-Type': 'multipart/form-data' } });
        setImages((current) => [...current, res.data.data.url]);
      }
    } catch (e) { setUploadError(errorText(e)); }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const fitments = rows
      .map((row) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== '').map(([k, v]) => [k, NUMBERS.has(k) ? Number(v) : v])))
      .filter((row) => Object.keys(row).length > 0);
    const ok = await act(() => api.post('/mobility/listings', {
      ...(editing ? { productId: editing } : {}), ...form, categoryId: Number(form.categoryId), price: Number(form.price), stock: Number(form.stock),
      images, shippingAvailable: ships, universalFit: universal, fitments,
    }), 'Submitted for review. It goes live once the marketplace approves it.');
    if (ok) reset();
  };
  const field = (key: string, title: string, extra: Record<string, unknown> = {}) => (
    <label className="block text-xs font-semibold text-slate-700">{title}
      <input className={input} value={form[key] ?? ''} onChange={(e) => set(key, e.target.value)} {...extra} />
    </label>
  );
  const makes = [...new Set(catalog.filter((c) => c.kind === kind).map((c) => c.make))];

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-2xl font-bold">Sell parts, accessories and bicycles</h1>
      <p className="text-sm text-slate-600">For a complete car or motorcycle, use <Link className="underline" href="/cars/sell">Sell a vehicle</Link>. Sales go through your normal WMPC orders and payouts.</p>
      <Feedback error={error || uploadError} notice={notice} />
      <form onSubmit={submit} className={`${panel} mt-4`}>
        <h2 className="text-lg font-bold">{editing ? 'Edit listing' : 'New listing'}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-xs font-semibold">Listing type
            <select className={input} value={form.listingType} onChange={(e) => { set('listingType', e.target.value); setRows([{}]); }}>
              {LISTING_TYPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold">Category and subcategory *
            <select className={input} required value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
              <option value="">Choose…</option>
              {departments.map((d) => <optgroup key={d.id} label={d.name}>{d.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
            </select>
          </label>
          {field('name', 'Product name *', { required: true, minLength: 2 })}
          {field('brand', 'Brand *', { required: true })}
          {field('model', 'Model')}
          <label className="block text-xs font-semibold">Condition
            <select className={input} value={form.condition} onChange={(e) => set('condition', e.target.value)}>{PART_CONDITIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          </label>
          {field('price', 'Price *', { required: true, type: 'number', min: 1, step: '0.01' })}
          <label className="block text-xs font-semibold">Currency
            <select className={input} value={form.currency} onChange={(e) => set('currency', e.target.value)}>{['NGN', 'USD', 'GBP', 'EUR'].map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          {field('stock', 'Quantity available *', { required: true, type: 'number', min: 0 })}
          {field('sku', 'SKU *', { required: true })}
          {field('warrantyInfo', 'Warranty')}
          {field('deliveryLocation', 'Delivery location *', { required: true, minLength: 2 })}
          <label className="block text-xs font-semibold sm:col-span-2 lg:col-span-3">Description (at least 10 characters) *
            <textarea className={input} rows={3} required minLength={10} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={ships} onChange={(e) => setShips(e.target.checked)} /> Shipping available</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={universal} onChange={(e) => setUniversal(e.target.checked)} /> Universal fit</label>

        <fieldset className="mt-4">
          <legend className="text-sm font-bold">Compatibility</legend>
          {rows.map((row, i) => (
            <div key={i} className="mt-2 grid gap-2 rounded-md border border-silver-300 p-2 sm:grid-cols-4">
              {FITMENT_FIELDS[kind]!.map(([key, title]) => (
                <label key={key} className="block text-xs">{title}
                  <input className={input} type={NUMBERS.has(key) ? 'number' : 'text'} list={key === 'make' ? 'sell-makes' : undefined} value={row[key] ?? ''}
                    onChange={(e) => setRows(rows.map((r, j) => (j === i ? { ...r, [key]: e.target.value } : r)))} />
                </label>
              ))}
              {rows.length > 1 && <button type="button" className={`${silver} self-end`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>}
            </div>
          ))}
          <button type="button" className={`${silver} mt-2`} onClick={() => setRows([...rows, {}])}>Add compatibility row</button>
          <datalist id="sell-makes">{makes.map((m) => <option key={m} value={m} />)}</datalist>
        </fieldset>

        <label className="mt-4 block text-xs font-semibold">Product images * (up to 8)
          <input className="mt-1 block text-sm" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => void upload(e.target.files)} />
        </label>
        <div className="mt-2 flex flex-wrap gap-2">
          {images.map((url) => (
            <button type="button" key={url} aria-label="Remove image" onClick={() => setImages(images.filter((u) => u !== url))}>
              <img src={url} alt="" className="h-20 w-24 rounded object-cover" />
            </button>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button className={gold} disabled={busy || images.length === 0}>Submit for review</button>
          {editing && <button type="button" className={silver} onClick={reset}>Cancel edit</button>}
        </div>
      </form>

      <h2 className="mt-8 text-lg font-bold">Your listings</h2>
      {items.length === 0 && <p className="mt-2 text-sm text-slate-600">Nothing listed yet.</p>}
      {items.map((p) => (
        <div key={p.id} className={`${panel} mt-2 flex flex-wrap items-center gap-3 text-sm`}>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{p.name}</p>
            <p className="text-xs text-slate-600">{p.status.replace(/_/g, ' ')} · {p.stock} in stock · {exact(p.price, p.currency)} · SKU {p.sku}</p>
            {p.fitments[0] && <p className="text-xs text-slate-500">{describeFitment(p.fitments[0])}</p>}
            {p.status === 'REJECTED' && <p className="text-xs text-red-700">{p.status_history[0]?.note}</p>}
          </div>
          <button className={silver} onClick={() => edit(p)}>Edit</button>
          {p.status === 'ACTIVE' && <Link className={silver} href={`/products/${p.id}`}>View</Link>}
        </div>
      ))}
    </main>
  );
}
