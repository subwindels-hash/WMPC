'use client';
import { useState, useId } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createVendorInvoice, updateVendorInvoice, issueVendorInvoice, formatMoney, type CreateInvoicePayload, type Invoice } from '@/lib/invoices';

interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  tax_rate: number;
}

function computeTotals(items: LineItem[], discountAmount: number, taxAmount: number, feeAmount: number) {
  const lines = items.map((i) => {
    const amount = Math.round(((Number(i.quantity) * Number(i.unit_price) - Number(i.discount_amount)) + Number.EPSILON) * 100) / 100;
    const tax = Math.round(((amount * Number(i.tax_rate)) / 100 + Number.EPSILON) * 100) / 100;
    return { amount, tax };
  });
  const subtotal = Math.round((lines.reduce((s, l) => s + l.amount, 0) + Number.EPSILON) * 100) / 100;
  const tax = taxAmount != null && taxAmount !== 0 ? Number(taxAmount) : Math.round((lines.reduce((s, l) => s + l.tax, 0) + Number.EPSILON) * 100) / 100;
  const discount = discountAmount || 0;
  const fee = feeAmount || 0;
  const total = Math.round((subtotal + tax + fee + Number.EPSILON) * 100) / 100;
  return { subtotal, tax, discount, fee, total };
}

