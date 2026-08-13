'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import Button from '@/components/ui/Button';
import { formatNaira } from '@/lib/constants';

/**
 * Seasonal / named wishlists (§47) — "🎁 My Christmas Wishlist".
 *
 * Lets a shopper create occasion lists, share them by link, and see
 * price drops on saved products. Backed by `/wishlist/lists*` and
 * `/wishlist/price-drops`.
 */

interface WishlistListItem {
  id: number;
  name: string;
  occasion: string | null;
  is_public: boolean;
  share_token: string | null;
  _count?: { items: number };
}

interface PriceDrop {
  productId: number;
  name: string;
  savedPrice: number;
  currentPrice: number;
  dropPct: number;
}

export default function WishlistLists() {
  const [lists, setLists] = useState<WishlistListItem[]>([]);
  const [drops, setDrops] = useState<PriceDrop[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [occasion, setOccasion] = useState('christmas');

  const load = useCallback(async () => {
    setLoading(true);
    const [listRes, dropRes] = await Promise.allSettled([
      api.get('/wishlist/lists/mine'),
      api.get('/wishlist/price-drops'),
    ]);
    if (listRes.status === 'fulfilled') setLists(listRes.value.data?.data ?? []);
    if (dropRes.status === 'fulfilled') setDrops(dropRes.value.data?.data?.drops ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await api.post('/wishlist/lists', { name: name.trim(), occasion: occasion.trim() || undefined });
      toast.success('Wishlist created');
      setName('');
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not create the wishlist');
    } finally {
      setCreating(false);
    }
  }

  async function toggleShare(list: WishlistListItem) {
    try {
      const res = await api.post(`/wishlist/lists/${list.id}/share`, { isPublic: !list.is_public });
      const url = res.data?.data?.shareUrl;
      if (url && typeof window !== 'undefined') {
        const absolute = `${window.location.origin}${url}`;
        await navigator.clipboard?.writeText(absolute).catch(() => undefined);
        toast.success('Share link copied to your clipboard');
      } else {
        toast.success('Sharing turned off');
      }
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not update sharing');
    }
  }

  async function remove(list: WishlistListItem) {
    if (!window.confirm(`Delete "${list.name}"? Saved products stay in your main wishlist.`)) return;
    try {
      await api.delete(`/wishlist/lists/${list.id}`);
      toast.success('Wishlist deleted');
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not delete the wishlist');
    }
  }

  return (
    <div className="space-y-5">
      {drops.length > 0 && (
        <section aria-label="Price drops" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <h2 className="text-sm font-bold text-emerald-900">🎉 Price drops on your saved products</h2>
          <ul className="mt-2 space-y-1.5">
            {drops.map((drop) => (
              <li key={drop.productId} className="flex flex-wrap items-center gap-2 text-xs text-emerald-900">
                <Link href={`/products/${drop.productId}`} className="font-semibold underline-offset-2 hover:underline">{drop.name}</Link>
                <span className="text-emerald-700">
                  {formatNaira(drop.currentPrice)} <span className="line-through opacity-60">{formatNaira(drop.savedPrice)}</span>
                </span>
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">-{drop.dropPct}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="My wishlists" className="rounded-xl border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-bold text-gray-900">My wishlists</h2>
        <p className="mt-0.5 text-xs text-gray-500">Group saved products by occasion and share the list with friends and family.</p>

        <form onSubmit={create} className="mt-3 flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="wishlist-name">Wishlist name</label>
          <input
            id="wishlist-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="🎁 My Christmas Wishlist"
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
          />
          <label className="sr-only" htmlFor="wishlist-occasion">Occasion</label>
          <select
            id="wishlist-occasion"
            value={occasion}
            onChange={(event) => setOccasion(event.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
          >
            {['christmas', 'birthday', 'wedding', 'general'].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <Button type="submit" isLoading={creating} size="sm">Create list</Button>
        </form>

        {loading ? (
          <div className="mt-4 space-y-2">{Array.from({ length: 2 }).map((_, index) => <div key={index} className="h-12 animate-pulse rounded-lg bg-gray-100" />)}</div>
        ) : lists.length === 0 ? (
          <p className="mt-4 rounded-lg bg-gray-50 py-8 text-center text-xs text-gray-500">
            No named lists yet. Create one above, or tap the heart on any Christmas product.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {lists.map((list) => (
              <li key={list.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-100 bg-gray-50/60 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-sm text-gray-900">{list.name}</strong>
                  <span className="text-[11px] text-gray-500">
                    {list._count?.items ?? 0} item{(list._count?.items ?? 0) === 1 ? '' : 's'}
                    {list.occasion ? ` · ${list.occasion}` : ''}
                    {list.is_public ? ' · shared' : ''}
                  </span>
                </span>
                {list.is_public && list.share_token && (
                  <Link href={`/wishlist/shared/${list.share_token}`} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-white">
                    View
                  </Link>
                )}
                <button onClick={() => toggleShare(list)} className="rounded-lg border border-primary-200 px-2.5 py-1.5 text-[11px] font-semibold text-primary-700 hover:bg-primary-50">
                  {list.is_public ? 'Stop sharing' : 'Share'}
                </button>
                <button onClick={() => remove(list)} className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50">
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
