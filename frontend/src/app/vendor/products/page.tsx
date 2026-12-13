'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { vendorProductsApi, STATUS_LABELS, type VendorProductRow, type VendorStats } from '@/lib/vendorProducts';
import { formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

const TABS: Array<{ key: string; label: string; stat?: keyof VendorStats }> = [
  { key: 'ALL', label: 'All Products', stat: 'total' },
  { key: 'PUBLISHED', label: 'Published', stat: 'published' },
  { key: 'DRAFT', label: 'Drafts', stat: 'drafts' },
  { key: 'PENDING_REVIEW', label: 'Pending Approval', stat: 'pendingApproval' },
  { key: 'REJECTED', label: 'Rejected', stat: 'rejected' },
  { key: 'SCHEDULED', label: 'Scheduled', stat: 'scheduled' },
  { key: 'OUT_OF_STOCK', label: 'Out of Stock', stat: 'outOfStock' },
  { key: 'LOW_STOCK', label: 'Low Stock', stat: 'lowStock' },
  { key: 'ARCHIVED', label: 'Archived', stat: 'archived' },
];

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-800', PUBLISHED: 'bg-emerald-50 text-emerald-800', FEATURED: 'bg-violet-50 text-violet-800',
  APPROVED: 'bg-sky-50 text-sky-800', DRAFT: 'bg-slate-100 text-slate-700', PENDING_REVIEW: 'bg-amber-50 text-amber-800',
  REJECTED: 'bg-red-50 text-red-800', SUSPENDED: 'bg-red-50 text-red-800', SCHEDULED: 'bg-indigo-50 text-indigo-800',
  OUT_OF_STOCK: 'bg-orange-50 text-orange-800', ARCHIVED: 'bg-slate-100 text-slate-500', INACTIVE: 'bg-slate-100 text-slate-500',
};

