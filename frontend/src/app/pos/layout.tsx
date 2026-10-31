'use client';
import type { ReactNode } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';

/** POS terminal surface — cashiers, vendors and platform admins only.
 *  Fullscreen (no dashboard chrome): built for touch checkout lanes. */
export default function PosLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute allowedRoles={['CASHIER', 'VENDOR', 'SUPER_ADMIN', 'ADMIN']} redirectTo="/portal">
      {children}
    </ProtectedRoute>
  );
}
