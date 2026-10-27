'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  getInvoiceByToken,
  payCustomerInvoice,
  publicInvoicePdfUrl,
  invoiceStatusLabels,
  invoiceStatusClass,
  formatMoney,
  formatDate,
  type Invoice,
} from '@/lib/invoices';

export default function PublicInvoicePage() {
  const params = useParams<{ token: string }>();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [gateway, setGateway] = useState('PAYSTACK');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    getInvoiceByToken(params.token)
      .then(setInvoice)
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, [params.token]);

  async function pay() {
    if (!invoice) return;
    setPaying(true);
    setError('');
    try {
      const result = await payCustomerInvoice(invoice.id, gateway);
      if (result.authorizationUrl) {
        window.location.href = result.authorizationUrl;
      } else {
        setError('Payment could not be initialized.');
      }
    } catch (err) {
      const message = (err as Error).message;
      if (message.includes('401') || message.toLowerCase().includes('authentication') || message.toLowerCase().includes('unauthorized')) {
        setError('Please log in to pay this invoice.');
      } else {
        setError(message);
      }
    } finally {
      setPaying(false);
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-400">Loading invoice…</div>;
  if (error && !invoice) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
      <div className="max-w-md w-full rounded-lg border border-red-200 bg-white p-6 text-center">
        <h1 className="text-lg font-semibold text-gray-900">Invoice unavailable</h1>
        <p className="mt-2 text-sm text-red-600">{error}</p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">Go to WMPC</Link>
      </div>
    </div>
  );
  if (!invoice) return null;

  const balance = invoice.balance_amount;
  const canPay = balance > 0 && invoice.status !== 'CANCELLED';

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="rounded-lg bg-white shadow-sm border border-gray-200 p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">WMPC Invoice</p>
              <h1 className="text-2xl font-bold text-gray-900 mt-1">{invoice.invoice_number}</h1>
              <p className="text-sm text-gray-500">{invoice.vendor_business_name}</p>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${invoiceStatusClass(invoice.status)}`}>{invoiceStatusLabels[invoice.status] ?? invoice.status}</span>
          </div>

          {error && <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

          {canPay && (
            <div className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
              <p className="text-sm text-indigo-700">Outstanding balance: <strong>{formatMoney(balance, invoice.currency)}</strong></p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <select className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm" value={gateway} onChange={(e) => setGateway(e.target.value)}>
                  <option value="PAYSTACK">Paystack</option>
                  <option value="FLUTTERWAVE">Flutterwave</option>
                </select>
                <button onClick={pay} disabled={paying} className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50">
                  {paying ? 'Redirecting…' : `Pay ${formatMoney(balance, invoice.currency)}`}
                </button>
                <a href={publicInvoicePdfUrl(params.token)} className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Download PDF</a>
              </div>
              {/* Paying an invoice settles a real receivable, so it needs an
                  authenticated payer: the signed-in account's email must match
                  the address this invoice was issued to. The secure link itself
                  only grants READ access (and the PDF). */}
              <p className="mt-3 text-xs text-indigo-700">
                Payments are made from a WMPC account registered to <strong>{invoice.customer_email}</strong>.{' '}
                <Link href="/login" className="font-semibold underline">Sign in</Link> with that address, then return to this link to pay.
              </p>
            </div>
          )}

          {!canPay && invoice.status === 'PAID' && (
            <div className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">This invoice is fully paid. Thank you!</div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <Meta label="Issue date" value={formatDate(invoice.issue_date)} />
            <Meta label="Due date" value={formatDate(invoice.due_date)} />
            <Meta label="Currency" value={invoice.currency} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-gray-200 p-3"><p className="text-xs font-semibold uppercase text-gray-500">Billed to</p><p className="mt-1 font-medium text-gray-900">{invoice.customer_name}</p><p className="text-sm text-gray-600">{invoice.customer_email}</p></div>
            <div className="rounded-lg border border-gray-200 p-3"><p className="text-xs font-semibold uppercase text-gray-500">From</p><p className="mt-1 font-medium text-gray-900">{invoice.vendor_business_name}</p></div>
          </div>

          <div className="mt-6 overflow-hidden rounded-lg border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50"><tr>
                <th className="px-4 py-2 text-left text-xs font-semibold uppercase text-gray-500">Description</th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500">Qty</th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500">Unit price</th>
                <th className="px-4 py-2 text-right text-xs font-semibold uppercase text-gray-500">Amount</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {(invoice.items ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-2 text-sm">{item.description}</td>
                    <td className="px-4 py-2 text-right text-sm">{item.quantity}</td>
                    <td className="px-4 py-2 text-right text-sm">{formatMoney(item.unit_price, invoice.currency)}</td>
                    <td className="px-4 py-2 text-right text-sm font-medium">{formatMoney(item.amount, invoice.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
            <Row label="Subtotal" value={formatMoney(invoice.subtotal, invoice.currency)} />
            <Row label="Tax" value={formatMoney(invoice.tax_amount, invoice.currency)} />
            <div className="flex justify-between border-t border-gray-200 pt-1 text-base"><span className="font-semibold">Total</span><span className="font-bold">{formatMoney(invoice.total_amount, invoice.currency)}</span></div>
            <div className="flex justify-between text-emerald-600"><span>Paid</span><span>{formatMoney(invoice.amount_paid, invoice.currency)}</span></div>
            <div className="flex justify-between text-red-600"><span>Balance</span><span>{formatMoney(invoice.balance_amount, invoice.currency)}</span></div>
          </div>

          {invoice.notes && <div className="mt-6 rounded-lg border border-gray-200 p-4"><p className="text-xs font-semibold uppercase text-gray-500">Notes</p><p className="mt-1 text-sm text-gray-600">{invoice.notes}</p></div>}

          {(invoice.payments ?? []).length > 0 && (
            <div className="mt-6 rounded-lg border border-gray-200 p-4">
              <p className="text-xs font-semibold uppercase text-gray-500">Payment history</p>
              <table className="mt-2 min-w-full divide-y divide-gray-100">
                <thead><tr><th className="px-2 py-1 text-left text-xs font-semibold uppercase text-gray-500">Gateway</th><th className="px-2 py-1 text-right text-xs font-semibold uppercase text-gray-500">Amount</th><th className="px-2 py-1 text-left text-xs font-semibold uppercase text-gray-500">Reference</th><th className="px-2 py-1 text-left text-xs font-semibold uppercase text-gray-500">Date</th></tr></thead>
                <tbody>{(invoice.payments ?? []).map((payment) => (
                  <tr key={payment.id} className="border-t border-gray-100">
                    <td className="px-2 py-1 text-sm capitalize">{payment.gateway}</td>
                    <td className="px-2 py-1 text-right text-sm">{formatMoney(payment.amount, payment.currency)}</td>
                    <td className="px-2 py-1 text-sm text-gray-500">{payment.gateway_reference}</td>
                    <td className="px-2 py-1 text-sm text-gray-500">{formatDate(payment.created_at)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}

          <p className="mt-8 text-center text-xs text-gray-400">Powered by WMPC · Secure invoice link</p>
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs font-semibold uppercase text-gray-500">{label}</p><p className="text-sm text-gray-900">{value}</p></div>;
}
function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-gray-600"><span>{label}</span><span>{value}</span></div>;
}
