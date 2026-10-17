'use client';

import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { hydrateCart } from '@/store/cartSlice';

/** Restore the device basket after hydration, keeping SSR/client markup equal. */
export default function CartSession() {
  const dispatch = useDispatch();
  useEffect(() => {
    dispatch(hydrateCart());
    const syncCart = (event: StorageEvent) => {
      if (event.key === null || event.key === 'wmpc_cart_v1') dispatch(hydrateCart());
    };
    window.addEventListener('storage', syncCart);
    return () => window.removeEventListener('storage', syncCart);
  }, [dispatch]);
  return null;
}
