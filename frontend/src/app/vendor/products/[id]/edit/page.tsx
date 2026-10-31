'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { formatMoney, formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import styles from '@/components/marketplace/marketplace.module.css';
import ProductOptionsPanel from '@/components/products/ProductOptionsPanel';
import ProductMediaPanel from '@/components/products/ProductMediaPanel';
import MediaManager from '@/components/products/MediaManager';
import InventoryPanel from '@/components/products/InventoryPanel';
import UnifiedProductForm from '@/components/products/UnifiedProductForm';
import AdvancedLocationSelector from '@/components/location/AdvancedLocationSelector';
import api from '@/lib/api';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import ProductWizard from '@/components/products/manager/ProductWizard';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

// Presentation subset of productApproval.service's state machine. The server
// remains authoritative; reviewer-only approval/rejection/featuring is not offered.
const VENDOR_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PENDING_REVIEW', 'ARCHIVED'], PENDING_REVIEW: ['DRAFT'],
  APPROVED: ['PUBLISHED', 'ARCHIVED'], PUBLISHED: ['ACTIVE', 'INACTIVE', 'DRAFT', 'ARCHIVED'],
  ACTIVE: ['PUBLISHED', 'INACTIVE', 'ARCHIVED'], FEATURED: ['PUBLISHED', 'ACTIVE', 'ARCHIVED'],
  REJECTED: ['DRAFT', 'PENDING_REVIEW'], INACTIVE: ['DRAFT', 'PENDING_REVIEW', 'ACTIVE', 'PUBLISHED'],
  OUT_OF_STOCK: ['ACTIVE', 'INACTIVE', 'ARCHIVED'], ARCHIVED: ['DRAFT'],
};

const EXTENSIONS: Array<[string, string]> = [
  ['service_extension', 'Service details'],
  ['course_extension', 'Course curriculum'],
  ['booking_extension', 'Booking availability'],
  ['membership_extension', 'Membership tiers'],
  ['stream_extension', 'Streaming details'],
  ['community_extension', 'Community access'],
];

