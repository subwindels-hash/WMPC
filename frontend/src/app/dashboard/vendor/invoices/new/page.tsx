'use client';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { InvoiceFormClient } from '@/components/vendor/InvoiceFormClient';

export default function NewInvoicePage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <InvoiceFormClient />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
