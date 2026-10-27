'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import ProductActions from '@/components/products/ProductActions';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Public shared wishlist (§47). Readable by anyone holding the unguessable
 * share token — no sign-in required, so a shopper can send their Christmas
 * list to friends and family.
 */

interface SharedItem {
  id: number;
  product: {
    id: number;
    name: string;
    slug?: string;
    price: string;
    stock?: number;
    vendor_id?: number;
    display_price?: number | null;
    images?: { images?: string[] } | null;
    vendor?: { vendor_profile?: { business_name?: string; is_verified?: boolean } };
  };
}

interface SharedList {
  name: string;
  occasion: string | null;
  user?: { first_name?: string };
  items: SharedItem[];
}

export default function SharedWishlistPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [list, setList] = useState<SharedList | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api.get(`/wishlist/shared/${token}`)
      .then((res) => { if (!cancelled) { setList(res.data?.data ?? null); setState('ready'); } })
      .catch(() => { if (!cancelled) setState('missing'); });
    return () => { cancelled = true; };
  }, [token]);

  if (state === 'loading') {
    return (
      <main className="mx-auto max-w-4xl px-4 py-16" role="status" aria-label="Loading wishlist">
        <div className="h-8 w-64 animate-pulse rounded bg-gray-200" />
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-56 animate-pulse rounded-xl bg-gray-100" />)}
        </div>
      </main>
    );
  }

  if (state === 'missing' || !list) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-24 text-center">
        <span className="text-5xl" aria-hidden="true">🎁</span>
        <h1 className="mt-4 text-xl font-bold text-gray-900">This wishlist isn&apos;t available</h1>
        <p className="mt-2 text-sm text-gray-500">The link may have expired, or the owner stopped sharing it.</p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-[#c1121f] px-5 py-3 text-sm font-bold text-white hover:bg-[#9b0f1c]">
          Go to WMPC
        </Link>
      </main>
    );
  }

  const owner = list.user?.first_name;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <header className="text-center">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#c1121f]">
          {list.occasion === 'christmas' ? '🎄 Shared Christmas Wishlist' : 'Shared Wishlist'}
        </p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-gray-900 sm:text-3xl">{list.name}</h1>
        {owner && <p className="mt-1 text-sm text-gray-500">Shared by {owner}</p>}
        <p className="mt-1 text-xs text-gray-400">{list.items.length} item{list.items.length === 1 ? '' : 's'}</p>
      </header>

      {list.items.length === 0 ? (
        <p className="mt-12 rounded-xl bg-gray-50 py-16 text-center text-sm text-gray-500">
          There&apos;s nothing on this wishlist yet.
        </p>
      ) : (
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {list.items.map((item) => {
            const image = item.product.images?.images?.[0];
            return (
              <article key={item.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white transition hover:-translate-y-1 hover:shadow-lg">
                <Link href={`/products/${item.product.id}`} className="block">
                  <div className="aspect-square bg-gray-50">
                    {image ? (
                      <SmartImage src={image} alt="" className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-4xl" aria-hidden="true">🎁</div>
                    )}
                  </div>
                </Link>
                <div className="p-3">
                  <Link href={`/products/${item.product.id}`} className="line-clamp-2 text-xs font-semibold text-gray-900 hover:text-[#c1121f]">
                    {item.product.name}
                  </Link>
                  <p className="mt-1 truncate text-[10px] text-gray-400">
                    {item.product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}
                    {item.product.vendor?.vendor_profile?.is_verified ? ' ✓' : ''}
                  </p>
                  <p className="mt-1.5 text-sm font-black text-[#c1121f]">{formatNaira(Number(item.product.price))}</p>
                  <ProductReactionButtons product={item.product} className="mt-2" />
                  <div className="mt-2">
                    <ProductActions product={item.product} layout="card" buyNowLabel="Buy this gift" />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
