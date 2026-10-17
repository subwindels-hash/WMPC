'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import VariationManager from '@/components/products/VariationManager';
import MediaManager from '@/components/products/MediaManager';
import InventoryPanel from '@/components/products/InventoryPanel';
import UnifiedProductForm from '@/components/products/UnifiedProductForm';
import AdvancedLocationSelector from '@/components/location/AdvancedLocationSelector';
import api from '@/lib/api';

const APPROVAL_STATES = ['PENDING_REVIEW', 'APPROVED', 'PUBLISHED', 'FEATURED', 'ARCHIVED', 'REJECTED', 'DRAFT'];

const EXTENSIONS: Array<[string, string]> = [
  ['service_extension', 'Service details'],
  ['course_extension', 'Course curriculum'],
  ['booking_extension', 'Booking availability'],
  ['membership_extension', 'Membership tiers'],
  ['stream_extension', 'Streaming details'],
  ['community_extension', 'Community access'],
];

function humanize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map((item) => formatValue(item)).join(', ') : '—';
  if (typeof value === 'object') return Object.entries(value as Record<string, unknown>).map(([key, item]) => `${humanize(key)}: ${formatValue(item)}`).join(' · ');
  return String(value);
}

function ExtensionCard({ name, data }: { name: string; data: Record<string, unknown> }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-extrabold text-slate-900">{name}</h2>
      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        {Object.entries(data).map(([key, value]) => (
          <div key={key} className="rounded-lg bg-slate-50 px-3 py-2">
            <dt className="text-[9px] font-black uppercase tracking-wide text-slate-400">{humanize(key)}</dt>
            <dd className="mt-0.5 break-words text-slate-700">{formatValue(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function EditProductPage() {
  const params = useParams();
  const id = String(params.id);
  const [product, setProduct] = useState<any>(null);
  const [seo, setSeo] = useState<any>(null);
  const [approvalNote, setApprovalNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/unified-products/${id}`).then((response) => setProduct(response.data?.data ?? response.data)).catch(() => toast.error('Could not load this product'));
    api.get(`/catalog/seo/${id}`).then((response) => setSeo(response.data?.data ?? response.data)).catch(() => setSeo(null));
  }, [id]);

  async function transition(to: string) {
    setBusy(true);
    try {
      await api.post(`/catalog/approval/${id}/transition`, { toStatus: to, note: approvalNote });
      setProduct((current: any) => (current ? { ...current, status: to } : current));
      setApprovalNote('');
      toast.success(`Product status updated to ${humanize(to).toLowerCase()}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not update the product status');
    } finally {
      setBusy(false);
    }
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-6">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <Link href="/vendor" className="hover:text-primary-700">Vendor hub</Link>
        <span aria-hidden="true">/</span>
        <Link href="/vendor/products" className="hover:text-primary-700">Products</Link>
        <span aria-hidden="true">/</span>
        <span className="text-slate-900">{product.name}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">{product.name}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {humanize(String(product.product_type ?? 'PHYSICAL'))} · Stock {product.stock ?? '—'} · ₦{Number(product.price ?? 0).toLocaleString()}
          </p>
        </div>
        <span className="rounded-full bg-primary-100 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-primary-800">
          {humanize(String(product.status ?? 'DRAFT'))}
        </span>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900">Approval &amp; visibility</h2>
        <p className="mt-1 text-xs text-slate-500">Submit for review, publish, feature or archive this product. Every change is recorded in the audit history.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {APPROVAL_STATES.map((state) => (
            <button
              key={state}
              type="button"
              disabled={busy}
              onClick={() => transition(state)}
              className={`rounded-lg border px-3 py-1.5 text-[10px] font-bold transition disabled:opacity-50 ${
                product.status === state
                  ? 'border-primary-600 bg-primary-700 text-white'
                  : 'border-slate-300 bg-white text-slate-600 hover:border-primary-300 hover:text-primary-700'
              }`}
            >
              {humanize(state)}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-[11px] font-semibold text-slate-600">
          Note for the status history
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
            value={approvalNote}
            onChange={(event) => setApprovalNote(event.target.value)}
            placeholder="Optional note for reviewers"
          />
        </label>
      </section>

      {seo && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900">Search engine preview</h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">SEO score {seo.seo_score}/100</span>
          </div>
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-primary-800">{seo.seo_title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-600">{seo.seo_description}</p>
          </div>
          {Array.isArray(seo.meta_keywords) && seo.meta_keywords.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {seo.meta_keywords.map((keyword: string) => (
                <span key={keyword} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{keyword}</span>
              ))}
            </div>
          )}
        </section>
      )}

      <VariationManager productId={Number(id)} />
      <MediaManager productId={Number(id)} />
      <InventoryPanel />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900">Edit product &amp; polymorphic type configuration</h2>
        <p className="mt-1 mb-4 text-xs text-slate-500">
          Update core catalog fields and type-specific configuration on the unified product engine.
        </p>
        <UnifiedProductForm
          initial={product}
          onSubmit={async (payload) => {
            const response = await api.put(`/unified-products/${id}`, payload);
            const updated = response.data?.data ?? response.data;
            if (updated && typeof updated === 'object') {
              setProduct((current: any) => ({ ...current, ...updated }));
            }
            toast.success('Product configuration updated');
          }}
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <AdvancedLocationSelector
          mode="display"
          productId={Number(id)}
          onSave={({ worldwide, ruleType, locations }) => {
            toast.success(
              worldwide
                ? 'Display visibility set to Worldwide'
                : `Display visibility (${ruleType}) saved for ${locations.length} location(s)`
            );
          }}
        />
        <AdvancedLocationSelector
          mode="shipping"
          productId={Number(id)}
          onSave={({ worldwide, ruleType, locations }) => {
            toast.success(
              worldwide
                ? 'Shipping coverage set to Worldwide'
                : `Shipping coverage (${ruleType}) saved for ${locations.length} location(s)`
            );
          }}
        />
      </section>

      {EXTENSIONS.map(([key, label]) =>
        product[key] && typeof product[key] === 'object' ? <ExtensionCard key={key} name={label} data={product[key]} /> : null,
      )}
    </div>
  );
}
