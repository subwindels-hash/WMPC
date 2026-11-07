'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { loadCustomerLocation } from '@/lib/cartStorage';
import { appendUniqueProducts, useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { shuffleProducts } from '@/lib/shuffleProducts';
import type { Product } from '@/types/product.types';
import ProductGrid from '@/components/products/ProductGrid';
import styles from '@/components/marketplace/marketplace.module.css';

interface InfiniteProductFeedProps {
  excludeProductId?: number;
  vendorId?: number;
  categoryId?: number;
  title?: string;
  subtitle?: string;
  pageSize?: number;
}

/**
 * AliExpress-style continuous product discovery stream for product and vendor
 * pages. Automatically loads additional pages of published products as the
 * shopper scrolls down without requiring a "Load More" button or pagination.
 */
export default function InfiniteProductFeed({
  excludeProductId,
  vendorId,
  categoryId,
  title = 'More to explore',
  subtitle = 'Scroll down to discover more marketplace products',
  pageSize = 12,
}: InfiniteProductFeedProps) {
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadedPage, setLoadedPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const inFlightMoreRef = useRef(false);
  const moreControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    moreControllerRef.current?.abort();
    moreControllerRef.current = null;
    inFlightMoreRef.current = false;
    setLoading(true);
    setLoadingMore(false);
    setItems([]);
    setLoadedPage(1);
    setTotalPages(1);

    const location = loadCustomerLocation();
    api
      .get('/search', {
        signal: controller.signal,
        params: {
          page: 1,
          limit: pageSize,
          ...(vendorId ? { vendorId } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(location?.country ? { country: location.country } : {}),
          ...(location?.state ? { state: location.state } : {}),
          ...(location?.city ? { city: location.city } : {}),
        },
      })
      .then(res => {
        if (cancelled) return;
        const raw = Array.isArray(res.data?.data) ? (res.data.data as Product[]) : [];
        const filtered = shuffleProducts(excludeProductId ? raw.filter(item => item.id !== excludeProductId) : raw);
        setItems(filtered);
        const meta = res.data?.meta?.pagination;
        setTotalPages(meta?.totalPages ?? 1);
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setTotalPages(1);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
      moreControllerRef.current?.abort();
    };
  }, [excludeProductId, vendorId, categoryId, pageSize]);

  const hasMore = !loading && loadedPage < totalPages;

  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore || inFlightMoreRef.current) return;
    const nextPage = loadedPage + 1;
    inFlightMoreRef.current = true;
    setLoadingMore(true);
    const controller = new AbortController();
    moreControllerRef.current = controller;
    const location = loadCustomerLocation();

    api
      .get('/search', {
        signal: controller.signal,
        params: {
          page: nextPage,
          limit: pageSize,
          ...(vendorId ? { vendorId } : {}),
          ...(categoryId ? { categoryId } : {}),
          ...(location?.country ? { country: location.country } : {}),
          ...(location?.state ? { state: location.state } : {}),
          ...(location?.city ? { city: location.city } : {}),
        },
      })
      .then(res => {
        if (controller.signal.aborted) return;
        const raw = Array.isArray(res.data?.data) ? (res.data.data as Product[]) : [];
        const filtered = shuffleProducts(excludeProductId ? raw.filter(item => item.id !== excludeProductId) : raw);
        setItems(prev => appendUniqueProducts(prev, filtered));
        setLoadedPage(nextPage);
        const meta = res.data?.meta?.pagination;
        if (!raw.length) {
          setTotalPages(nextPage);
        } else if (meta?.totalPages) {
          setTotalPages(meta.totalPages);
        }
      })
      .catch(() => {
        /* Keep already-loaded products visible; next scroll intersection will retry. */
      })
      .finally(() => {
        if (moreControllerRef.current === controller) {
          inFlightMoreRef.current = false;
          setLoadingMore(false);
        }
      });
  }, [hasMore, loadingMore, loadedPage, pageSize, vendorId, categoryId, excludeProductId]);

  const sentinelRef = useInfiniteScroll({
    hasMore,
    busy: loading || loadingMore,
    onLoadMore: loadMore,
  });

  if (!loading && items.length === 0) return null;

  return (
    <section aria-label={title} className="mt-6">
      <div className="mb-3">
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[11px] text-slate-500">{subtitle}</p>}
      </div>
      {loading ? (
        <div className={styles.gridCompact} role="status" aria-label="Loading more products">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="aspect-[3/4] animate-pulse rounded-lg border border-neutral-200 bg-white" />
          ))}
        </div>
      ) : (
        <>
          <ProductGrid products={items} compact />
          {loadingMore && (
            <div className="mt-4" role="status" aria-live="polite" aria-label="Loading more products">
              <div className={styles.gridCompact}>
                {Array.from({ length: 4 }, (_, index) => (
                  <div key={index} className="aspect-[3/4] animate-pulse rounded-lg border border-neutral-200 bg-white" />
                ))}
              </div>
              <p className="mt-2 text-center text-xs text-neutral-500">Loading more products…</p>
            </div>
          )}
          <div ref={sentinelRef} data-testid="product-feed-infinite-scroll-sentinel" className="h-4 w-full" aria-hidden="true" />
        </>
      )}
    </section>
  );
}
