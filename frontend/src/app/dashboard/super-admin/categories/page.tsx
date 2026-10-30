'use client';

import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import CategoryManager from '@/components/super-admin/CategoryManager';

export default function CategoriesAdminPage() {
  return <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><DashboardLayout><CategoryManager /></DashboardLayout></ProtectedRoute>;
}
