'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { InvoiceFormClient } from '@/components/vendor/InvoiceFormClient';
import { getVendorInvoice, type Invoice } from '@/lib/invoices';

export default function EditInvoicePage() {
  const params = useParams<{ id: string }>();
  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <EditForm id={Number(params?.id)} />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function EditForm({ id }: { id: number }) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getVendorInvoice(id).then(setInvoice).catch((err) => setError((err as Error).message));
  }, [id]);

  if (error) return <div className="p-6 max-w-4xl mx-auto"><div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div></div>;
  if (!invoice) return <div className="p-6 max-w-4xl mx-auto text-gray-400">Loading invoice…</div>;
  if (invoice.status !== 'DRAFT') return <div className="p-6 max-w-4xl mx-auto"><div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-700">Only draft invoices can be edited. Issue a credit note for corrections to issued invoices.</div></div>;

  return <InvoiceFormClient invoice={invoice} />;
}
