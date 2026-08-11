'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

interface CatalogProduct { code: string; label?: string; amount?: number }
interface CatalogConfig {
  destinationLabel?: string;
  productCodeLabel?: string;
  productCodeRequired?: boolean;
  products?: CatalogProduct[];
}
interface CatalogEntry {
  id: number;
  service_type: string;
  label: string;
  category: string;
  price_markup: string;
  config: CatalogConfig;
}
interface NgOrder {
  id: number;
  service_type: string;
  destination: string;
  amount: string;
  currency: string;
  status: string;
  external_ref: string | null;
  created_at: string;
}
interface ServiceQuote {
  serviceType: string;
  productCode: string | null;
  faceValue: number;
  markupPercent: number;
  markupAmount: number;
  chargeAmount: number;
  currency: string;
}

const ICON: Record<string, string> = {
  AIRTIME: '📱', DATA: '📶', VTU: '📲', ELECTRICITY: '⚡', WATER: '💧', GAS: '🔥',
  CABLE_TV: '📺', EDUCATION: '🎓', INTERNET: '🌐', FLIGHT: '✈️', NIN_BVN: '🪪',
  CAC: '🏢', TRADEMARK: '™️', BULK_SMS: '💬', SMM: '📣', BANK_WITHDRAWAL: '🏦',
  VIRTUAL_NUMBER: '☎️', VOIP: '🎧', SMS: '✉️', OTP: '🔐', WHATSAPP: '🟢',
  EMAIL: '📧', ESIM: '🌍', USAGE_MONITORING: '📊',
};

