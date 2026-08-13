'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import WishlistList from '@/components/wishlist/WishlistList';
import WishlistLists from '@/components/wishlist/WishlistLists';

export default function WishlistPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <h1 className="text-2xl font-bold text-gray-900">My wishlist</h1>
          {/* Seasonal / named lists (§47) — Christmas wishlist, sharing, price drops. */}
          <WishlistLists />
          <WishlistList />
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
