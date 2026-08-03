'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchProductDetail, fetchProductReviews } from '@/store/session3Slices';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import WishlistButton from '@/components/wishlist/WishlistButton';
import ReviewList from '@/components/reviews/ReviewList';
import Button from '@/components/ui/Button';
import { formatNaira } from '@/lib/constants';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function ProductDetailPage() {
  const params = useParams();
  const productId = Number(params.id);
  const dispatch = useDispatch();
  const { detail } = useSelector((state: RootState) => state.products);
  const { reviews } = useSelector((state: RootState) => state.reviews);

  useEffect(() => {
    dispatch(fetchProductDetail(productId) as never);
    dispatch(fetchProductReviews(productId) as never);
  }, [dispatch, productId]);

  if (!detail) return <ProtectedRoute><DashboardLayout><div className="text-center py-16 text-gray-500">Loading product…</div></DashboardLayout></ProtectedRoute>;
  const product = detail;

  const image = (product.images as { images?: string[] } | null)?.images?.[0];

  async function buyNow() {
    try {
      const res = await api.post('/orders', {
        vendorId: product.vendor_id,
        items: [{ productId: product.id, productName: product.name, quantity: 1, unitPrice: Number(product.price) }],
        paymentMethod: 'WALLET',
      });
      toast.success(`Order placed: ${res.data.data.order_number} 🎉`);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Order failed');
    }
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="grid lg:grid-cols-2 gap-8">
          {/* Gallery */}
          <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="aspect-square bg-gray-100">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-6xl">🛍️</div>
              )}
            </div>
          </div>

          {/* Details */}
          <div className="space-y-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{product.name}</h1>
              <p className="text-sm text-gray-500">{detail.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-3xl font-bold text-primary-700">{formatNaira(Number(product.price))}</span>
              <span className="text-sm text-gray-500">⭐ {product.average_rating} ({product.rating_count} reviews)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${product.stock > 0 ? 'bg-green-100 text-green-700' : 'bg-rose-100 text-rose-700'}`}>
                {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
              </span>
              {product.tags.map((tag: string) => (
                <span key={tag} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs">#{tag}</span>
              ))}
            </div>
            <p className="text-gray-700">{product.description || 'No description provided.'}</p>

            <div className="flex gap-3">
              <Button onClick={buyNow} disabled={product.stock === 0}>Buy now · {formatNaira(Number(product.price))}</Button>
              <WishlistButton productId={product.id} />
            </div>
          </div>
        </div>

        {/* Reviews */}
        <div className="mt-10">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Ratings & reviews</h2>
          <ReviewList productId={productId} reviews={reviews} onChanged={() => dispatch(fetchProductReviews(productId) as never)} />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
