'use client';
import type { ReactNode } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';

export default function AdminRetailLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN']} redirectTo="/admin/login">
      {children}
    </ProtectedRoute>
  );
}
