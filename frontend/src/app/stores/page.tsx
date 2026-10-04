'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';

// Customer Marketplace Experience §8 (vendor discovery) and §9 (nearby).
// Backed by GET /vendors, which reads the existing VendorProfile, Review
// and VendorDefaultLocation tables — no separate vendor registry.

interface VendorCard {
  vendorId: number;
  name: string;
  description: string | null;
  sells: string;
  logoUrl: string | null;
  vendorType: string;
  isVerified: boolean;
  isFeatured: boolean;
  rating: number | null;
  reviewCount: number;
  productCount: number;
  deliversWorldwide: boolean;
}

const SORTS = [
  { value: 'RATING', label: 'Highest rated' },
  { value: 'REVIEWS', label: 'Most reviewed' },
  { value: 'NEWEST', label: 'Newest' },
  { value: 'NAME', label: 'Name (A–Z)' },
];

export default function VendorDirectoryPage() {
  const [vendors, setVendors] = useState<VendorCard[]>([]);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('RATING');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/vendors', { params: { q: q || undefined, sort, verifiedOnly: verifiedOnly || undefined } });
      setVendors(response.data.data?.vendors ?? []);
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'Could not load vendors');
    } finally {
      setLoading(false);
    }
  }, [q, sort, verifiedOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-10" data-testid="vendor-directory">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Vendors</p>
        <h1 className="mt-1 text-3xl font-bold">Browse WMPC vendors</h1>
        <p className="mt-2 text-sm text-gray-600">Independent stores, real ratings, verified businesses.</p>
      </header>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4">
        <label className="flex-1 text-sm font-medium">
          Search vendors
          <input
            aria-label="Search vendors"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Store name or what they sell"
            className="mt-1 block w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="text-sm font-medium">
          Sort by
          <select
            aria-label="Sort by"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="mt-1 block rounded-lg border px-3 py-2"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input
            type="checkbox"
            aria-label="Verified vendors only"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
          />
          Verified only
        </label>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading vendors…</p>
      ) : vendors.length === 0 ? (
        <p className="rounded-lg bg-gray-50 p-6 text-sm text-gray-500">No vendors matched your search.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vendors.map((vendor) => (
            <Link
              key={vendor.vendorId}
              href={`/stores/${vendor.vendorId}`}
              className="rounded-xl border bg-white p-5 transition hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                {vendor.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={vendor.logoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-100 font-bold text-primary-700">
                    {vendor.name.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{vendor.name}</h2>
                  <p className="truncate text-xs text-gray-500">{vendor.sells}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {vendor.isFeatured && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800">Promoted</span>}
                {vendor.isVerified && <span className="rounded-full bg-green-100 px-2 py-0.5 font-medium text-green-800">Verified</span>}
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-gray-700">{vendor.productCount} products</span>
                {vendor.deliversWorldwide && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-blue-800">Ships widely</span>}
              </div>

              <p className="mt-3 text-sm text-gray-600 line-clamp-2">{vendor.description || 'No description yet.'}</p>

              <p className="mt-3 text-sm font-medium">
                {vendor.rating === null ? (
                  <span className="text-gray-400">No reviews yet</span>
                ) : (
                  <>
                    ★ {vendor.rating.toFixed(1)}{' '}
                    <span className="font-normal text-gray-500">({vendor.reviewCount} reviews)</span>
                  </>
                )}
              </p>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
