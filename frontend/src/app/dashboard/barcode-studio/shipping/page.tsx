'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import StudioShell from '@/components/barcodeStudio/StudioShell';
import PreviewPane from '@/components/barcodeStudio/PreviewPane';
import api from '@/lib/api';

type OrderRow = {
  id: number;
  orderNumber: string;
  status: string;
  total: string;
  hasShippingAddress: boolean;
  hasTracking: boolean;
  createdAt: string;
};

type LabelResult = {
  format: 'PDF' | 'PNG';
  content: string;
  widthMm: number;
  heightMm: number;
  orderNumber: string;
  tracking: string;
  carrierConfirmed: boolean;
};

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};

function ShippingLabels() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number | ''>('');
  const [label, setLabel] = useState<LabelResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (q: string) => {
    try {
      const res = await api.get(`/barcode-studio/shipping/orders?take=30${q ? `&q=${encodeURIComponent(q)}` : ''}`);
      const rows = res.data?.data?.orders ?? [];
      setOrders(rows as OrderRow[]);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => { void load(''); }, [load]);

  useEffect(() => {
    const t = setTimeout(() => { void load(query); }, 300);
    return () => clearTimeout(t);
  }, [query, load]);

  const generate = async () => {
    if (selected === '') return;
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/barcode-studio/shipping/label', { orderId: Number(selected), format: 'PDF' });
      setLabel(res.data.data as LabelResult);
    } catch (e) {
      setLabel(null);
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const selectedOrder = orders.find((o) => o.id === selected);

  return (
    <StudioShell
      title="Shipping Labels"
      subtitle="Generate a 4 × 6 in label straight from the WMPC order record — sender, recipient, address and order number are read from the order, never re-typed. WMPC does not invent tracking numbers: a blank tracking field means no carrier has been engaged."
    >
      <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
        <div className="space-y-4 rounded-lg border border-neutral-200 bg-white p-4">
          <div>
            <label htmlFor="order-q" className="mb-1 block text-sm font-medium text-neutral-700">Find an order</label>
            <input
              id="order-q"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by order number…"
              className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="max-h-[360px] space-y-2 overflow-auto">
            {orders.length === 0 ? (
              <p className="rounded-md bg-neutral-50 p-3 text-sm text-neutral-500">No orders match.</p>
            ) : (
              orders.map((o) => (
                <label
                  key={o.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-md border p-3 text-sm ${
                    selected === o.id ? 'border-[#1a4f8b] bg-blue-50' : 'border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="order"
                    aria-label={`Select order ${o.orderNumber}`}
                    checked={selected === o.id}
                    onChange={() => { setSelected(o.id); setLabel(null); }}
                    className="mt-1"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-neutral-900">{o.orderNumber}</span>
                    <span className="block text-xs text-neutral-500">
                      {o.status} · {o.total} · {o.hasShippingAddress ? 'address on file' : '⚠ no shipping address'}
                      {o.hasTracking ? ' · tracking on file' : ''}
                    </span>
                  </span>
                </label>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={() => { void generate(); }}
            disabled={selected === '' || busy}
            className="w-full rounded-md bg-[#1a4f8b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16406f] disabled:opacity-50"
          >
            {busy ? 'Generating…' : 'Generate shipping label (PDF)'}
          </button>

          {error ? <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}

          <div className="rounded-md bg-neutral-50 p-3 text-xs text-neutral-600">
            <p className="font-semibold text-neutral-700">What this label is</p>
            <p className="mt-1">
              A WMPC dispatch label built from the order record. It is <strong>not</strong> a carrier-confirmed shipment:
              carrier labels (and real tracking numbers) must come from a carrier integration, which WMPC only uses when
              a shipment exists on the order.
            </p>
          </div>
        </div>

        <div>
          {label ? (
            <>
              <PreviewPane
                format={label.format}
                content={label.content}
                fileName={`shipping-${label.orderNumber}`}
                caption={`${label.widthMm} × ${label.heightMm} mm · tracking: ${label.tracking} · carrier confirmed: no`}
              />
              {selectedOrder && !selectedOrder.hasShippingAddress ? (
                <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  This order has no shipping address — the label prints the honest placeholder instead of guessing one.
                </p>
              ) : null}
            </>
          ) : (
            <div className="flex min-h-[300px] items-center justify-center rounded-lg border border-dashed border-neutral-300 bg-neutral-50 p-8 text-center text-sm text-neutral-500">
              Select an order and generate a label.
            </div>
          )}
        </div>
      </div>
    </StudioShell>
  );
}

export default function ShippingLabelsPage() {
  return (
    <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN', 'DELIVERY']}>
      <DashboardLayout>
        <ShippingLabels />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