function Services() {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [orders, setOrders] = useState<NgOrder[]>([]);
  const [active, setActive] = useState<CatalogEntry | null>(null);
  const [destination, setDestination] = useState('');
  const [productCode, setProductCode] = useState('');
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<ServiceQuote | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [purchasing, setPurchasing] = useState(false);

  async function load() {
    const [catalogResponse, orderResponse] = await Promise.all([
      api.get('/ng/services').catch(() => null),
      api.get('/ng/orders').catch(() => null),
    ]);
    if (catalogResponse?.data?.data) setCatalog(catalogResponse.data.data);
    if (orderResponse?.data?.data) setOrders(orderResponse.data.data);
  }
  useEffect(() => { load(); }, []);

  function resetPurchase(next: CatalogEntry | null = null) {
    setActive(next);
    setDestination('');
    setProductCode('');
    setAmount('');
    setQuote(null);
    setIdempotencyKey('');
  }

  function editField(setter: (value: string) => void, value: string) {
    setter(value);
    setQuote(null);
    setIdempotencyKey('');
  }

  async function requestQuote(event: React.FormEvent) {
    event.preventDefault();
    if (!active) return;
    if (!destination.trim()) { toast.error('Destination is required'); return; }
    setQuoting(true);
    try {
      const response = await api.post('/ng/services/quote', {
        catalogId: active.id,
        serviceType: active.service_type,
        productCode: productCode || undefined,
        amount: amount ? Number(amount) : undefined,
      });
      setQuote(response.data.data.quote);
      setIdempotencyKey(globalThis.crypto.randomUUID());
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Unable to calculate the final price');
    } finally { setQuoting(false); }
  }

  async function confirmPurchase() {
    if (!active || !quote || !idempotencyKey) return;
    setPurchasing(true);
    try {
      await api.post('/ng/services/purchase', {
        catalogId: active.id,
        serviceType: active.service_type,
        destination,
        productCode: productCode || undefined,
        amount: amount ? Number(amount) : undefined,
        paymentMethod: 'WALLET',
      }, { headers: { 'Idempotency-Key': idempotencyKey } });
      toast.success(`${active.label} request accepted`);
      resetPurchase();
      await load();
    } catch (error: any) {
      // Keep the same key so a network retry can never charge twice.
      toast.error(error?.response?.data?.error?.message || 'Purchase failed');
    } finally { setPurchasing(false); }
  }

  async function poll(id: number) {
    try { await api.post(`/ng/orders/${id}/poll`); toast.success('Status refreshed'); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.error?.message || 'Unable to refresh status'); }
  }

  const products = active?.config?.products ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nigerian services</h1>
        <p className="text-sm text-gray-500">Telecoms, utilities, education, identity, travel and communication services through one WMPC transaction flow.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalog.map((entry) => (
          <Card key={entry.id}>
            <div className="flex items-center gap-3">
              <span className="text-3xl">{ICON[entry.service_type] || '🧾'}</span>
              <div>
                <p className="font-semibold text-gray-900">{entry.label}</p>
                <p className="text-xs text-gray-400 capitalize">{entry.category}{Number(entry.price_markup) > 0 ? ` · +${entry.price_markup}%` : ''}</p>
              </div>
            </div>
            <div className="mt-3"><Button size="sm" onClick={() => resetPurchase(entry)}>Get quote</Button></div>
          </Card>
        ))}
      </div>

      {active && (
        <Card title={active.label} subtitle="WMPC calculates the authoritative price before any wallet debit.">
          <form onSubmit={requestQuote} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label={active.config?.destinationLabel ?? 'Destination'}
              value={destination}
              onChange={(event) => editField(setDestination, event.target.value)}
              autoComplete="off"
            />
            {products.length > 0 ? (
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span className="block">{active.config?.productCodeLabel ?? 'Product'}</span>
                <select
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  value={productCode}
                  onChange={(event) => editField(setProductCode, event.target.value)}
                >
                  <option value="">Select…</option>
                  {products.map((product) => <option key={product.code} value={product.code}>{product.label ?? product.code.replace(/_/g, ' ')}</option>)}
                </select>
              </label>
            ) : (
              <Input
                label={`${active.config?.productCodeLabel ?? 'Product code'}${active.config?.productCodeRequired ? '' : ' (optional)'}`}
                value={productCode}
                onChange={(event) => editField(setProductCode, event.target.value)}
              />
            )}
            <Input label="Face value (NGN)" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => editField(setAmount, event.target.value)} />
            <div className="sm:col-span-3 flex gap-2">
              <Button type="submit" isLoading={quoting}>Calculate final price</Button>
              <Button type="button" variant="secondary" onClick={() => resetPurchase()}>Cancel</Button>
            </div>
          </form>

          {quote && (
            <Alert variant="info" title="Confirm your price" className="mt-4">
              <div className="space-y-1">
                <p>Service value: <strong>{formatNaira(quote.faceValue)}</strong></p>
                <p>WMPC markup ({quote.markupPercent}%): <strong>{formatNaira(quote.markupAmount)}</strong></p>
                <p className="text-base">Wallet debit: <strong>{formatNaira(quote.chargeAmount)}</strong></p>
                <Button className="mt-2" type="button" isLoading={purchasing} onClick={confirmPurchase}>Confirm and pay from wallet</Button>
              </div>
            </Alert>
          )}
        </Card>
      )}

      <Card title="My service orders">
        {orders.length === 0 ? <p className="text-sm text-gray-500">No purchases yet.</p> : (
          <div className="divide-y divide-gray-100">
            {orders.map((order) => (
              <div key={order.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-gray-900">{order.service_type.replace(/_/g, ' ')} · {order.destination} · {formatNaira(Number(order.amount))}</p>
                  <p className="text-xs text-gray-500">{formatDate(order.created_at)} · {order.status}{order.external_ref ? ` · ${order.external_ref}` : ''}</p>
                </div>
                {(order.status === 'PROCESSING' || order.status === 'INITIATED') && <Button size="sm" variant="secondary" onClick={() => poll(order.id)}>Refresh</Button>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function ServicesPage() {
  return <ProtectedRoute><DashboardLayout><Services /></DashboardLayout></ProtectedRoute>;
}
