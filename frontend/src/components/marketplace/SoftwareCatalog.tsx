'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import ProductCatalog from './ProductCatalog';

/** Root slug of the "Digital Products & Software" department. Slugs are stable
 * across environments (seeded by slug); numeric category ids are not, so the
 * catalog resolves the root once and pins the store to its whole tree. */
const SOFTWARE_ROOT_SLUG = 'digital-products';

/** The /software store: the full software department, DIGITAL deliverables only
 * (courses and subscriptions in the same tree are excluded from the store). */
export default function SoftwareCatalog() {
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setFailed(false);
    api.get('/products/categories', { signal: controller.signal })
      .then(res => {
        if (cancelled) return;
        const rows = res.data?.data;
        if (!Array.isArray(rows)) throw new Error('Invalid categories response');
        const root = rows.find((row: { id: number; slug: string }) => row.slug === SOFTWARE_ROOT_SLUG);
        if (!root) {
          setFailed(true);
          return;
        }
        setCategoryId(root.id);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [revision]);

  if (failed) {
    return (
      <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <p className="font-semibold">The software catalog could not be loaded.</p>
        <p className="mt-1">Retry below, or browse every product instead.</p>
        <div className="mt-3 flex gap-4">
          <button type="button" className="font-bold underline" onClick={() => setRevision(value => value + 1)}>Retry</button>
          <Link href="/products" className="font-bold underline">Shop all products</Link>
        </div>
      </div>
    );
  }

  if (categoryId === null) {
    return <p role="status" className="text-sm text-slate-500">Loading software catalog…</p>;
  }

  return <ProductCatalog defaultQuery={{ categoryId: String(categoryId), productType: 'DIGITAL' }} />;
}