export function InvoiceFormClient({ invoice, onDone }: { invoice?: Invoice; onDone?: () => void }) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState(invoice?.customer_name ?? '');
  const [customerEmail, setCustomerEmail] = useState(invoice?.customer_email ?? '');
  const [customerPhone, setCustomerPhone] = useState(invoice?.customer_phone ?? '');
  const [customerAddress, setCustomerAddress] = useState(invoice?.customer_address ?? '');
  const [invoiceNumber, setInvoiceNumber] = useState(invoice?.invoice_number ?? '');
  const [issueDate, setIssueDate] = useState(invoice?.issue_date ? invoice.issue_date.slice(0, 10) : new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(invoice?.due_date ? invoice.due_date.slice(0, 10) : '');
  const [currency, setCurrency] = useState(invoice?.currency ?? 'NGN');
  const [paymentTerms, setPaymentTerms] = useState(invoice?.payment_terms ?? 'Net 30');
  const [notes, setNotes] = useState(invoice?.notes ?? '');
  const [discountAmount, setDiscountAmount] = useState(invoice?.discount_amount ? String(invoice.discount_amount) : '0');
  const [taxAmount, setTaxAmount] = useState(invoice?.tax_amount ? String(invoice.tax_amount) : '0');
  const [feeAmount, setFeeAmount] = useState(invoice?.fee_amount ? String(invoice.fee_amount) : '0');
  const [items, setItems] = useState<LineItem[]>(
    invoice?.items?.length
      ? invoice.items.map((i) => ({ description: i.description, quantity: Number(i.quantity), unit_price: Number(i.unit_price), discount_amount: Number(i.discount_amount), tax_rate: Number(i.tax_rate) }))
      : [{ description: '', quantity: 1, unit_price: 0, discount_amount: 0, tax_rate: 0 }],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const totals = computeTotals(items, Number(discountAmount), Number(taxAmount), Number(feeAmount));

  function updateItem(index: number, field: keyof LineItem, value: string) {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, [field]: field === 'description' ? value : Number(value) } : item)));
  }
  function addItem() {
    setItems((prev) => [...prev, { description: '', quantity: 1, unit_price: 0, discount_amount: 0, tax_rate: 0 }]);
  }
  function removeItem(index: number) {
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  async function buildPayload(): Promise<CreateInvoicePayload> {
    return {
      customerName,
      customerEmail,
      customerPhone: customerPhone || null,
      customerAddress: customerAddress || null,
      invoiceNumber: invoiceNumber || undefined,
      issueDate: new Date(issueDate).toISOString(),
      dueDate: dueDate ? new Date(dueDate).toISOString() : null,
      currency,
      paymentTerms: paymentTerms || null,
      notes: notes || null,
      discountAmount: Number(discountAmount) || undefined,
      taxAmount: Number(taxAmount) || undefined,
      feeAmount: Number(feeAmount) || undefined,
      items: items.map((i) => ({
        description: i.description,
        quantity: i.quantity,
        unit_price: i.unit_price,
        discount_amount: i.discount_amount || undefined,
        tax_rate: i.tax_rate || undefined,
      })),
    };
  }

  async function save(andIssue: boolean) {
    setError('');
    if (!customerName.trim() || !customerEmail.trim()) { setError('Customer name and email are required.'); return; }
    if (items.length === 0 || items.every((i) => !i.description.trim())) { setError('At least one line item with a description is required.'); return; }
    setSaving(true);
    try {
      const payload = await buildPayload();
      const saved = invoice ? await updateVendorInvoice(invoice.id, payload) : await createVendorInvoice(payload);
      if (andIssue && !invoice) {
        await issueVendorInvoice(saved.id);
      }
      onDone ? onDone() : router.push(`/dashboard/vendor/invoices/${saved.id}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6">
        <Link href={invoice ? `/dashboard/vendor/invoices/${invoice.id}` : '/dashboard/vendor/invoices'} className="text-sm text-indigo-600 hover:underline">← Back</Link>
        <h1 className="text-2xl font-bold text-gray-900 mt-1">{invoice ? `Edit ${invoice.invoice_number}` : 'New invoice'}</h1>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="space-y-6">
        <section className="rounded-lg border border-gray-200 p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase text-gray-500">Bill to</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Customer name" value={customerName} onChange={setCustomerName} />
            <Field label="Email" type="email" value={customerEmail} onChange={setCustomerEmail} />
            <Field label="Phone" value={customerPhone} onChange={setCustomerPhone} />
            <div className="sm:col-span-2"><label htmlFor="cust-address" className="mb-1 block text-xs font-medium text-gray-600">Address</label><input id="cust-address" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} /></div>
          </div>
        </section>

        <section className="rounded-lg border border-gray-200 p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase text-gray-500">Invoice details</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Invoice number" value={invoiceNumber} onChange={setInvoiceNumber} placeholder="Auto-generated if blank" />
            <Field label="Currency" value={currency} onChange={setCurrency} maxLength={3} />
            <Field label="Issue date" type="date" value={issueDate} onChange={setIssueDate} />
            <Field label="Due date" type="date" value={dueDate} onChange={setDueDate} />
            <Field label="Payment terms" value={paymentTerms} onChange={setPaymentTerms} />
            <div className="sm:col-span-2"><label htmlFor="invoice-notes" className="mb-1 block text-xs font-medium text-gray-600">Notes</label><textarea id="invoice-notes" className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          </div>
        </section>

        <section className="rounded-lg border border-gray-200 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase text-gray-500">Line items</h2>
            <button type="button" onClick={addItem} className="text-sm font-medium text-indigo-600 hover:underline">+ Add item</button>
          </div>
          <div className="overflow-x-auto"><table className="min-w-full"><thead><tr className="text-xs font-semibold uppercase text-gray-500">
            <th className="py-2 text-left">Description</th><th className="py-2 w-20 text-right">Qty</th><th className="py-2 w-24 text-right">Unit price</th><th className="py-2 w-24 text-right">Discount</th><th className="py-2 w-20 text-right">Tax %</th><th className="py-2 w-10"></th>
          </tr></thead><tbody>
            {items.map((item, index) => (
              <tr key={index} className="border-t border-gray-100">
                <td className="py-2"><input className="w-full rounded border border-gray-300 px-2 py-1 text-sm" value={item.description} onChange={(e) => updateItem(index, 'description', e.target.value)} /></td>
                <td className="py-2"><input type="number" className="w-full rounded border border-gray-300 px-2 py-1 text-right text-sm" value={item.quantity} onChange={(e) => updateItem(index, 'quantity', e.target.value)} /></td>
                <td className="py-2"><input type="number" step="0.01" className="w-full rounded border border-gray-300 px-2 py-1 text-right text-sm" value={item.unit_price} onChange={(e) => updateItem(index, 'unit_price', e.target.value)} /></td>
                <td className="py-2"><input type="number" step="0.01" className="w-full rounded border border-gray-300 px-2 py-1 text-right text-sm" value={item.discount_amount} onChange={(e) => updateItem(index, 'discount_amount', e.target.value)} /></td>
                <td className="py-2"><input type="number" step="0.1" className="w-full rounded border border-gray-300 px-2 py-1 text-right text-sm" value={item.tax_rate} onChange={(e) => updateItem(index, 'tax_rate', e.target.value)} /></td>
                <td className="py-2"><button type="button" onClick={() => removeItem(index)} className="text-red-500 hover:underline">✕</button></td>
              </tr>
            ))}
          </tbody></table></div>
        </section>

        <section className="rounded-lg border border-gray-200 p-5">
          <h2 className="mb-3 text-sm font-semibold uppercase text-gray-500">Totals</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Discount amount" type="number" step="0.01" value={discountAmount} onChange={setDiscountAmount} />
            <Field label="Tax amount" type="number" step="0.01" value={taxAmount} onChange={setTaxAmount} />
            <Field label="Fee / platform fee" type="number" step="0.01" value={feeAmount} onChange={setFeeAmount} />
          </div>
          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd className="font-medium">{formatMoney(totals.subtotal, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Discount</dt><dd className="font-medium">-{formatMoney(totals.discount, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Tax</dt><dd className="font-medium">{formatMoney(totals.tax, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Fee</dt><dd className="font-medium">{formatMoney(totals.fee, currency)}</dd></div>
            <div className="flex justify-between border-t border-gray-200 pt-1 text-base"><dt className="font-semibold">Total</dt><dd className="font-bold">{formatMoney(totals.total, currency)}</dd></div>
          </dl>
        </section>

        <div className="flex items-center justify-end gap-3">
          <button onClick={() => router.push(invoice ? `/dashboard/vendor/invoices/${invoice.id}` : '/dashboard/vendor/invoices')} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50" disabled={saving}>Cancel</button>
          <button onClick={() => save(false)} className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100" disabled={saving}>{invoice ? 'Save changes' : 'Save draft'}</button>
          {!invoice && <button onClick={() => save(true)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500" disabled={saving}>Save & send</button>}
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = 'text', placeholder, maxLength, step }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; maxLength?: number; step?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-600">{label}</label>
      <input id={id} type={type} step={step} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={value} placeholder={placeholder} maxLength={maxLength} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
