'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';

interface Integration { id: string; name: string; countries: string[]; type: string }
interface Overview { directBillingAvailable: boolean; integrations: Integration[]; howCoverWorksToday: string; steps: string[]; notice: string }

export default function BenefitsPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [insurer, setInsurer] = useState('');
  const [country, setCountry] = useState('NG');
  const [result, setResult] = useState<{ status: string; message: string; disclaimer: string } | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => { api.get('/pharmacy/benefits').then((r) => setData(r.data?.data)).catch(() => setData(null)); }, []);

  async function check() {
    setChecking(true);
    try {
      const r = await api.post('/pharmacy/benefits/check', { insurer: insurer.trim() || undefined, country });
      setResult(r.data?.data);
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { error?: { message?: string } } } };
      toast.error(err?.response?.status === 401 ? 'Sign in to check benefits information.' : err?.response?.data?.error?.message ?? 'Check failed.');
    } finally { setChecking(false); }
  }

  return (
    <PublicFeaturePage path="/health/benefits" eyebrow="WMPC Health · Benefits" title="Health benefits & insurance" description="What WMPC can and cannot do with insurers today — stated plainly, with the steps to confirm your own cover.">
      {!data ? <p className="text-xs text-slate-500">Loading…</p> : (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold">Direct insurer billing</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">{data.howCoverWorksToday}</p>
            {data.integrations.length > 0 ? <ul className="mt-3 space-y-1 text-xs">{data.integrations.map((i) => <li key={i.id}>• {i.name} ({i.type.replaceAll('_', ' ')}) — {i.countries.join(', ')}</li>)}</ul>
              : <p className="mt-2 text-[11px] font-semibold text-amber-700">No insurer/HMO integration is configured yet. WMPC claims no insurance partnership until one is established.</p>}
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold">How to confirm your cover</h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs leading-5 text-slate-600">{data.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            <p className="mt-2 text-[11px] text-slate-400">{data.notice}</p>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold">Check an insurer</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <input value={insurer} onChange={(e) => setInsurer(e.target.value)} placeholder="Insurer or HMO name" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" maxLength={2} aria-label="Country" />
              <button type="button" onClick={check} disabled={checking} className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">{checking ? 'Checking…' : 'Check'}</button>
            </div>
            {result && <p className={`mt-3 rounded-xl p-4 text-xs leading-5 ${result.status === 'INTEGRATION_AVAILABLE' ? 'bg-emerald-50 text-emerald-900 border border-emerald-200' : 'bg-amber-50 text-amber-900 border border-amber-200'}`}>{result.message}<br /><span className="text-[11px]">{result.disclaimer}</span></p>}
            <p className="mt-3 text-[11px] text-slate-500">Employer programme? Ask HR which providers you must use, then find them in the <Link className="font-bold text-primary-700" href="/pharmacy/providers">provider directory</Link>.</p>
          </section>
        </div>)}
    </PublicFeaturePage>
  );
}
