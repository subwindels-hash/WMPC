'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import api from '@/lib/api';
import { addToCart } from '@/store/cartSlice';
import {
  clearCompareProducts,
  getCompareIds,
  removeCompareProduct,
  setCompareProducts,
  subscribeCompare,
} from '@/lib/compareStore';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import SmartImage from '@/components/ui/SmartImage';
import Button from '@/components/ui/Button';
import toast from 'react-hot-toast';

export default function CompareTray() {
  const dispatch = useDispatch();
  const [ids, setIds] = useState<number[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [openModal, setOpenModal] = useState(false);
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const rawParam = new URLSearchParams(window.location.search).get('compare');
      if (rawParam) {
        const parsedIds = rawParam
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isSafeInteger(n) && n > 0);
        if (parsedIds.length > 0) {
          setCompareProducts(parsedIds);
          if (parsedIds.length >= 2) setOpenModal(true);
        }
      }
    }
    const sync = () => setIds(getCompareIds());
    sync();
    return subscribeCompare(sync);
  }, []);

  useEffect(() => {
    if (ids.length === 0) {
      setItems([]);
      setOpenModal(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .get('/products/compare', { params: { ids: ids.join(',') } })
      .then((res) => {
        if (!cancelled) setItems(Array.isArray(res.data?.data) ? res.data.data : []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ids]);

  const attributeKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of items) {
      for (const k of Object.keys(item.attributes || {})) keys.add(k);
    }
    return Array.from(keys);
  }, [items]);

  if (ids.length === 0) return null;

  const rowDiffers = (values: Array<string | number | boolean | null | undefined>) => {
    const normalized = values.map((v) => String(v ?? '—').trim().toLowerCase());
    return new Set(normalized).size > 1;
  };

  function handleAddToCart(p: any) {
    dispatch(
      addToCart({
        productId: p.id,
        vendorId: p.vendor?.id ?? 0,
        vendorName: p.vendor?.name || 'Marketplace Seller',
        name: p.name,
        slug: p.slug,
        price: Number(p.price),
        image: p.images?.[0],
        maxStock: p.stock > 0 ? p.stock : undefined,
        quantity: 1,
        currency: p.currency || 'NGN',
      }),
    );
    toast.success(`Added "${p.name}" to cart`);
  }

  const comparisonRows: Array<{ label: string; values: string[] }> = [
    {
      label: 'Rating',
      values: items.map((p) => (p.ratingCount > 0 ? `★ ${p.averageRating.toFixed(1)} (${p.ratingCount})` : 'No reviews yet')),
    },
    {
      label: 'Availability',
      values: items.map((p) => (p.inStock ? `In stock (${p.stock})` : 'Out of stock')),
    },
    {
      label: 'Seller',
      values: items.map((p) => `${p.vendor?.name || 'Seller'}${p.vendor?.isVerified ? ' ✓ Verified' : ''}`),
    },
    {
      label: 'Brand',
      values: items.map((p) => p.brand?.name || '—'),
    },
    {
      label: 'Department',
      values: items.map((p) => p.category?.name || p.productType || '—'),
    },
    {
      label: 'SKU',
      values: items.map((p) => p.sku || '—'),
    },
    {
      label: 'Variations',
      values: items.map((p) => (p.variationCount > 0 ? `${p.variationCount} options` : 'Standard')),
    },
    ...attributeKeys.map((key) => ({
      label: key,
      values: items.map((p) => p.attributes?.[key] || '—'),
    })),
  ].filter((row) => !onlyDifferences || rowDiffers(row.values));

  return (
    <>
      {/* Sticky Bottom Compare Bar */}
      <div
        role="region"
        aria-label="Product comparison tray"
        className="fixed bottom-4 left-1/2 z-40 w-[min(95vw,760px)] -translate-x-1/2 rounded-2xl border border-slate-300 bg-white/95 px-4 py-3 shadow-2xl backdrop-blur print:hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-extrabold text-slate-900">
              Compare ({ids.length}/4)
            </span>
            {items.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 text-xs"
              >
                <span className="max-w-[110px] truncate font-medium text-gray-800">{p.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${p.name} from comparison`}
                  onClick={() => removeCompareProduct(p.id)}
                  className="text-gray-400 hover:text-rose-600"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => setOpenModal(true)}
              disabled={ids.length < 2 || loading}
            >
              {ids.length < 2 ? 'Select 1 more' : 'Compare Side-by-Side'}
            </Button>
            <button
              type="button"
              onClick={() => clearCompareProducts()}
              className="text-xs font-semibold text-gray-500 hover:text-gray-900 underline"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Modal */}
      {openModal && items.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Side-by-side product comparison"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-5xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-gray-900">Side-by-Side Product Comparison</h2>
                <p className="text-xs text-gray-500">Comparing {items.length} WMPC listings across price, seller trust, stock and specs</p>
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={onlyDifferences}
                    onChange={(e) => setOnlyDifferences(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Highlight differences only
                </label>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window === 'undefined') return;
                    const url = new URL(window.location.href);
                    url.searchParams.set('compare', ids.join(','));
                    void navigator.clipboard?.writeText(url.toString());
                    toast.success('Comparison share link copied!');
                  }}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  🔗 Share Link
                </button>
                <Button variant="secondary" onClick={() => setOpenModal(false)}>
                  Close ✕
                </Button>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="w-40 py-3 pr-3 text-left text-xs font-bold uppercase text-gray-500">Feature</th>
                    {items.map((p) => (
                      <th key={p.id} className="py-3 px-3 text-left align-top">
                        <div className="space-y-2">
                          <div className="relative h-32 w-full overflow-hidden rounded-xl bg-gray-100">
                            {p.images?.[0] ? (
                              <SmartImage src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full items-center justify-center text-2xl">🛍️</div>
                            )}
                          </div>
                          <Link
                            href={`/products/${p.id}`}
                            onClick={() => setOpenModal(false)}
                            className="block font-bold text-gray-900 hover:text-orange-700 line-clamp-2"
                          >
                            {p.name}
                          </Link>
                          <div className="text-base font-extrabold text-orange-800">
                            <LocalizedPrice amount={p.price} currency={p.currency} />
                          </div>
                          <div className="flex gap-1.5">
                            <Button
                              onClick={() => handleAddToCart(p)}
                              disabled={!p.inStock}
                            >
                              {p.inStock ? 'Add to Cart' : 'Out of Stock'}
                            </Button>
                            <button
                              type="button"
                              onClick={() => removeCompareProduct(p.id)}
                              className="rounded-lg border border-gray-300 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-100"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map((row) => (
                    <tr key={row.label} className="border-b border-gray-100">
                      <td className="py-2.5 pr-3 font-semibold text-gray-700">{row.label}</td>
                      {row.values.map((val, idx) => (
                        <td key={idx} className="py-2.5 px-3 text-xs text-gray-800">
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
