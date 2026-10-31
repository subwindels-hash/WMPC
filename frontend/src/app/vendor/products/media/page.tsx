'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { vendorProductsApi } from '@/lib/vendorProducts';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

type MediaRow = { id: number; url: string; type: string; alt: string | null; is_primary: boolean; product_id: number; productName: string | null; variants?: { medium?: string } | null; created_at: string };

export default function MediaLibraryPage() {
  const [items, setItems] = useState<MediaRow[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [alts, setAlts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const out = await vendorProductsApi.mediaLibrary({ page, limit: 24, search: search || undefined, type: type || undefined });
      setItems(out.items as MediaRow[]); setTotalPages(out.pagination.totalPages);
    } catch { setError('Media library could not be loaded.'); } finally { setLoading(false); }
  }, [page, search, type]);
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  async function saveAlt(row: MediaRow) {
    try { await vendorProductsApi.updateMedia(row.id, { alt: alts[row.id] ?? row.alt ?? '' }); toast.success('Alt text saved'); }
    catch { toast.error('Could not save alt text'); }
  }
  async function makePrimary(row: MediaRow) {
    try { await vendorProductsApi.updateMedia(row.id, { isPrimary: true }); toast.success('Cover image updated'); load(); }
    catch { toast.error('Could not set cover'); }
  }
  async function remove(row: MediaRow) {
    if (!window.confirm('Delete this media from the product?')) return;
    try { await vendorProductsApi.deleteMedia(row.id); toast.success('Media deleted'); load(); }
    catch { toast.error('Delete failed'); }
  }

  const mini = 'rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#c54300] hover:text-[#c54300]';
  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900">Product Media Library</h1>
        <p className="mt-1 text-xs text-slate-500">Every image and video across your catalogue. Update alt text for SEO/accessibility, set covers, or remove media. Reordering lives in each product&apos;s editor.</p>
      </header>
      <ProductManagerNav />
      <div className="flex flex-wrap gap-2">
        <input className="min-w-40 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Search alt text or URL…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search media" />
        <select className="rounded-md border border-slate-300 px-2 py-2 text-sm" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Media type">
          <option value="">All media</option><option value="image">Images</option><option value="video">Videos</option>
        </select>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {loading ? <p className="text-sm text-slate-500">Loading media…</p> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {items.map((row) => (
            <figure key={row.id} className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {row.type === 'video'
                ? <video src={row.url} className="aspect-square w-full object-cover" muted preload="metadata" />
                : <img src={row.variants?.medium || row.url} alt={row.alt || ''} loading="lazy" className="aspect-square w-full object-cover" />}
              <figcaption className="space-y-1.5 p-2">
                <Link href={`/vendor/products/${row.product_id}/edit`} className="block truncate text-[11px] font-bold text-slate-800 hover:text-[#c54300]">{row.productName ?? `Product ${row.product_id}`}</Link>
                {row.type === 'image' && (
                  <span className="flex gap-1">
                    <input className="min-w-0 flex-1 rounded border border-slate-200 px-1.5 py-1 text-[11px]" placeholder="Alt text"
                      value={alts[row.id] ?? row.alt ?? ''} onChange={(e) => setAlts((a) => ({ ...a, [row.id]: e.target.value }))} />
                    <button className={mini} onClick={() => saveAlt(row)}>Save</button>
                  </span>
                )}
                <span className="flex flex-wrap gap-1">
                  {row.type === 'image' && !row.is_primary && <button className={mini} onClick={() => makePrimary(row)}>★ Cover</button>}
                  {row.is_primary && <span className="text-[10px] font-black text-[#c54300]">★ COVER</span>}
                  <button className={`${mini} !text-red-700`} onClick={() => remove(row)}>Delete</button>
                </span>
              </figcaption>
            </figure>
          ))}
          {!items.length && <p className="col-span-full rounded-lg border border-dashed border-slate-300 px-3 py-8 text-center text-xs text-slate-500">No media yet — add photos from any product editor.</p>}
        </div>
      )}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>Page {page} of {totalPages}</span>
        <span className="flex gap-2">
          <button className={mini} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <button className={mini} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next →</button>
        </span>
      </div>
    </div>
  );
}
