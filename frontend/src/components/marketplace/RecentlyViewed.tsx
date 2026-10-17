'use client';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import type { Product } from '@/types/product.types';
import api from '@/lib/api';
import ProductGrid from '@/components/products/ProductGrid';

export default function RecentlyViewed() {
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [items, setItems] = useState<Product[]>([]);
  useEffect(() => {
    let cancelled = false;
    setItems([]);
    if (!userId) return;
    api.get('/storefront/recently-viewed', { params: { limit: 6 } }).then(res => { if (!cancelled) setItems(Array.isArray(res.data?.data) ? res.data.data : []); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [userId]);
  if (!userId || !items.length) return null;
  return <section aria-label="Recently viewed products"><h2 className="mb-4 text-lg font-bold">Recently viewed</h2><ProductGrid products={items} /></section>;
}
