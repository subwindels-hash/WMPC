'use client';

import { useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function WishlistButton({ productId, initial = false, onChanged }: { productId: number; initial?: boolean; onChanged?: () => void }) {
  const [inWishlist, setInWishlist] = useState(initial);

  async function toggle() {
    try {
      if (inWishlist) {
        await api.delete(`/wishlist/${productId}`);
        setInWishlist(false);
        toast.success('Removed from wishlist');
      } else {
        await api.post('/wishlist', { productId });
        setInWishlist(true);
        toast.success('Added to wishlist ❤️');
      }
      onChanged?.();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Wishlist update failed');
    }
  }

  return (
    <button
      onClick={toggle}
      className={`px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
        inWishlist
          ? 'bg-rose-50 border-rose-200 text-rose-600'
          : 'bg-white border-gray-300 text-gray-600 hover:border-rose-300 hover:text-rose-500'
      }`}
    >
      {inWishlist ? '❤️ In wishlist' : '🤍 Add to wishlist'}
    </button>
  );
}
