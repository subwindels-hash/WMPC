'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { appendUniqueProducts, useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { useRealtimeRevision } from '@/hooks/useRealtimeRevision';
import type { Product } from '@/types/product.types';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { PRODUCT_TYPES } from '@/lib/commerceTypes';
import { formatMoney, formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import styles from '@/components/marketplace/marketplace.module.css';
import ProtectedRoute from '@/components/auth/ProtectedRoute';

function VendorProductsPageInner() {
  const vendorId = useSelector((state: RootState) => state.auth.user?.id);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [loadedPage, setLoadedPage] = useState(1);
  const [meta, setMeta] = useState({ total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const realtimeRevision = useRealtimeRevision('product.', 'inventory.');
  const inFlightMoreRef = useRef(false);
  const moreControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!vendorId) return;
    let cancelled = false;
    const controller = new AbortController();
    moreControllerRef.current?.abort();
    moreControllerRef.current = null;
    inFlightMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setError('');
    setLoadedPage(1);
    const timer = setTimeout(() => {
      api.get('/products', { signal: controller.signal, params: { search: search || undefined, productType: type || undefined, vendorId, page: 1, limit: 20 } }).then(res => {
        if (!cancelled) {
          setProducts(Array.isArray(res.data?.data) ? (res.data.data as Product[]) : []);
          setMeta(res.data.meta?.pagination ?? { total: res.data?.data?.length ?? 0, totalPages: 1 });
        }
      }).catch(() => {
        if (!cancelled) setError('Your product catalog could not be loaded. Please retry.');
      }).finally(() => {
        if (!cancelled) setLoading(false);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
      moreControllerRef.current?.abort();
      // Release the next-page latch too. An aborted "load more" bails out of
      // its own `finally` (the controller no longer matches), so without this
      // the guard stays `true` forever and infinite scroll silently stops
      // after any filter change or realtime catalog revision. The comment on
      // the catch — "next scroll intersection will retry" — is only true once
      // the latch is cleared here.
      moreControllerRef.current = null;
      inFlightMoreRef.current = false;
    };
  }, [search, type, vendorId, revision, realtimeRevision]);

  const hasMore = Boolean(vendorId) && !loading && !error && loadedPage < meta.totalPages;

  const loadMore = useCallback(() => {
    if (!vendorId || !hasMore || loadingMore || inFlightMoreRef.current) return;
    const nextPage = loadedPage + 1;
    inFlightMoreRef.current = true;
    setLoadingMore(true);
    const controller = new AbortController();
    moreControllerRef.current = controller;
    api.get('/products', {
      signal: controller.signal,
      params: { search: search || undefined, productType: type || undefined, vendorId, page: nextPage, limit: 20 },
    }).then(res => {
      if (controller.signal.aborted) return;
      const incoming = Array.isArray(res.data?.data) ? (res.data.data as Product[]) : [];
      setProducts(prev => appendUniqueProducts(prev, incoming));
      setLoadedPage(nextPage);
      const pagination = res.data?.meta?.pagination;
      if (!incoming.length) {
        setMeta(prev => ({ ...prev, totalPages: nextPage }));
      } else if (pagination) {
        setMeta(prev => ({
          total: pagination.total ?? prev.total,
          totalPages: pagination.totalPages ?? prev.totalPages,
        }));
      }
    }).catch(() => {
      /* Preserve already-loaded listings; next scroll intersection will retry. */
    }).finally(() => {
      if (moreControllerRef.current === controller) {
        inFlightMoreRef.current = false;
        setLoadingMore(false);
      }
    });
  }, [vendorId, hasMore, loadingMore, loadedPage, search, type]);

  const sentinelRef = useInfiniteScroll({
    hasMore,
    busy: loading || loadingMore,
    onLoadMore: loadMore,
  });

  async function toggle(product: Product) {
    if (saving || product.status !== 'ACTIVE') return;
    setSaving(product.id); setError('');
    try { await api.put(`/products/${product.id}`, { status: 'DRAFT' }); setRevision(value => value + 1); }
    catch { setError('The status change was not saved. Your listing has not been changed in this view.'); }
    finally { setSaving(null); }
  }
  return <div className="space-y-5">
    <header className="flex flex-wrap justify-between gap-3"><div><p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-orange-800">Supplier catalog management</p><h1 className={styles.title}>Product catalog</h1><p className="mt-2 text-xs text-neutral-500">Your published listings and current stock, filtered by your account. Draft and review-state inventory requires an approved owner-list API and is not shown here.</p></div><div className="flex gap-2"><Link href="/vendor/affiliate" className={styles.secondary}>Affiliate selection & rates</Link><Link href="/vendor/products/new" className={styles.button}>+ New product</Link></div></header>
    <div className={`${styles.panel} flex flex-wrap gap-4`}><label className="min-w-0 flex-1 text-xs">Search your listings<input aria-label="Search your listings" value={search} onChange={event => setSearch(event.target.value)} className={`${styles.searchInput} mt-1`} /></label><label className="text-xs">Product type<select className={`${styles.searchInput} mt-1`} value={type} onChange={event => setType(event.target.value)}><option value="">All types</option>{PRODUCT_TYPES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label></div>
    {error && <div role="alert" className={styles.panel}>{error}<button onClick={() => setRevision(value => value + 1)} className={`${styles.secondary} ml-3`}>Retry</button></div>}
    {loading ? <p role="status" className={styles.panel}>Loading your products…</p> : !error && <section className={`${styles.frame} overflow-hidden`}><div className="border-b border-neutral-200 px-4 py-3 text-sm font-bold">{meta.total} listings</div>{products.length ? products.map(product => <article key={product.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 p-4 last:border-0"><div className="min-w-0"><h2 className="text-sm font-semibold">{product.name}</h2><p className="mt-1 text-xs text-neutral-500">{product.product_type || 'PHYSICAL'} · {product.status} · {product.stock} in stock · {formatMoneyDisplay(product.price, product.currency)}</p><p className="mt-1 text-xs text-neutral-500">Affiliate: {product.affiliate_enabled ? 'Enabled' : 'Disabled'}{product.affiliate_approved ? ' · Approved' : product.affiliate_enabled ? ' · Awaiting approval' : ''}{product.affiliate_commission_rate ? ` · Custom ${product.affiliate_commission_rate}${product.affiliate_calculation_method === 'FIXED_PER_UNIT' ? ' / unit' : '%'}` : ''}</p></div><div className="flex items-center gap-2">{product.status === 'ACTIVE' && <button disabled={saving !== null} className={styles.secondary} onClick={() => toggle(product)}>{saving === product.id ? 'Saving…' : 'Set draft'}</button>}<Link href={`/vendor/products/${product.id}/edit`} className={styles.button}>Edit listing →</Link></div></article>) : <p className="p-8 text-center text-sm text-neutral-500">No listings match these filters.</p>}</section>}
    {!loading && !error && (
      <>
        {loadingMore && <p role="status" aria-live="polite" className="text-center text-xs text-neutral-500">Loading more listings…</p>}
        <div ref={sentinelRef} data-testid="vendor-catalog-infinite-scroll-sentinel" className="h-4 w-full" aria-hidden="true" />
      </>
    )}
  </div>;
}

export default function VendorProductsPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <VendorProductsPageInner />
    </ProtectedRoute>
  );
}
