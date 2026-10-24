'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';

type ReviewProduct = { id: number; name: string; price: string | number; status: string; affiliate_approved: boolean; vendor: { id: number; vendor_profile?: { business_name?: string } } };
type AffiliateUser = { id: number; first_name: string; last_name: string; email: string; affiliate_status: 'ACTIVE' | 'SUSPENDED' };
type Data = { affiliates: AffiliateUser[]; policy: { minRate: number; maxRate: number; defaultRate: number; methods: string[] }; products: ReviewProduct[]; programs: any[] };
function AdminAffiliateControls() {
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState('');
  const [min, setMin] = useState('0.01'); const [max, setMax] = useState('50'); const [defaultRate, setDefaultRate] = useState('5');
  const [percent, setPercent] = useState(true); const [fixed, setFixed] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(async () => {
    setLoadError('');
    try {
      const response = await api.get('/affiliate/admin/settings'); const value = response.data?.data as Data | null;
      // Never trust the payload shape blindly: a malformed/partial response
      // must degrade to the loading/empty state, not crash the whole page.
      if (!value || typeof value !== 'object' || Array.isArray(value) || !value.policy) {
        setLoadError('Affiliate controls returned an unexpected payload.');
        toast.error('Affiliate controls returned an unexpected payload');
        return;
      }
      setData(value); setMin(String(value.policy.minRate)); setMax(String(value.policy.maxRate)); setDefaultRate(String(value.policy.defaultRate ?? 5));
      setPercent(value.policy.methods.includes('PERCENTAGE')); setFixed(value.policy.methods.includes('FIXED_PER_UNIT'));
    } catch (error: any) {
      setLoadError(error.response?.data?.error?.message || 'Could not load super admin controls');
      toast.error(error.response?.data?.error?.message || 'Could not load super admin controls');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function savePolicy() {
    const methods = [percent && 'PERCENTAGE', fixed && 'FIXED_PER_UNIT'].filter(Boolean);
    try { await api.put('/affiliate/admin/policy', { minRate: Number(min), maxRate: Number(max), defaultRate: Number(defaultRate), methods }); toast.success('Affiliate commission policy updated'); await load(); }
    catch (error: any) { toast.error(error.response?.data?.error?.message || 'Could not save policy'); }
  }
  async function updateAffiliateStatus(id: number, status: 'ACTIVE' | 'SUSPENDED') {
    setBusy(id);
    try { await api.put(`/affiliate/admin/accounts/${id}/status`, { status }); toast.success(status === 'SUSPENDED' ? 'Affiliate suspended' : 'Affiliate restored'); await load(); }
    catch (error: any) { toast.error(error.response?.data?.error?.message || 'Affiliate status update failed'); }
    finally { setBusy(null); }
  }
  async function review(id: number, approved: boolean) {
    setBusy(id);
    try { await api.put(`/affiliate/admin/products/${id}/review`, { approved }); toast.success(approved ? 'Product approved' : 'Product rejected'); await load(); }
    catch (error: any) { toast.error(error.response?.data?.error?.message || 'Review action failed'); }
    finally { setBusy(null); }
  }
  return <div className="space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-widest text-orange-700">Super Admin</p><h1 className="mt-1 text-3xl font-black">Affiliate governance</h1><p className="mt-2 text-sm text-slate-600">Platform limits override vendor settings. Feature-level enablement remains managed through Platform Features.</p><Link href="/dashboard/admin/platform-features" className="mt-3 inline-flex rounded-lg border px-3 py-2 text-xs font-bold">Open platform feature controls →</Link></header>
    {loadError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}{' '}<button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button></div>}
    <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">Commission policy</h2><div className="mt-4 flex flex-wrap items-end gap-4">
      <label className="text-sm">Minimum rate<input type="number" step="0.01" value={min} onChange={e => setMin(e.target.value)} className="mt-1 block rounded border px-3 py-2" /></label>
      <label className="text-sm">Maximum rate<input type="number" step="0.01" value={max} onChange={e => setMax(e.target.value)} className="mt-1 block rounded border px-3 py-2" /></label>
      <label className="text-sm">Platform default<input type="number" step="0.01" value={defaultRate} onChange={e => setDefaultRate(e.target.value)} className="mt-1 block rounded border px-3 py-2" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={percent} onChange={e => setPercent(e.target.checked)} /> Percentage</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fixed} onChange={e => setFixed(e.target.checked)} /> Fixed per unit</label>
      <button onClick={() => void savePolicy()} className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white">Save policy</button>
    </div></section>
    <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b p-5"><h2 className="text-lg font-bold">Product moderation</h2><p className="text-xs text-slate-500">Unapproved products remain hidden from the affiliate marketplace.</p></div>
      {!data ? <p className="p-5 text-sm">{loadError ? 'Product moderation data is unavailable.' : 'Loading…'}</p> : data.products?.length ? <div className="divide-y">{data.products.map(product => <div key={product.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{product.name}</p><p className="text-xs text-slate-500">{product.vendor.vendor_profile?.business_name ?? `Vendor #${product.vendor.id}`} · {product.status} · {product.affiliate_approved ? 'Approved' : 'Pending review'}</p></div><div className="flex gap-2">{!product.affiliate_approved && <button disabled={busy === product.id} onClick={() => void review(product.id, true)} className="rounded bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Approve</button>}<button disabled={busy === product.id} onClick={() => void review(product.id, false)} className="rounded border border-red-200 px-3 py-2 text-xs font-bold text-red-700">Reject / suspend</button></div></div>)}</div> : <p className="p-6 text-sm text-slate-500">No products submitted for affiliate review.</p>}
    </section>
    <section className="rounded-xl border bg-white p-5"><h2 className="text-lg font-bold">Vendor program review</h2><div className="mt-3 divide-y">{(data?.programs ?? []).map(program => <div key={program.id} className="flex justify-between gap-3 py-3 text-sm"><span>{program.vendor?.vendor_profile?.business_name ?? `Vendor #${program.vendor_id}`}</span><span>{program.is_active ? 'Enabled' : 'Disabled'} · {program.commission_rate} · {program.calculation_method}</span></div>)}</div></section>
    <section className="overflow-hidden rounded-xl border bg-white"><div className="border-b p-5"><h2 className="text-lg font-bold">Affiliate account moderation</h2><p className="text-xs text-slate-500">Suspended affiliates cannot generate links or receive new attribution; historical records remain unchanged.</p></div><div className="divide-y">{(data?.affiliates ?? []).map(affiliate => <div key={affiliate.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{affiliate.first_name} {affiliate.last_name}</p><p className="text-xs text-slate-500">{affiliate.email} · {affiliate.affiliate_status}</p></div><button disabled={busy === affiliate.id} onClick={() => void updateAffiliateStatus(affiliate.id, affiliate.affiliate_status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')} className="rounded border px-3 py-2 text-xs font-bold">{affiliate.affiliate_status === 'ACTIVE' ? 'Suspend affiliate' : 'Restore affiliate'}</button></div>)}{!data?.affiliates?.length && <p className="p-5 text-sm text-slate-500">No affiliate accounts to moderate.</p>}</div></section>
  </div>;
}
export default function AdminAffiliatePage() { return <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><DashboardLayout><AdminAffiliateControls /></DashboardLayout></ProtectedRoute>; }
