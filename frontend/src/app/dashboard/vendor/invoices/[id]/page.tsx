'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import {
  getVendorInvoice,
  issueVendorInvoice,
  sendVendorInvoice,
  cancelVendorInvoice,
  refundVendorInvoice,
  vendorInvoicePdfUrl,
  invoiceStatusLabels,
  invoiceStatusClass,
  formatMoney,
  formatDate,
  type Invoice,
} from '@/lib/invoices';

export default function VendorInvoiceDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <InvoiceDetail id={Number(params?.id)} />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function InvoiceDetail({ id }: { id: number }) {
  const router = useRouter();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [busy, setBusy] = useState(false);
  // What the last (re)send actually delivered, as reported by the API.
  const [delivery, setDelivery] = useState<{ inApp: boolean; emailed: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const inv = await getVendorInvoice(id);
      setInvoice(inv);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function doIssue() {
    setBusy(true);
    setError('');
    try {
      const result = await issueVendorInvoice(id);
      setInvoice(result.invoice);
      setAccessToken(result.accessToken);
      setDelivery((result as { delivery?: { inApp: boolean; emailed: boolean } }).delivery ?? null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Re-send an invoice the customer says they never received. The API rotates
  // the secure link, so the previous link stops working.
  async function doResend() {
    setBusy(true);
    setError('');
    try {
      const result = await sendVendorInvoice(id);
      setInvoice(result.invoice);
      setAccessToken(result.accessToken);
      setDelivery(result.delivery ?? null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // Records a refund that was already issued at the payment provider. The API
  // flips PAID -> REFUNDED and cancels/reverses the vendor receivable, so it is
  // never a one-click accident: the operator must type the reason.
  async function doRefund() {
    const reason = typeof window !== 'undefined'
      ? window.prompt('Why was this invoice refunded at the payment provider? (recorded in the audit trail)')
      : null;
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError('');
    try {
      const result = await refundVendorInvoice(id, { reason: reason.trim() });
      setInvoice(result.invoice);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function doCancel() {
    setBusy(true);
    try {
      const inv = await cancelVendorInvoice(id);
      setInvoice(inv);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="p-6 max-w-4xl mx-auto text-gray-400">Loading invoice…</div>;
  if (error) return <div className="p-6 max-w-4xl mx-auto"><div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div><Link href="/dashboard/vendor/invoices" className="mt-3 inline-block text-sm text-indigo-600 hover:underline">← Back</Link></div>;
  if (!invoice) return null;

  const isDraft = invoice.status === 'DRAFT';
  const link = accessToken ? `${typeof window !== 'undefined' ? window.location.origin : ''}/invoice/${accessToken}` : '';

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <Link href="/dashboard/vendor/invoices" className="text-sm text-indigo-600 hover:underline">← Back to invoices</Link>
      <div className="mt-1 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{invoice.invoice_number}</h1>
          <p className="text-sm text-gray-500">{invoice.vendor_business_name}</p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${invoiceStatusClass(invoice.status)}`}>
          {invoiceStatusLabels[invoice.status] ?? invoice.status}
        </span>
      </div>

      {error && <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {/* Actions */}
      <div className="mt-5 flex flex-wrap gap-2">
        {isDraft && (
          <>
            <button onClick={doIssue} disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">Issue & send</button>
            <Link href={`/dashboard/vendor/invoices/${id}/edit`} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Edit</Link>
            <button onClick={doCancel} disabled={busy} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">Cancel invoice</button>
          </>
        )}
        {!isDraft && invoice.status !== 'CANCELLED' && invoice.status !== 'PAID' && (
          <button onClick={doResend} disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
            {busy ? 'Sending…' : 'Resend to customer'}
          </button>
        )}
        <a href={vendorInvoicePdfUrl(id)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Download PDF</a>
        {invoice.status !== 'DRAFT' && (
          <button onClick={doCancel} disabled={busy || invoice.status === 'PAID' || invoice.status === 'PARTIALLY_PAID'} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50">Cancel</button>
        )}
        {invoice.status === 'PAID' && (
          <button onClick={doRefund} disabled={busy} className="rounded-lg border border-amber-300 px-4 py-2 text-sm font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50">
            {busy ? 'Recording…' : 'Record refund'}
          </button>
        )}
      </div>

      {/* Secure link */}
      {accessToken && (
        <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-4">
          <p className="text-xs font-semibold uppercase text-gray-500">Secure payment link</p>
          <p className="mt-1 break-all text-sm text-indigo-600">{link}</p>
          {delivery && (
            <p className="mt-2 text-xs text-gray-600">
              {delivery.emailed ? 'Emailed to the customer.' : 'Email could not be sent — share the link above.'}
              {delivery.inApp && ' An in-app copy was also delivered.'}
            </p>
          )}
        </div>
      )}

      {/* Parties */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-gray-200 p-4">
          <p className="text-xs font-semibold uppercase text-gray-500">From</p>
          <p className="mt-1 font-medium text-gray-900">{invoice.vendor_business_name}</p>
          {invoice.vendor_contact && <p className="text-sm text-gray-600">{invoice.vendor_contact}</p>}
        </div>
        <div className="rounded-lg border border-gray-200 p-4">
          <p className="text-xs font-semibold uppercase text-gray-500">Bill to</p>
          <p className="mt-1 font-medium text-gray-900">{invoice.customer_name}</p>
          <p className="text-sm text-gray-600">{invoice.customer_email}</p>
          {invoice.customer_phone && <p className="text-sm text-gray-600">{invoice.customer_phone}</p>}
        </div>
      </div>

      {/* Meta */}
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Meta label="Issue date" value={formatDate(invoice.issue_date)} />
        <Meta label="Due date" value={formatDate(invoice.due_date)} />
        <Meta label="Currency" value={invoice.currency} />
        <Meta label="Terms" value={invoice.payment_terms ?? '—'} />
      </div>

      {/* Items */}
      <div className="mt-6 overflow-hidden rounded-lg border border-gray-200">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Description</th>
              <th className="px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500">Qty</th>
              <th className="px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500">Unit price</th>
              <th className="px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {(invoice.items ?? []).map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-2 text-sm">{item.description}{item.tax_rate > 0 && <span className="ml-1 text-xs text-gray-400">@{item.tax_rate}%</span>}</td>
                <td className="px-4 py-2 text-right text-sm">{item.quantity}</td>
                <td className="px-4 py-2 text-right text-sm">{formatMoney(item.unit_price, invoice.currency)}</td>
                <td className="px-4 py-2 text-right text-sm font-medium">{formatMoney(item.amount, invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
        <Row label="Subtotal" value={formatMoney(invoice.subtotal, invoice.currency)} />
        <Row label="Discount" value={`-${formatMoney(invoice.discount_amount, invoice.currency)}`} />
        <Row label="Tax" value={formatMoney(invoice.tax_amount, invoice.currency)} />
        <Row label="Fee" value={formatMoney(invoice.fee_amount, invoice.currency)} />
        <div className="flex justify-between border-t border-gray-200 pt-1 text-base"><span className="font-semibold">Total</span><span className="font-bold">{formatMoney(invoice.total_amount, invoice.currency)}</span></div>
        <div className="flex justify-between text-emerald-600"><span>Paid</span><span>{formatMoney(invoice.amount_paid, invoice.currency)}</span></div>
        <div className="flex justify-between text-red-600"><span>Balance</span><span>{formatMoney(invoice.balance_amount, invoice.currency)}</span></div>
      </div>

      {/* Notes */}
      {invoice.notes && <div className="mt-6 rounded-lg border border-gray-200 p-4"><p className="text-xs font-semibold uppercase text-gray-500">Notes</p><p className="mt-1 text-sm text-gray-600">{invoice.notes}</p></div>}

      {/* Payments */}
      {(invoice.payments ?? []).length > 0 && (
        <div className="mt-6 rounded-lg border border-gray-200 p-4">
          <p className="text-xs font-semibold uppercase text-gray-500">Payment history</p>
          <table className="mt-2 min-w-full divide-y divide-gray-100">
            <thead><tr><th className="px-2 py-1 text-left text-xs font-semibold uppercase text-gray-500">Gateway</th><th className="px-2 py-1 text-right text-xs font-semibold uppercase text-gray-500">Amount</th><th className="px-2 py-1 text-left text-xs font-semibold uppercase text-gray-500">Reference</th><th className="px-2 py-1 text-left text-xs font-semibold uppercase text-gray-500">Date</th></tr></thead>
            <tbody>
              {(invoice.payments ?? []).map((payment) => (
                <tr key={payment.id} className="border-t border-gray-100">
                  <td className="px-2 py-1 text-sm capitalize">{payment.gateway}</td>
                  <td className="px-2 py-1 text-right text-sm">{formatMoney(payment.amount, payment.currency)}</td>
                  <td className="px-2 py-1 text-sm text-gray-500">{payment.gateway_reference}</td>
                  <td className="px-2 py-1 text-sm text-gray-500">{formatDate(payment.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs font-semibold uppercase text-gray-500">{label}</p><p className="text-sm text-gray-900">{value}</p></div>;
}
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-gray-600"><span>{label}</span><span>{value}</span></div>;
}