function humanize(value: string) {
  return value.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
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
            <dt className="text-[9px] font-black uppercase tracking-wide text-slate-600">{humanize(key)}</dt>
            <dd className="mt-0.5 break-words text-slate-700">{formatValue(value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function EditProductPageInner() {
  const params = useParams();
  const id = String(params.id);
  const productId = Number(id);
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [product, setProduct] = useState<any>(null);
  const [seo, setSeo] = useState<any>(null);
  const [approvalNote, setApprovalNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [transitionError, setTransitionError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false; const controller = new AbortController();
    setProduct(null); setSeo(null); setLoadError(''); setTransitionError('');
    if (!Number.isSafeInteger(productId) || productId <= 0) { setLoadError('Invalid product reference.'); return; }
    if (!userId) return;
    api.get(`/unified-products/${productId}`, { signal: controller.signal }).then(response => {
      const value = response.data?.data;
      if (!value || value.id !== productId) throw new Error('Product unavailable');
      if (value.vendor_id !== userId) throw new Error('You can only manage your own products.');
      if (!cancelled) setProduct(value);
    }).catch(() => { if (!cancelled) setLoadError('This product could not be opened for editing. It may be unavailable, belong to another supplier, or your connection may be offline.'); });
    api.get(`/catalog/seo/${productId}`, { signal: controller.signal }).then(response => { if (!cancelled) setSeo(response.data?.data ?? null); }).catch(() => undefined);
    return () => { cancelled = true; controller.abort(); };
  }, [productId, userId, revision]);

  async function transition(to: string) {
    if (busy || !VENDOR_TRANSITIONS[product.status]?.includes(to)) return;
    setBusy(true); setTransitionError('');
    try {
      const response = await api.post(`/catalog/approval/${id}/transition`, { toStatus: to, note: approvalNote });
      const updated = response.data?.data;
      if (updated?.id !== productId || typeof updated.status !== 'string') throw new Error('Unconfirmed status response');
      setProduct((current: any) => ({ ...current, ...updated }));
      setApprovalNote('');
      toast.success(`Product status updated to ${humanize(updated.status).toLowerCase()}`);
    } catch (error: any) {
      setTransitionError('Product status was not confirmed saved. Reload the product before retrying if the connection was interrupted.');
    } finally {
      setBusy(false);
    }
  }

  if (loadError) return <section role="alert" className={styles.panel}><h1 className={styles.title}>Product editor unavailable</h1><p className="my-4 text-sm text-neutral-600">{loadError}</p><button onClick={() => setRevision(value => value + 1)} className={styles.secondary}>Retry product</button><Link href="/vendor/products" className={`${styles.secondary} ml-3`}>Back to listings</Link></section>;

  if (!product || product.id !== productId) {
    return (
      <div role="status" aria-label="Loading product editor" className="mx-auto max-w-6xl space-y-4 p-6">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  // Product Management Engine: physical/digital products use the full 9-step
  // wizard (media pipeline, tiers, variations, shipping, SEO, scheduling).
  // Type-extension products (service/course/booking…) keep the classic editor
  // below so their dedicated configuration is never overwritten. `?classic=1`
  // forces the classic editor for any type.
  const wizardEligible = ['PHYSICAL', 'DIGITAL'].includes(String(product.product_type ?? 'PHYSICAL'));
  const forceClassic = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('classic') === '1';
  if (wizardEligible && !forceClassic) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
        <ProductManagerNav />
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-slate-900">Edit product</h1>
            <p className="mt-1 text-xs text-slate-500">{product.name} · full listing editor. Prefer the old screen? <Link href={`/vendor/products/${productId}/edit?classic=1`} className="text-[#c54300] underline">Open classic editor</Link></p>
          </div>
        </header>
        <ProductWizard productId={productId} kind={product.product_type === 'DIGITAL' ? 'digital' : 'simple'} />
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
            {humanize(String(product.product_type ?? 'PHYSICAL'))} · Stock {product.stock ?? '—'} · {formatMoneyDisplay(product.price, product.currency)}
          </p>
        </div>
        <span className="rounded-full bg-primary-100 px-3 py-1 text-[10px] font-black uppercase tracking-wide text-primary-800">
          {humanize(String(product.status ?? 'DRAFT'))}
        </span>
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900">Approval &amp; visibility</h2>
        <p className="mt-1 text-xs text-slate-500">Only applicable supplier actions are shown; this screen does not offer review decisions. The existing server validates transitions and ownership and records the status history. Backend role policies are unchanged.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(VENDOR_TRANSITIONS[product.status] ?? []).map((state) => (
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
        {transitionError && <p role="alert" className="mt-3 text-sm text-red-800">{transitionError}</p>}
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

      <ProductMediaPanel key={`media-${Number(id)}`} productId={Number(id)} initial={product?.images ?? null} />

      {product?.product_type === 'PHYSICAL' && (
        <ProductOptionsPanel key={Number(id)} productId={Number(id)} initial={product?.variant_options ?? null} />
      )}
      <MediaManager productId={Number(id)} />
      <InventoryPanel key={`${id}:${product.stock}`} productId={productId} />

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-extrabold text-slate-900">Edit product details</h2>
        <p className="mt-1 mb-4 text-xs text-slate-500">
          Update supported catalog fields through the existing product service. Existing type-specific configuration is displayed below and is not overwritten by this form.
        </p>
        <UnifiedProductForm
          initial={product}
          onSubmit={async (payload) => {
            const response = await api.put(`/products/${productId}`, payload);
            const updated = response.data?.data;
            if (updated?.id !== productId) throw new Error('Unconfirmed product response');
            setProduct((current: any) => ({ ...current, ...updated }));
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

export default function EditProductPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <EditProductPageInner />
    </ProtectedRoute>
  );
}
