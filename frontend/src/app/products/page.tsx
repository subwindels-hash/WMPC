'use client';
import { Suspense } from 'react';
import ProductCatalog from '@/components/marketplace/ProductCatalog';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';

export default function ProductsPage() {
  return <PublicFeaturePage path="/products" title="Shop all products" description="Source published products, compare suppliers and plan your next purchase."><Suspense fallback={<p role="status">Loading product catalog…</p>}><ProductCatalog /></Suspense></PublicFeaturePage>;
}
