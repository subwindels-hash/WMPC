'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ProductWizard from '@/components/products/manager/ProductWizard';
import { adminProductsApi, vendorProductsApi, STATUS_LABELS, type CategoryNode, type CategoryAttributeDef, type PostingLimits } from '@/lib/vendorProducts';
import { formatMoneyDisplay } from '@/components/marketplace/formatMoney';

type Row = {
  id: number; name: string; sku: string | null; image: string | null; price: string | number; currency: string;
  stock: number; status: string; productType: string; isFeatured: boolean; qualityScore: number; sales: number;
  category: { name: string } | null; vendor: { id: number; name: string; email: string }; updatedAt: string;
};
type Promo = { id: number; kind: string; status: string; note: string | null; product?: { name: string; status: string }; vendor_id: number; created_at: string };

function ModerationInner() {
  const [stats, setStats] = useState<{ pendingApproval: number; pendingPromotions: number; total: number; byStatus: Record<string, number> } | null>(null);
  const [items, setItems] = useState<Row[]>([]);
  const [status, setStatus] = useState('PENDING_REVIEW');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState<{ product: Record<string, any>; quality: { score: number } } | null>(null);
  const [note, setNote] = useState('');
  const [replacementVendor, setReplacementVendor] = useState('');
  const [promos, setPromos] = useState<Promo[]>([]);
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [attrCategory, setAttrCategory] = useState('');
  const [attrs, setAttrs] = useState<CategoryAttributeDef[]>([]);
  const [attrForm, setAttrForm] = useState({ name: '', fieldType: 'text', unit: '', options: '', isRequired: false, helpText: '' });
  const [limits, setLimits] = useState<PostingLimits | null>(null);
  const [limitForm, setLimitForm] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError('');
    try {
      const [s, list, pr, lim, cats] = await Promise.all([
        adminProductsApi.stats(),
        adminProductsApi.list({ status, search: search || undefined, page, limit: 20 }),
        adminProductsApi.promotions('PENDING').catch(() => []),
        adminProductsApi.limits().catch(() => null),
        vendorProductsApi.categories().catch(() => []),
      ]);
      setStats(s); setItems(list.items as Row[]); setTotalPages(list.pagination.totalPages);
      setPromos(pr as Promo[]); setCategories(cats);
      if (lim) { setLimits(lim); setLimitForm({ maxImages: String(lim.maxImages), maxImageMb: String(lim.maxImageMb), maxProductsPerVendor: lim.maxProductsPerVendor ? String(lim.maxProductsPerVendor) : '' }); }
    } catch { setError('Moderation queue could not be loaded.'); }
  }, [status, search, page]);
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  useEffect(() => {
    if (!attrCategory) { setAttrs([]); return; }
    vendorProductsApi.categoryAttributes(Number(attrCategory)).then(setAttrs).catch(() => undefined);
  }, [attrCategory]);

  async function moderate(row: Row, action: string) {
    if (['reject', 'request_corrections', 'suspend', 'remove'].includes(action) && !note.trim()) {
      toast.error('Write a reason first — the vendor sees it.');
      return;
    }
    try {
      await adminProductsApi.moderate(row.id, action, note || undefined);
      toast.success(`${row.name}: ${action.replace('_', ' ')} done`);
      setNote(''); setDetail(null); load();
    } catch (e) { toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Action failed'); }
  }
  async function openDetail(row: Row) {
    try { setDetail(await adminProductsApi.detail(row.id) as { product: Record<string, any>; quality: { score: number } }); }
    catch { toast.error('Product detail unavailable'); }
  }
  async function decidePromo(p: Promo, approve: boolean) {
    try { await adminProductsApi.decidePromotion(p.id, approve, note || undefined); toast.success(approve ? 'Approved' : 'Declined'); load(); }
    catch { toast.error('Decision failed'); }
  }
  async function saveAttr() {
    try {
      await adminProductsApi.upsertAttribute({
        categoryId: Number(attrCategory), name: attrForm.name, fieldType: attrForm.fieldType,
        unit: attrForm.unit || undefined,
        options: attrForm.options ? attrForm.options.split(',').map((o) => o.trim()).filter(Boolean) : undefined,
        isRequired: attrForm.isRequired, helpText: attrForm.helpText || undefined,
      });
      toast.success('Attribute saved');
      setAttrForm({ name: '', fieldType: 'text', unit: '', options: '', isRequired: false, helpText: '' });
      setAttrs(await vendorProductsApi.categoryAttributes(Number(attrCategory)));
    } catch { toast.error('Could not save (Super Admin only)'); }
  }
  async function saveLimits() {
    try {
      await adminProductsApi.updateLimits({
        maxImages: Number(limitForm.maxImages) || undefined,
        maxImageMb: Number(limitForm.maxImageMb) || undefined,
        maxProductsPerVendor: limitForm.maxProductsPerVendor ? Number(limitForm.maxProductsPerVendor) : null,
        requireApproval: limitForm.requireApproval === 'yes',
      });
      toast.success('Posting limits updated'); load();
    } catch { toast.error('Could not update limits (Super Admin only)'); }
  }

  const flatCats: Array<{ id: number; label: string }> = [];
  const walk = (nodes: CategoryNode[], prefix = '') => nodes.forEach((n) => { flatCats.push({ id: n.id, label: prefix + n.name }); walk(n.children, `${prefix}${n.name} › `); });
  walk(categories);

  const field = 'mt-1 block w-full min-w-0 rounded-md border border-slate-300 px-2 py-2 text-sm';
  const btn = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';
  const good = 'rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700';
  const bad = 'rounded-md bg-red-600 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-red-700';
  const mini = 'rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-bold hover:border-[#c54300] hover:text-[#c54300]';

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 p-4 sm:p-6">
      <header>
        <p className="text-[10px] font-black uppercase tracking-widest text-[#c54300]">Super Admin · Marketplace Governance</p>
        <h1 className="text-2xl font-black text-slate-900">Product Moderation</h1>
        <p className="mt-1 text-xs text-slate-500">
          {stats ? `${stats.total} products · ${stats.pendingApproval} awaiting approval · ${stats.pendingPromotions} promotion request(s). ` : ''}
          Every decision is audit-logged and the vendor is notified.
        </p>
      </header>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <select className="rounded-md border border-slate-300 px-2 py-2 text-sm" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status filter">
          {['ALL', 'PENDING_REVIEW', 'ACTIVE', 'PUBLISHED', 'FEATURED', 'APPROVED', 'DRAFT', 'REJECTED', 'SUSPENDED', 'SCHEDULED', 'ARCHIVED', 'OUT_OF_STOCK'].map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s] ?? s}{stats?.byStatus?.[s] ? ` (${stats.byStatus[s]})` : ''}</option>
          ))}
        </select>
        <input className="min-w-40 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Search product name or SKU…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search" />
        <input className="min-w-56 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm" placeholder="Reason / note sent to the vendor (required for reject, corrections, suspend, remove)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Decision note" />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wide text-slate-500">
            <tr>{['Product', 'Vendor', 'Category', 'Price', 'Stock', 'Quality', 'Status', 'Actions'].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody>
            {items.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <span className="flex items-center gap-2">
                    {row.image ? <img src={row.image} alt="" className="h-10 w-10 rounded-lg object-cover" loading="lazy" /> : <span aria-hidden>📦</span>}
                    <span><strong className="block max-w-52 truncate">{row.name}</strong><span className="text-slate-400">{row.sku ?? `ID ${row.id}`}</span></span>
                  </span>
                </td>
                <td className="px-3 py-2">{row.vendor.name}<span className="block text-slate-400">{row.vendor.email}</span></td>
                <td className="px-3 py-2">{row.category?.name ?? '—'}</td>
                <td className="px-3 py-2 font-semibold">{formatMoneyDisplay(row.price, row.currency)}</td>
                <td className="px-3 py-2">{row.stock}</td>
                <td className="px-3 py-2">{row.qualityScore}/100</td>
                <td className="px-3 py-2"><strong>{STATUS_LABELS[row.status] ?? row.status}</strong>{row.isFeatured && <span className="block text-violet-700">⭐ Featured</span>}</td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-1">
                    <button className={mini} onClick={() => openDetail(row)}>Review</button>
                    <button className={good} onClick={() => moderate(row, 'approve')}>Approve</button>
                    <button className={good} onClick={() => moderate(row, 'publish')}>Publish</button>
                    <button className={mini} onClick={() => moderate(row, 'request_corrections')}>Request fixes</button>
                    <button className={bad} onClick={() => moderate(row, 'reject')}>Reject</button>
                    <button className={mini} onClick={() => moderate(row, row.isFeatured ? 'unfeature' : 'feature')}>{row.isFeatured ? 'Unfeature' : '⭐ Feature'}</button>
                    <button className={mini} onClick={() => moderate(row, 'suspend')}>Suspend</button>
                    <button className={mini} onClick={() => moderate(row, 'restore')}>Restore</button>
                    <button className={`${mini} !text-red-700`} onClick={() => moderate(row, 'remove')}>Remove</button>
                  </span>
                </td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">Nothing in this queue. 🎉</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>Page {page} of {totalPages}</span>
        <span className="flex gap-2">
          <button className={btn} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Prev</button>
          <button className={btn} disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next →</button>
        </span>
      </div>

      {detail && (
        <section aria-label="Product review detail" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-sm font-black">Review: {detail.product.name}</h2>
            <button className={btn} onClick={() => setDetail(null)}>Close</button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Quality score {detail.quality.score}/100 · Status {detail.product.status} · {detail.product.category?.name ?? 'No category'}</p>
          {Boolean(detail.product.is_demo) && <form className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3" onSubmit={async e => { e.preventDefault(); try { await adminProductsApi.replaceDemoVendor(Number(detail.product.id), Number(replacementVendor), note); toast.success('Vendor replaced; product ID preserved and listing sent for review'); setDetail(null); setReplacementVendor(''); load(); } catch { toast.error('Use an active, verified non-demo vendor ID and a verification note'); } }}><h3 className="text-sm font-bold">Replace demo vendor</h3><p className="my-1 text-xs">The product, media, variations and source history keep their IDs. Enter the verified vendor’s user ID and verification note.</p><label className="text-xs">Verified vendor user ID <input required type="number" min="1" value={replacementVendor} onChange={e => setReplacementVendor(e.target.value)} className="ml-2 rounded border px-2 py-1" /></label><textarea required aria-label="Vendor replacement verification note" value={note} onChange={e => setNote(e.target.value)} placeholder="Verification evidence and replacement reason" className="mt-2 block w-full rounded border p-2 text-xs" /><button className={`${good} mt-2`} type="submit">Replace vendor & request review</button></form>}
          <details className="mt-3 rounded-lg border p-3"><summary className="cursor-pointer text-sm font-bold">Edit product (Super Admin)</summary><ProductWizard productId={Number(detail.product.id)} kind={detail.product.product_type === 'DIGITAL' ? 'digital' : 'simple'} adminMode /></details>
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {(detail.product.media ?? []).filter((m: any) => m.type === 'image').map((m: any) => (
              <img key={m.id} src={m.variants?.medium || m.url} alt={m.alt || ''} className="h-24 w-24 shrink-0 rounded-lg object-cover" loading="lazy" />
            ))}
          </div>
          <div className="prose prose-sm mt-2 max-w-none rounded-lg bg-slate-50 p-3 text-xs" dangerouslySetInnerHTML={{ __html: detail.product.description || '<p>No description.</p>' }} />
          {!!detail.product.status_history?.length && (
            <ul className="mt-2 space-y-1 text-[11px] text-slate-500">
              {detail.product.status_history.slice(0, 8).map((h: any) => (
                <li key={h.id}>{new Date(h.created_at).toLocaleString()} — {h.from_status ?? '·'} → {h.to_status}{h.note ? `: ${h.note}` : ''}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <section aria-label="Promotion requests" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Promotion requests ({promos.length} pending)</h2>
          <ul className="mt-2 space-y-2 text-xs">
            {promos.map((p) => (
              <li key={p.id} className="rounded-lg bg-slate-50 px-3 py-2">
                <strong>{p.kind}</strong> — {p.product?.name} ({p.product?.status})
                {p.note && <p className="text-slate-500">{p.note}</p>}
                <span className="mt-1 flex gap-1">
                  <button className={good} onClick={() => decidePromo(p, true)}>Approve</button>
                  <button className={bad} onClick={() => decidePromo(p, false)}>Decline</button>
                </span>
              </li>
            ))}
            {!promos.length && <li className="text-slate-500">No pending requests.</li>}
          </ul>
        </section>

        <section aria-label="Category attributes" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Category specifications</h2>
          <label className="mt-2 block text-xs font-semibold">Category
            <select className={field} value={attrCategory} onChange={(e) => setAttrCategory(e.target.value)}>
              <option value="">— choose category —</option>
              {flatCats.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
          <ul className="mt-2 space-y-1 text-xs">
            {attrs.map((a) => (
              <li key={a.id} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1.5">
                <span><strong>{a.name}</strong> · {a.field_type}{a.is_required ? ' · required' : ''}{a.is_filterable ? ' · filterable' : ''}</span>
                <button className={`${mini} !text-red-700`} onClick={async () => { await adminProductsApi.deleteAttribute(a.id); setAttrs(await vendorProductsApi.categoryAttributes(Number(attrCategory))); }}>✕</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 grid gap-2">
            <input className={field} placeholder="Attribute name (e.g. RAM)" value={attrForm.name} onChange={(e) => setAttrForm({ ...attrForm, name: e.target.value })} />
            <span className="flex gap-2">
              <select className={field} value={attrForm.fieldType} onChange={(e) => setAttrForm({ ...attrForm, fieldType: e.target.value })} aria-label="Field type">
                {['text', 'number', 'select', 'boolean', 'textarea'].map((t) => <option key={t}>{t}</option>)}
              </select>
              <input className={field} placeholder="Unit (GB)" value={attrForm.unit} onChange={(e) => setAttrForm({ ...attrForm, unit: e.target.value })} />
            </span>
            {attrForm.fieldType === 'select' && <input className={field} placeholder="Options, comma-separated" value={attrForm.options} onChange={(e) => setAttrForm({ ...attrForm, options: e.target.value })} />}
            <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={attrForm.isRequired} onChange={(e) => setAttrForm({ ...attrForm, isRequired: e.target.checked })} /> Required to publish</label>
            <button className={btn} disabled={!attrCategory || !attrForm.name} onClick={saveAttr}>Save attribute</button>
          </div>
        </section>

        <section aria-label="Posting limits" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Product posting limits</h2>
          {limits && (
            <div className="mt-2 grid gap-2">
              <label className="text-xs font-semibold">Max images per product<input type="number" className={field} value={limitForm.maxImages ?? ''} onChange={(e) => setLimitForm({ ...limitForm, maxImages: e.target.value })} /></label>
              <label className="text-xs font-semibold">Max image size (MB)<input type="number" className={field} value={limitForm.maxImageMb ?? ''} onChange={(e) => setLimitForm({ ...limitForm, maxImageMb: e.target.value })} /></label>
              <label className="text-xs font-semibold">Max products per vendor (blank = unlimited)<input type="number" className={field} value={limitForm.maxProductsPerVendor ?? ''} onChange={(e) => setLimitForm({ ...limitForm, maxProductsPerVendor: e.target.value })} /></label>
              <label className="text-xs font-semibold">New listings require approval?
                <select className={field} value={limitForm.requireApproval ?? (limits.requireApproval ? 'yes' : 'no')} onChange={(e) => setLimitForm({ ...limitForm, requireApproval: e.target.value })}>
                  <option value="no">No — vendors can publish directly</option><option value="yes">Yes — route to this queue</option>
                </select>
              </label>
              <p className="text-[11px] text-slate-500">Currently: up to {limits.maxImages} images, {limits.maxVideos} videos, {limits.maxDocuments} documents per product. Allowed product types are governed in Product Type availability.</p>
              <button className={btn} onClick={saveLimits}>Save limits</button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ProductModerationPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <ModerationInner />
    </ProtectedRoute>
  );
}