export default function VendorProductsDashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<VendorStats | null>(null);
  const [items, setItems] = useState<VendorProductRow[]>([]);
  const [tab, setTab] = useState('ALL');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('updated');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [drafts, setDrafts] = useState<Array<{ id: number; title: string; updated_at: string }>>([]);
  const [bulkKind, setBulkKind] = useState('archive');
  const [bulkBusy, setBulkBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [s, list, d] = await Promise.all([
        vendorProductsApi.stats(),
        vendorProductsApi.list({ status: tab, search: search || undefined, productType: type || undefined, sort, page, limit: 20 }),
        vendorProductsApi.drafts().catch(() => []),
      ]);
      setStats(s); setItems(list.items); setPagination(list.pagination); setDrafts(d.slice(0, 5));
    } catch {
      setError('Your product catalogue could not be loaded. Please retry.');
    } finally { setLoading(false); }
  }, [tab, search, type, sort, page]);

  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  async function rowAction(row: VendorProductRow, action: 'duplicate' | 'archive' | 'publish_now' | 'submit_review' | 'unpublish') {
    try {
      if (action === 'duplicate') {
        const out = await vendorProductsApi.duplicate(row.id);
        toast.success('Product duplicated as a draft');
        router.push(`/vendor/products/${out.product.id}/edit`);
        return;
      }
      if (action === 'archive' && !window.confirm(`Archive "${row.name}"? It will disappear from the storefront but can be restored.`)) return;
      const out = await vendorProductsApi.publish(row.id, action);
      toast.success(action === 'publish_now' && out.routedToReview ? 'Submitted for approval' : `Now ${STATUS_LABELS[out.product.status] ?? out.product.status}`);
      void load();
    } catch (e) {
      toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Action failed');
    }
  }

  async function runBulk() {
    if (!selected.size) return;
    let action: Record<string, unknown> = { kind: bulkKind };
    if (bulkKind === 'price_percent') {
      const pct = Number(window.prompt('Adjust prices by percent (e.g. 10 for +10%, -5 for −5%):'));
      if (!Number.isFinite(pct)) return;
      action = { kind: 'price_percent', percent: pct };
    }
    if (bulkKind === 'stock_set') {
      const qty = Number(window.prompt('Set stock quantity for all selected products:'));
      if (!Number.isInteger(qty) || qty < 0) return;
      action = { kind: 'stock_set', quantity: qty };
    }
    if ((bulkKind === 'archive' || bulkKind === 'delete') && !window.confirm(`Apply "${bulkKind}" to ${selected.size} product(s)?`)) return;
    setBulkBusy(true);
    try {
      const out = await vendorProductsApi.bulk([...selected], action);
      toast.success(`${out.affected} of ${out.requested} product(s) updated`);
      setSelected(new Set()); void load();
    } catch { toast.error('Bulk action failed'); }
    setBulkBusy(false);
  }

  const btn = 'inline-flex min-h-9 items-center justify-center rounded-md px-3 py-1.5 text-xs font-bold transition disabled:opacity-50';
  const primary = `${btn} bg-[#c54300] text-white hover:bg-[#a53600]`;
  const secondary = `${btn} border border-slate-300 bg-white text-slate-800 hover:border-[#c54300] hover:text-[#c54300]`;
  const mini = 'rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#c54300] hover:text-[#c54300]';

  const statCards: Array<[string, number | string, string]> = stats ? [
    ['Total Products', stats.total, '📦'], ['Published', stats.published, '🟢'], ['Pending Approval', stats.pendingApproval, '⏳'],
    ['Drafts', stats.drafts, '📝'], ['Rejected', stats.rejected, '⛔'], ['Out of Stock', stats.outOfStock, '🚫'],
    ['Low Stock', stats.lowStock, '⚠️'], ['Total Views', stats.totalViews.toLocaleString(), '👁️'], ['Units Sold', stats.totalUnitsSold.toLocaleString(), '🛒'],
  ] : [];

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-4 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#c54300]">WMPC · Product Management</p>
          <h1 className="text-2xl font-black text-slate-900">Products Overview</h1>
          <p className="mt-1 text-xs text-slate-500">Create, publish, promote and monitor every listing — one product record powers the whole marketplace.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/vendor/products/bulk" className={secondary}>📥 Bulk import/export</Link>
          <Link href="/vendor/products/new" className={primary}>+ Add New Product</Link>
        </div>
      </header>

      <ProductManagerNav />

      {stats && (
        <section aria-label="Product statistics" className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
          {statCards.map(([label, value, icon]) => (
            <div key={label} className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
              <p className="text-lg" aria-hidden>{icon}</p>
              <p className="truncate text-xl font-black text-slate-900">{value}</p>
              <p className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
            </div>
          ))}
        </section>
      )}

      {drafts.length > 0 && (
        <section aria-label="Unfinished drafts" className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
          <p className="text-xs font-black text-amber-900">✍️ Continue an unfinished listing</p>
          <ul className="mt-1 flex flex-wrap gap-2">
            {drafts.map((d) => (
              <li key={d.id}>
                <Link href={`/vendor/products/new?draft=${d.id}`} className="inline-flex rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:border-[#c54300]">
                  {d.title} · {new Date(d.updated_at).toLocaleDateString()}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Product status filter">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setPage(1); setSelected(new Set()); }}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${tab === t.key ? 'bg-[#c54300] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
            {t.label}{stats && t.stat ? ` (${stats[t.stat]})` : ''}
          </button>
        ))}
      </div>

      <div className="flex min-w-0 flex-wrap gap-2">
        <input className="min-w-40 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Search name, SKU or tag…"
          value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search products" />
        <select className="rounded-md border border-slate-300 px-2 py-2 text-sm" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Product type">
          <option value="">All types</option>
          {['PHYSICAL', 'DIGITAL', 'SERVICE', 'SUBSCRIPTION', 'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'EVENT_TICKET', 'STREAM', 'ANIMAL'].map((t) => <option key={t}>{t}</option>)}
        </select>
        <select className="rounded-md border border-slate-300 px-2 py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
          <option value="updated">Recently updated</option><option value="name">Name A–Z</option>
          <option value="price_asc">Price: low → high</option><option value="price_desc">Price: high → low</option><option value="sales">Best selling</option>
        </select>
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#c54300]/30 bg-orange-50 px-3 py-2" role="region" aria-label="Bulk actions">
          <strong className="text-xs">{selected.size} selected</strong>
          <select className="rounded-md border border-slate-300 px-2 py-1.5 text-xs" value={bulkKind} onChange={(e) => setBulkKind(e.target.value)} aria-label="Bulk action">
            <option value="activate">Publish</option><option value="draft">Move to draft</option>
            <option value="archive">Archive</option><option value="delete">Deactivate (soft delete)</option>
            <option value="price_percent">Adjust prices %</option><option value="stock_set">Set stock</option>
          </select>
          <button className={primary} disabled={bulkBusy} onClick={runBulk}>{bulkBusy ? 'Applying…' : 'Apply'}</button>
          <button className={secondary} onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error} <button className="font-bold underline" onClick={load}>Retry</button></p>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5"><input type="checkbox" aria-label="Select all on this page"
                checked={items.length > 0 && items.every((i) => selected.has(i.id))}
                onChange={(e) => setSelected(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())} /></th>
              {['Product', 'SKU', 'Category', 'Type', 'Price', 'Sale', 'Stock', 'Status', 'Quality', 'Views', 'Sales', 'Updated', 'Actions'].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={14} className="px-3 py-8 text-center text-slate-500">Loading products…</td></tr>}
            {!loading && !items.length && (
              <tr><td colSpan={14} className="px-3 py-8 text-center text-slate-500">
                No products here yet. <Link href="/vendor/products/new" className="font-bold text-[#c54300] underline">Add your first product →</Link>
              </td></tr>
            )}
            {items.map((row) => (
              <tr key={row.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                <td className="px-3 py-2"><input type="checkbox" aria-label={`Select ${row.name}`} checked={selected.has(row.id)}
                  onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(row.id); else n.delete(row.id); return n; })} /></td>
                <td className="px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {row.image ? <img src={row.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100" aria-hidden>📦</span>}
                    <span className="min-w-0">
                      <Link href={`/vendor/products/${row.id}/edit`} className="block max-w-56 truncate font-bold text-slate-900 hover:text-[#c54300]">{row.name}</Link>
                      {row.isFeatured && <span className="text-[10px] font-black text-violet-700">⭐ FEATURED</span>}
                      {row.scheduledAt && row.status === 'SCHEDULED' && <span className="block text-[10px] text-indigo-700">Publishes {new Date(row.scheduledAt).toLocaleString()}</span>}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2">{row.sku ?? '—'}</td>
                <td className="px-3 py-2">{row.category?.name ?? '—'}</td>
                <td className="px-3 py-2">{row.productType}{row.saleMode === 'AUCTION' ? ' 🔨' : ''}</td>
                <td className="px-3 py-2 font-semibold">{formatMoneyDisplay(row.price, row.currency)}</td>
                <td className="px-3 py-2">{row.salePrice ? formatMoneyDisplay(row.salePrice, row.currency) : '—'}</td>
                <td className="px-3 py-2">
                  <span className={row.stock <= 0 ? 'font-black text-red-700' : row.lowStock ? 'font-black text-amber-700' : ''}>{row.stock}</span>
                  {row.reserved > 0 && <span className="block text-[10px] text-slate-400">{row.reserved} reserved</span>}
                </td>
                <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${STATUS_STYLES[row.status] ?? 'bg-slate-100'}`}>{STATUS_LABELS[row.status] ?? row.status}</span></td>
                <td className="px-3 py-2"><span className={row.qualityScore >= 80 ? 'font-black text-emerald-700' : row.qualityScore >= 50 ? 'font-black text-amber-700' : 'font-black text-red-700'}>{row.qualityScore}</span>/100</td>
                <td className="px-3 py-2">{row.views.toLocaleString()}</td>
                <td className="px-3 py-2">{row.sales.toLocaleString()}</td>
                <td className="px-3 py-2 whitespace-nowrap">{new Date(row.updatedAt).toLocaleDateString()}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    <Link href={`/products/${row.id}`} className={mini}>View</Link>
                    <Link href={`/vendor/products/${row.id}/edit`} className={mini}>Edit</Link>
                    {row.productType === "DIGITAL" && <Link href={`/vendor/products/licensing?productId=${row.id}`} className={mini}>Licensing</Link>}
                    <button className={mini} onClick={() => rowAction(row, 'duplicate')}>Duplicate</button>
                    {['DRAFT', 'APPROVED', 'INACTIVE', 'REJECTED'].includes(row.status) && <button className={mini} onClick={() => rowAction(row, 'publish_now')}>Publish</button>}
                    {row.status === 'DRAFT' && <button className={mini} onClick={() => rowAction(row, 'submit_review')}>Submit</button>}
                    {['ACTIVE', 'PUBLISHED', 'FEATURED'].includes(row.status) && <button className={mini} onClick={() => rowAction(row, 'unpublish')}>Unpublish</button>}
                    {row.status !== 'ARCHIVED' && <button className={`${mini} !text-red-700`} onClick={() => rowAction(row, 'archive')}>Archive</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>{pagination.total} product(s) · page {page} of {pagination.totalPages}</span>
        <span className="flex gap-2">
          <button className={secondary} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <button className={secondary} disabled={page >= pagination.totalPages} onClick={() => setPage(page + 1)}>Next →</button>
        </span>
      </div>
    </div>
  );
}
