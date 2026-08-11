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
  provider: string;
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
  resource_status?: string | null;
  fulfillment?: Record<string, unknown>;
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
  const [contactPhone, setContactPhone] = useState('');
  const [message, setMessage] = useState('');
  const [productCode, setProductCode] = useState('');
  const [otpCodes, setOtpCodes] = useState<Record<number, string>>({});
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<ServiceQuote | null>(null);
  const [verifiedCustomer, setVerifiedCustomer] = useState<Record<string, unknown> | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [verifying, setVerifying] = useState(false);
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
    setContactPhone('');
    setMessage('');
    setProductCode('');
    setAmount('');
    setQuote(null);
    setVerifiedCustomer(null);
    setIdempotencyKey('');
  }

  function editField(setter: (value: string) => void, value: string) {
    setter(value);
    setQuote(null);
    setVerifiedCustomer(null);
    setIdempotencyKey('');
  }

  async function verifyDestination() {
    if (!active || !destination.trim() || !productCode.trim()) {
      toast.error('Select a provider product and enter the destination first'); return;
    }
    setVerifying(true);
    try {
      const response = await api.post('/ng/services/vtpass/verify', {
        serviceType: active.service_type,
        productCode,
        destination,
      });
      setVerifiedCustomer(response.data.data.customer ?? {});
      toast.success('Provider destination verified');
    } catch (error: any) {
      setVerifiedCustomer(null);
      toast.error(error?.response?.data?.error?.message || 'Destination verification failed');
    } finally { setVerifying(false); }
  }

  async function requestQuote(event: React.FormEvent) {
    event.preventDefault();
    if (!active) return;
    if (!destination.trim()) { toast.error('Destination is required'); return; }
    if (active.provider === 'VTPASS' && !['AIRTIME', 'DATA', 'VTU'].includes(active.service_type) && !contactPhone.trim()) {
      toast.error('A contact phone is required for VTPass fulfilment'); return;
    }
    if (((['TWILIO', 'VONAGE'].includes(active.provider) && active.service_type === 'SMS') || (active.provider === 'TWILIO' && active.service_type === 'WHATSAPP')) && !message.trim()) {
      toast.error('Enter the message to send'); return;
    }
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
        ...((contactPhone || message) ? { metadata: { ...(contactPhone ? { contactPhone } : {}), ...(message ? { message } : {}) } } : {}),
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

  async function verifyOtp(id: number) {
    const code = otpCodes[id]?.trim();
    if (!code) { toast.error('Enter the OTP code'); return; }
    try {
      const response = await api.post(`/ng/orders/${id}/verify-otp`, { code });
      if (response.data.data.approved) { toast.success('Phone number verified'); setOtpCodes({ ...otpCodes, [id]: '' }); await load(); }
      else toast.error('The code was not approved');
    } catch (error: any) { toast.error(error?.response?.data?.error?.message || 'OTP verification failed'); }
  }

  async function releaseNumber(id: number) {
    if (!globalThis.confirm('Release this virtual number? This cannot be undone.')) return;
    try { await api.post(`/ng/orders/${id}/release-number`); toast.success('Virtual number released'); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.error?.message || 'Number release failed'); }
  }

  const products = active?.config?.products ?? [];
  const vtpassVerificationRequired = active?.provider === 'VTPASS' && ['ELECTRICITY', 'WATER', 'CABLE_TV', 'EDUCATION'].includes(active.service_type);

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
                <p className="text-xs text-gray-400 capitalize">{entry.category} · {entry.provider}{Number(entry.price_markup) > 0 ? ` · +${entry.price_markup}%` : ''}</p>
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
            {active.provider === 'VTPASS' && !['AIRTIME', 'DATA', 'VTU'].includes(active.service_type) && (
              <Input
                label="Contact phone for provider fulfilment"
                type="tel"
                value={contactPhone}
                onChange={(event) => editField(setContactPhone, event.target.value)}
                placeholder="e.g. 08012345678"
              />
            )}
            {((['TWILIO', 'VONAGE'].includes(active.provider) && active.service_type === 'SMS') || (active.provider === 'TWILIO' && active.service_type === 'WHATSAPP')) && (
              <label className="sm:col-span-2 space-y-1 text-sm font-medium text-gray-700">
                <span className="block">Message</span>
                <textarea className="block min-h-24 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" maxLength={1600} value={message} onChange={(event) => editField(setMessage, event.target.value)} />
              </label>
            )}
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
            {active.provider === 'VTPASS' && products.length === 0 && (
              <p className="sm:col-span-3 text-xs text-gray-500">VTPass product format: SERVICE:VARIATION, for example IKEDC:prepaid, mtn-data:plan-code or DSTV:bouquet-code.</p>
            )}
            <div className="sm:col-span-3 flex flex-wrap gap-2">
              {vtpassVerificationRequired && <Button type="button" variant="secondary" isLoading={verifying} onClick={verifyDestination}>Verify destination</Button>}
              <Button type="submit" isLoading={quoting}>Calculate final price</Button>
              <Button type="button" variant="secondary" onClick={() => resetPurchase()}>Cancel</Button>
            </div>
          </form>

          {verifiedCustomer && (
            <Alert variant="success" title="Provider destination verified" className="mt-4">
              <pre className="overflow-x-auto whitespace-pre-wrap text-xs">{JSON.stringify(verifiedCustomer, null, 2)}</pre>
            </Alert>
          )}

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
                  {order.fulfillment && Object.keys(order.fulfillment).length > 0 && (
                    <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap rounded bg-green-50 p-2 text-xs text-green-900">{JSON.stringify(order.fulfillment, null, 2)}</pre>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {order.service_type === 'OTP' && order.status === 'PROCESSING' && (
                    <>
                      <input className="w-28 rounded border border-gray-300 px-2 py-1.5 text-sm" inputMode="numeric" placeholder="OTP code" value={otpCodes[order.id] ?? ''} onChange={(event) => setOtpCodes({ ...otpCodes, [order.id]: event.target.value })} />
                      <Button size="sm" onClick={() => verifyOtp(order.id)}>Verify</Button>
                    </>
                  )}
                  {order.service_type === 'VIRTUAL_NUMBER' && order.resource_status === 'ACTIVE' && <Button size="sm" variant="danger" onClick={() => releaseNumber(order.id)}>Release</Button>}
                  {(order.status === 'PROCESSING' || order.status === 'INITIATED') && <Button size="sm" variant="secondary" onClick={() => poll(order.id)}>Refresh</Button>}
                </div>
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
