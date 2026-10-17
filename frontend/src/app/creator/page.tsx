'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira } from '@/lib/constants';
import type { RootState } from '@/store';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

const STEPS = ['profile', 'store', 'payment', 'product'];

const CREATOR_ROLES = ['VENDOR', 'ADMIN', 'SUPER_ADMIN'];

const SELLABLE: Array<[string, string, string]> = [
  ['📚', 'Ebooks & guides', 'PDF, EPUB and workbook downloads with optional licence keys.'],
  ['🎓', 'Courses & lessons', 'Video or module-based learning with lifetime access control.'],
  ['🎨', 'Templates & assets', 'Design systems, presets, spreadsheets and creative kits.'],
  ['🎧', 'Audio & music', 'Sample packs, sound design and audio production assets.'],
  ['📷', 'Photography', 'Licensed image packs delivered instantly after purchase.'],
  ['💼', 'Consulting packs', 'Paid strategy sessions, audits and downloadable playbooks.'],
];

const CREATOR_TOOLS: Array<[string, string]> = [
  ['Instant delivery', ' Files unlock in the buyer’s digital library the moment payment clears.'],
  ['Licence keys', ' Issue and verify per-seat or per-download licence keys automatically.'],
  ['Download controls', ' Set download limits, expiry windows and access revocation per product.'],
  ['Creator analytics', ' Track sales, downloads, revenue and access grants in one dashboard.'],
];

