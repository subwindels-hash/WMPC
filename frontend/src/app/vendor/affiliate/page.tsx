'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import Link from 'next/link';
import SmartImage from '@/components/ui/SmartImage';

type Product = {
  id: number; name: string; price: string | number; currency: string; status: string; images?: unknown;
  affiliate_enabled: boolean; affiliate_approved: boolean; affiliate_commission_rate: string | number | null;
  affiliate_calculation_method: string | null; affiliate_terms: string | null;
};
type ItemDraft = Product & { commissionRateText: string; selected: boolean };
type Settings = {
  program: { is_active: boolean; commission_rate: string | number; calculation_method: string; description?: string | null } | null;
  products: Product[];
  policy: { minRate: number; maxRate: number; defaultRate: number; methods: string[] };
  totals: Record<string, number>;
};

function VendorAffiliateSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [items, setItems] = useState<ItemDraft[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [defaultRate, setDefaultRate] = useState('5');
  const [method, setMethod] = useState('PERCENTAGE');
  const [description, setDescription] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/affiliate/vendor-settings');
      const data = response.data.data as Settings;
      setSettings(data);
      setEnabled(data.program?.is_active ?? false);
      setDefaultRate(String(data.program?.commission_rate ?? data.policy.defaultRate ?? 5));
      setMethod(data.program?.calculation_method ?? 'PERCENTAGE');
      setDescription(data.program?.description ?? '');
      setItems(data.products.map(product => ({
        ...product, commissionRateText: product.affiliate_commission_rate == null ? '' : String(product.affiliate_commission_rate), selected: false,
      })));
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Unable to load affiliate settings');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => items.filter(item => item.name.toLowerCase().includes(search.toLowerCase())), [items, search]);
  const selectedIds = items.filter(item => item.selected).map(item => item.id);
  const displayImage = (images: unknown) => Array.isArray(images) && typeof images[0] === 'string' ? images[0] : null;
  const money = (value: number, currency = 'NGN') => new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);

  function updateItem(id: number, update: Partial<ItemDraft>) {
    setItems(current => current.map(item => item.id === id ? { ...item, ...update } : item));
  }

  function bulkEnable(value: boolean) {
    if (!selectedIds.length) return;
    setItems(current => current.map(item => item.selected ? { ...item, affiliate_enabled: value } : item));
  }

  async function save() {
    const rate = Number(defaultRate);
    if (!Number.isFinite(rate) || rate < settings!.policy.minRate || rate > settings!.policy.maxRate) {
      toast.error(`Default commission must be between ${settings!.policy.minRate} and ${settings!.policy.maxRate}`);
      return;
    }
    const productPayload = items.map(item => ({
      productId: item.id, enabled: item.affiliate_enabled,
      commissionRate: item.commissionRateText.trim() === '' ? null : Number(item.commissionRateText),
      calculationMethod: item.affiliate_calculation_method || null,
      terms: item.affiliate_terms || null,
    }));
    if (productPayload.some(item => item.commissionRate !== null && (!Number.isFinite(item.commissionRate) || item.commissionRate <= 0 || item.commissionRate > settings!.policy.maxRate))) {
      toast.error('Check product-specific commission rates against platform limits');
      return;
    }
    setSaving(true);
    try {
      await api.put('/affiliate/vendor-settings', { enabled, commissionRate: rate, calculationMethod: method, description, products: productPayload });
      toast.success('Affiliate settings saved');
      await load();
    } catch (error: any) { toast.error(error.response?.data?.error?.message || 'Could not save affiliate settings'); }
    finally { setSaving(false); }
  }

  const stats = settings?.totals ?? {};
  if (loading) return <div className="rounded-xl border bg-white p-8">Loading your affiliate program…</div>;
  if (!settings) return <div className="rounded-xl border bg-white p-8">Affiliate settings are not available.</div>;

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-bold uppercase tracking-widest text-orange-700">Vendor tools</p><h1 className="mt-1 text-3xl font-black text-slate-900">Affiliate program</h1><p className="mt-2 max-w-2xl text-sm text-slate-600">Choose which of your active products affiliates can promote and set transparent commission rules. New products require WMPC approval before appearing in the affiliate marketplace.</p></div>
      <Link className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-slate-50" href="/vendor/products">Manage products</Link>
    </header>

    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[
        ['Affiliate-attributed sales', stats.sales ?? 0], ['Pending commissions', money(stats.pending ?? 0)],
        ['Approved commissions', money(stats.approved ?? 0)], ['Rejected / paid', `${money(stats.rejected ?? 0)} / ${money(stats.paid ?? 0)}`],
      ].map(([label, value]) => <div key={String(label)} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold text-slate-900">{value}</p></div>)}
    </section>

    <section className="rounded-xl border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-lg font-bold">Program rules</h2><p className="mt-1 text-xs text-slate-500">Platform allowed range: {settings.policy.minRate}–{settings.policy.maxRate} · Available methods: {settings.policy.methods.join(', ')}</p></div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="h-4 w-4 accent-orange-600" /> Program enabled</label>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <label className="text-sm font-medium">Default commission<input type="number" min={settings.policy.minRate} max={settings.policy.maxRate} step="0.01" value={defaultRate} onChange={e => setDefaultRate(e.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2" /></label>
        <label className="text-sm font-medium">Calculation method<select value={method} onChange={e => setMethod(e.target.value)} className="mt-1 block w-full rounded-lg border px-3 py-2">{settings.policy.methods.map(m => <option key={m} value={m}>{m === 'FIXED_PER_UNIT' ? 'Fixed amount per unit' : 'Percentage of eligible product sales'}</option>)}</select></label>
        <label className="text-sm font-medium">Affiliate terms<textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={2000} rows={2} className="mt-1 block w-full rounded-lg border px-3 py-2" placeholder="General terms for your affiliate program" /></label>
      </div>
    </section>

    <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div><h2 className="text-lg font-bold">Product participation</h2><p className="text-xs text-slate-500">Rate overrides are optional; leave blank to use your default.</p></div>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products" className="rounded-lg border px-3 py-2 text-sm" />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 px-4 py-3 text-sm">
        <span className="mr-2 text-slate-600">{selectedIds.length} selected</span>
        <button onClick={() => bulkEnable(true)} disabled={!selectedIds.length} className="rounded-md bg-white px-3 py-1.5 font-semibold ring-1 ring-slate-200 disabled:opacity-40">Enable selected</button>
        <button onClick={() => bulkEnable(false)} disabled={!selectedIds.length} className="rounded-md bg-white px-3 py-1.5 font-semibold ring-1 ring-slate-200 disabled:opacity-40">Disable selected</button>
        <button onClick={() => setItems(current => current.map(item => ({ ...item, selected: visible.some(v => v.id === item.id) })))} className="ml-auto text-xs font-semibold text-orange-800">Select filtered</button>
        <button onClick={() => setItems(current => current.map(item => ({ ...item, selected: false })))} className="text-xs text-slate-600">Clear</button>
      </div>
      <div className="divide-y">
        {visible.map(item => {
          const rate = item.commissionRateText ? Number(item.commissionRateText) : Number(defaultRate);
          const resolvedMethod = item.affiliate_calculation_method || method;
          return <article key={item.id} className="grid gap-3 p-4 md:grid-cols-[auto_1fr_auto] md:items-center">
            <input aria-label={`Select ${item.name}`} type="checkbox" checked={item.selected} onChange={e => updateItem(item.id, { selected: e.target.checked })} className="h-4 w-4 accent-orange-600" />
            <div className="flex min-w-0 items-center gap-3">
              {displayImage(item.images) ? <SmartImage src={displayImage(item.images)!} alt="" wrapperClassName="relative block h-14 w-14 overflow-hidden rounded-lg" className="object-cover" /> : <div className="grid h-14 w-14 place-items-center rounded-lg bg-slate-100 text-xl">📦</div>}
              <div className="min-w-0"><p className="truncate font-semibold">{item.name}</p><p className="text-xs text-slate-500">{money(Number(item.price), item.currency)} · {item.status}</p><p className={`mt-1 text-xs ${item.affiliate_approved ? 'text-emerald-700' : 'text-amber-700'}`}>{item.affiliate_approved ? 'Approved for marketplace' : 'Awaiting WMPC approval'}</p></div>
            </div>
            <div className="flex flex-wrap items-center gap-3 md:justify-end">
              <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={item.affiliate_enabled} onChange={e => updateItem(item.id, { affiliate_enabled: e.target.checked })} className="accent-orange-600" /> Promotion {item.affiliate_enabled ? 'enabled' : 'disabled'}</label>
              <label className="text-xs">Custom rate<input type="number" min={settings.policy.minRate} max={settings.policy.maxRate} step="0.01" value={item.commissionRateText} onChange={e => updateItem(item.id, { commissionRateText: e.target.value })} placeholder={`Default ${defaultRate}`} className="ml-2 w-24 rounded border px-2 py-1" /></label>
              <select aria-label={`Calculation method for ${item.name}`} value={item.affiliate_calculation_method || ''} onChange={e => updateItem(item.id, { affiliate_calculation_method: e.target.value || null })} className="rounded border px-2 py-1 text-xs"><option value="">Vendor default method</option>{settings.policy.methods.map(option => <option key={option} value={option}>{option === 'FIXED_PER_UNIT' ? 'Fixed / unit' : 'Percentage'}</option>)}</select><span className="rounded-full border border-[#A8B0BA] bg-[#E5E7EB] px-2 py-1 text-xs font-semibold text-slate-700">{item.commissionRateText ? 'Custom' : 'Default'} · {rate}{resolvedMethod === 'FIXED_PER_UNIT' ? ' / unit' : '%'}</span>
            </div>
          </article>;
        })}
        {!visible.length && <p className="p-8 text-center text-sm text-slate-500">No products match your search.</p>}
      </div>
      <div className="flex justify-end border-t p-4"><button disabled={saving} onClick={() => void save()} className="rounded-lg bg-orange-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-800 disabled:opacity-50">{saving ? 'Saving…' : 'Save affiliate settings'}</button></div>
    </section>
  </div>;
}

export default function VendorAffiliatePage() {
  return <ProtectedRoute allowedRoles={['VENDOR']}><DashboardLayout><VendorAffiliateSettings /></DashboardLayout></ProtectedRoute>;
}
