'use client';
import type { ReactNode } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
export default function VendorProductsLayout({ children }: { children: ReactNode }) {
  return <ProtectedRoute allowedRoles={['VENDOR']}><DashboardLayout>{children}</DashboardLayout></ProtectedRoute>;
}