function CreatorWorkspace() {
  const [onboarding, setOnboarding] = useState<{ current_step: string; completed_steps: string[]; status: string } | null>(null);
  const [stats, setStats] = useState<{ digitalSalesCount: number; digitalRevenue: number; totalRevenue: number; totalDownloads: number; totalAccess: number } | null>(null);
  const [digital, setDigital] = useState<Array<{ id: number; product: { name: string } }>>([]);
  const [draft, setDraft] = useState({ productId: '', fileUrl: '', contentType: '', licenseEnabled: false });

  async function load() {
    const [o, s, d] = await Promise.all([
      api.get('/creator/onboarding').catch(() => null),
      api.get('/creator/stats').catch(() => null),
      api.get('/creator/digital').catch(() => null),
    ]);
    if (o?.data?.data) setOnboarding(o.data.data);
    if (s?.data?.data) setStats(s.data.data);
    if (d?.data?.data) setDigital(d.data.data);
  }
  useEffect(() => { load(); }, []);

  async function completeStep(step: string) {
    try { await api.post('/creator/onboarding/complete', { step }); toast.success(`"${step}" step complete`); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  async function createDigital(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.productId || !draft.fileUrl) { toast.error('Product ID + file URL required'); return; }
    try {
      await api.post('/creator/digital', { productId: Number(draft.productId), fileUrl: draft.fileUrl, contentType: draft.contentType, licenseEnabled: draft.licenseEnabled });
      toast.success('Digital product created');
      setDraft({ productId: '', fileUrl: '', contentType: '', licenseEnabled: false });
      load();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-violet-700">Your workspace</p>
        <h2 className="mt-1 text-2xl font-black text-slate-900">Creator dashboard</h2>
        <p className="mt-1 text-sm text-slate-600">Digital products, onboarding and creator analytics.</p>
      </div>

      {onboarding && onboarding.status !== 'COMPLETED' && (
        <Card title="Onboarding wizard">
          <div className="flex flex-wrap gap-2">
            {STEPS.map((s) => {
              const done = onboarding.completed_steps.includes(s);
              return (
                <button key={s} onClick={() => completeStep(s)}
                  className={`px-3 py-1.5 rounded-full text-sm capitalize ${done ? 'bg-emerald-100 text-emerald-700' : 'bg-white border border-gray-200 text-gray-600'}`}>
                  {done ? '✓ ' : ''}{s}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-gray-400">Complete each step to finish onboarding. {onboarding.completed_steps.length}/{STEPS.length} done.</p>
        </Card>
      )}

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Stat label="Digital sales" value={String(stats.digitalSalesCount)} />
          <Stat label="Digital revenue" value={formatNaira(stats.digitalRevenue)} />
          <Stat label="Total revenue" value={formatNaira(stats.totalRevenue)} />
          <Stat label="Downloads" value={String(stats.totalDownloads)} />
          <Stat label="Access grants" value={String(stats.totalAccess)} />
        </div>
      )}

      <Card title="Add digital content">
        <form onSubmit={createDigital} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input label="Product ID" type="number" value={draft.productId} onChange={(e: any) => setDraft({ ...draft, productId: e.target.value })} />
          <Input label="File URL" value={draft.fileUrl} onChange={(e: any) => setDraft({ ...draft, fileUrl: e.target.value })} />
          <Input label="Content type" placeholder="ebook / video / pdf" value={draft.contentType} onChange={(e: any) => setDraft({ ...draft, contentType: e.target.value })} />
          <label className="flex items-end gap-2 text-sm">
            <input type="checkbox" checked={draft.licenseEnabled} onChange={(e) => setDraft({ ...draft, licenseEnabled: e.target.checked })} /> License keys
          </label>
          <div className="sm:col-span-4"><Button type="submit">Create digital product</Button></div>
        </form>
      </Card>

      <Card title="Your digital products">
        {digital.length === 0 ? <p className="text-sm text-gray-500">No digital products yet.</p> : (
          <ul className="divide-y divide-gray-100 text-sm">
            {digital.map((d) => <li key={d.id} className="py-2">{d.product.name}</li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl border border-gray-100 bg-white p-4"><p className="text-lg font-bold text-gray-900">{value}</p><p className="text-xs text-gray-500">{label}</p></div>;
}

export default function CreatorPage() {
  const isAuthenticated = useIsAuthenticated();
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const isCreator = isAuthenticated && Boolean(role && CREATOR_ROLES.includes(role));

  return (
    <PublicFeaturePage
      path="/creator"
      eyebrow="Sell & Grow · Creator economy"
      actions={
        isCreator ? (
          <Link href="/vendor/products/new" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-violet-100">
            Publish a digital product
          </Link>
        ) : (
          <>
            <Link href={isAuthenticated ? '/sell' : '/register'} className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-violet-100">
              {isAuthenticated ? 'Open a creator store' : 'Become a creator'}
            </Link>
            <Link href="/learning" className="rounded-lg bg-white/10 px-5 py-2.5 text-xs font-bold text-white ring-1 ring-white/20 transition hover:bg-white/20">
              Explore learning
            </Link>
          </>
        )
      }
    >
      {isCreator ? (
        <CreatorWorkspace />
      ) : (
        <>
          <section aria-labelledby="creator-intro-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 id="creator-intro-heading" className="text-2xl font-black text-slate-900">
              {isAuthenticated ? 'Turn your expertise into products' : 'Sell what you know to the world'}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              WMPC creators publish ebooks, courses, templates, audio and photography to a global marketplace. Upload once,
              get paid on every sale, and let WMPC handle delivery, licensing and buyer protection.
            </p>
            {isAuthenticated && (
              <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/70 px-4 py-3">
                <p className="text-xs font-extrabold text-violet-900">Your account is a buyer account</p>
                <p className="mt-1 text-[11px] leading-5 text-violet-800">
                  Open a creator store to unlock the publishing workspace. Approval usually takes one business day.
                </p>
                <Link href="/sell" className="mt-3 inline-flex rounded-lg bg-violet-700 px-4 py-2 text-xs font-bold text-white hover:bg-violet-600">
                  Apply to start selling
                </Link>
              </div>
            )}
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {SELLABLE.map(([icon, title, copy]) => (
                <div key={title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <span aria-hidden="true" className="text-xl">{icon}</span>
                  <h3 className="mt-2 text-xs font-extrabold text-slate-900">{title}</h3>
                  <p className="mt-1 text-[11px] leading-5 text-slate-600">{copy}</p>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="creator-tools-heading" className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 id="creator-tools-heading" className="text-2xl font-black text-slate-900">Everything runs on WMPC rails</h2>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {CREATOR_TOOLS.map(([title, copy]) => (
                <li key={title} className="rounded-xl border border-slate-200 px-4 py-3">
                  <p className="text-xs font-extrabold text-slate-900">{title}</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-600">{copy.trim()}</p>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950 px-5 py-4 text-white">
              <div>
                <p className="text-xs font-extrabold">Creator payouts</p>
                <p className="mt-0.5 text-[11px] text-slate-300">Sales settle to your seller balance after delivery, with a full statement per product.</p>
              </div>
              <Link href="/sell" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-violet-100">Start selling</Link>
            </div>
          </section>
        </>
      )}
    </PublicFeaturePage>
  );
}
