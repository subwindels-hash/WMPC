'use client';

import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchWishlist, removeFromWishlist } from '@/store/session3Slices';
import { useEffect } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import ProductActions from '@/components/products/ProductActions';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import { formatNaira } from '@/lib/constants';
import SmartImage from '@/components/ui/SmartImage';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function WishlistList() {
  const dispatch = useDispatch();
  const { items, loading } = useSelector((state: RootState) => state.wishlist);

  useEffect(() => {
    dispatch(fetchWishlist() as never);
  }, [dispatch]);

  if (loading && items.length === 0) return <div className="text-center py-16 text-gray-500">Loading wishlist…</div>;

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="text-5xl mb-4">❤️</div>
        <p className="text-gray-500 mb-4">Your wishlist is empty.</p>
        <Link href="/products"><Button>Browse products</Button></Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {items.map((item: any) => {
        const product = item.product;
        const image = product?.images?.images?.[0];
        return (
          <div key={item.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <Link href={`/products/${product.id}`}>
              <div className="aspect-square bg-gray-100">
                {image ? (
                  <SmartImage src={image} alt={product.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-4xl">🛍️</div>
                )}
              </div>
            </Link>
            <div className="p-3">
              <Link href={`/products/${product.id}`} className="text-sm font-medium text-gray-900 line-clamp-1 hover:text-primary-700">
                {product.name}
              </Link>
              <div className="mt-1 flex items-center justify-between">
                <span className="font-semibold text-primary-700">{formatNaira(Number(product.price))}</span>
                <button
                  onClick={() => dispatch(removeFromWishlist(product.id) as never)}
                  className="text-xs text-rose-500 hover:text-rose-700"
                >
                  Remove
                </button>
              </div>
              {item.saved_price && Number(product.price) < Number(item.saved_price) && (
                <p className="mt-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  📉 Dropped from {formatNaira(Number(item.saved_price))}
                </p>
              )}
              {Number(product.stock) <= 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void api
                      .post('/wishlist/alerts', { productId: product.id, notifyOnRestock: !item.notify_on_restock })
                      .then(() => {
                        toast.success(item.notify_on_restock ? 'Restock alert off' : 'Back-in-stock alert enabled!');
                        dispatch(fetchWishlist() as never);
                      })
                      .catch(() => toast.error('Could not update restock alert'));
                  }}
                  className="mt-1.5 w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                >
                  {item.notify_on_restock ? '🔔 Restock Alert On' : '🔔 Notify When In Stock'}
                </button>
              )}
              <ProductReactionButtons product={product} className="mt-2" />
              <div className="mt-2">
                <ProductActions product={product} layout="card" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
