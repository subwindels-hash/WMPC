'use client';

import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import CategoryManager from '@/components/super-admin/CategoryManager';

/**
 * Super Admin → Categories: the management surface for the whole marketplace
 * catalogue (departments, subcategories and unlimited child categories), their
 * artwork, banners, ordering, activation state and SEO copy.
 */
export default function SuperAdminCategoriesPage() {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
      <DashboardLayout>
        <CategoryManager />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
