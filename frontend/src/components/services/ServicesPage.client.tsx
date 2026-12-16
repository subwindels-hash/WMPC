'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import ServiceAccessGate from '@/components/layout/ServiceAccessGate';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Loading from '@/components/ui/Loading';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';
import ProfessionalServicesDirectory from '@/components/services/ProfessionalServicesDirectory';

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
  payment_status?: string;
  payment_authorization_url?: string | null;
  fulfillment?: Record<string, unknown>;
  available_actions?: string[];
  legacy_notice?: string;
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
  providerAmount?: number;
  providerCurrency?: string;
  exchangeRate?: number;
}

const ICON: Record<string, string> = {
  AIRTIME: '📱', DATA: '📶', VTU: '📲', ELECTRICITY: '⚡', WATER: '💧', GAS: '🔥',
  CABLE_TV: '📺', EDUCATION: '🎓', INTERNET: '🌐', FLIGHT: '✈️', NIN_BVN: '🪪',
  CAC: '🏢', TRADEMARK: '™️', BULK_SMS: '💬', SMM: '📣', BANK_WITHDRAWAL: '🏦',
  VIRTUAL_NUMBER: '☎️', VOIP: '🎧', SMS: '✉️', OTP: '🔐', WHATSAPP: '🟢',
  EMAIL: '📧', ESIM: '🌍', USAGE_MONITORING: '📊',
};

function Services() {
  // Deep links from the homepage Other services strip, e.g.
  // /services?type=AIRTIME — the matching catalogue entry opens ready to buy.
  const searchParams = useSearchParams();
  const requestedType = (searchParams.get('type') ?? '').toUpperCase();
  const preselectedType = useRef('');
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [orders, setOrders] = useState<NgOrder[]>([]);
  const [active, setActive] = useState<CatalogEntry | null>(null);
  const [destination, setDestination] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [message, setMessage] = useState('');
  const [productCode, setProductCode] = useState('');
  const [otpCodes, setOtpCodes] = useState<Record<number, string>>({});
  const [esimDetails, setEsimDetails] = useState<Record<number, unknown>>({});
  const [esimSubscriber, setEsimSubscriber] = useState({ firstName: '', lastName: '', country: '' });
  const [herosmsCountry, setHerosmsCountry] = useState('');
  const [esimPackages, setEsimPackages] = useState<Array<{ productCode: string; label?: string; faceValue: number; currency: string }>>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [amount, setAmount] = useState('');
  const [quote, setQuote] = useState<ServiceQuote | null>(null);
  const [verifiedCustomer, setVerifiedCustomer] = useState<Record<string, unknown> | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [gateways, setGateways] = useState<string[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('WALLET');

  async function load() {
    const [catalogResponse, orderResponse, gatewayResponse] = await Promise.all([
      api.get('/ng/services').catch(() => null),
      api.get('/ng/orders').catch(() => null),
      api.get('/payments/gateways').catch(() => null),
    ]);
    if (catalogResponse?.data?.data) setCatalog(catalogResponse.data.data);
    if (orderResponse?.data?.data) setOrders(orderResponse.data.data);
    if (gatewayResponse?.data?.data) setGateways(gatewayResponse.data.data);
  }
  useEffect(() => { load(); }, []);

  function resetPurchase(next: CatalogEntry | null = null) {
    setActive(next);
    setDestination('');
    setContactPhone('');
    setMessage('');
    setProductCode('');
    setEsimSubscriber({ firstName: '', lastName: '', country: '' });
    setHerosmsCountry('');
    setEsimPackages([]);
    setAmount('');
    setQuote(null);
    setVerifiedCustomer(null);
    setPaymentMethod('WALLET');
    setIdempotencyKey('');
  }

  function editField(setter: (value: string) => void, value: string) {
    setter(value);
    setQuote(null);
    setVerifiedCustomer(null);
    setIdempotencyKey('');
  }

  useEffect(() => {
    if (!requestedType || requestedType === 'BULK_SMS' || preselectedType.current === requestedType) return;
    const match = catalog.find(entry => entry.service_type === requestedType);
    if (!match) return;
    preselectedType.current = requestedType;
    resetPurchase(match);
  }, [catalog, requestedType]);

  useEffect(() => {
    if (!active || !preselectedType.current) return;
    document.getElementById('service-checkout')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [active]);

  function providerMetadata(): Record<string, unknown> | undefined {
    const data: Record<string, unknown> = {};
    if (contactPhone) data.contactPhone = contactPhone;
    if (message) data.message = message;
    if (active?.provider === 'TRUPHONE') {
      data.firstName = esimSubscriber.firstName;
      data.lastName = esimSubscriber.lastName;
      data.countryOfResidence = esimSubscriber.country.toUpperCase();
      data.purchaseLocation = esimSubscriber.country.toUpperCase();
    }
    if (active?.provider === 'HEROSMS' && /^[A-Za-z]{2}$/.test(herosmsCountry.trim())) {
      data.country = herosmsCountry.trim().toUpperCase();
    }
    return Object.keys(data).length ? data : undefined;
  }

  async function loadEsimPackages() {
    if (!active || !['AIRALO', 'TRUPHONE'].includes(active.provider)) return;
    setLoadingPackages(true);
    try {
      const response = await api.get('/ng/services/esim/packages', { params: { provider: active.provider, country: esimSubscriber.country || undefined, limit: 100 } });
      setEsimPackages(response.data.data ?? []);
      toast.success(`${response.data.data?.length ?? 0} packages loaded`);
    } catch (error: any) { toast.error(error?.response?.data?.error?.message || 'Unable to load eSIM packages'); }
    finally { setLoadingPackages(false); }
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
    if (['AIRALO', 'TRUPHONE'].includes(active.provider) && !productCode.trim()) { toast.error('Select an eSIM package'); return; }
    if (active.provider === 'TRUPHONE' && (!esimSubscriber.firstName || !esimSubscriber.lastName || !/^[A-Za-z]{2}$/.test(esimSubscriber.country))) {
      toast.error('1GLOBAL requires first name, last name and two-letter country'); return;
    }
    if (active.provider === 'HEROSMS' && !/^[A-Za-z]{2}$/.test(herosmsCountry.trim())) {
      toast.error('HeroSMS requires a two-letter activation country (for example NG)'); return;
    }
    setQuoting(true);
    try {
      const response = await api.post('/ng/services/quote', {
        catalogId: active.id,
        serviceType: active.service_type,
        destination,
        productCode: productCode || undefined,
        amount: amount ? Number(amount) : undefined,
        ...(providerMetadata() ? { metadata: providerMetadata() } : {}),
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
      const gatewayFunded = paymentMethod !== 'WALLET';
      const response = await api.post(gatewayFunded ? '/ng/services/gateway-checkout' : '/ng/services/purchase', {
        catalogId: active.id,
        serviceType: active.service_type,
        destination,
        productCode: productCode || undefined,
        amount: quote.faceValue,
        ...(gatewayFunded ? { gateway: paymentMethod } : { paymentMethod: 'WALLET' }),
        ...(providerMetadata() ? { metadata: providerMetadata() } : {}),
      }, { headers: { 'Idempotency-Key': idempotencyKey } });
      const authorizationUrl = response.data.data?.payment?.authorizationUrl;
      toast.success(gatewayFunded ? 'Gateway payment initialized' : `${active.label} request accepted`);
      if (gatewayFunded && authorizationUrl) {
        globalThis.location.assign(authorizationUrl);
        return;
      }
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

  async function confirmGatewayPayment(id: number) {
    try { await api.post(`/ng/orders/${id}/payment/confirm`); toast.success('Gateway payment status checked'); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.error?.message || 'Payment confirmation failed'); }
  }

  async function resumeGatewayService(id: number) {
    try { await api.post(`/ng/orders/${id}/payment/resume`); toast.success('Service fulfilment resumed'); await load(); }
    catch (error: any) { toast.error(error?.response?.data?.error?.message || 'Service is not ready to resume'); }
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

  async function loadEsimDetail(id: number, kind: 'usage' | 'instructions') {
    try { const response = await api.get(`/ng/orders/${id}/esim/${kind}`); setEsimDetails({ ...esimDetails, [id]: response.data.data }); }
    catch (error: any) { toast.error(error?.response?.data?.error?.message || `Unable to load eSIM ${kind}`); }
  }

  async function topUpEsim(id: number) {
    const packageCode = globalThis.prompt('Enter the provider top-up package code:')?.trim();
    if (!packageCode) return;
    const amount = Number(globalThis.prompt('Enter the top-up amount:'));
    if (!Number.isFinite(amount) || amount <= 0) { toast.error('Enter a positive top-up amount'); return; }
    try {
      await api.post(`/ng/orders/${id}/top-up`, { packageCode, amount, idempotencyKey: globalThis.crypto.randomUUID() });
      toast.success('eSIM top-up accepted');
      await load();
    } catch (error: any) { toast.error(error?.response?.data?.error?.message || 'eSIM top-up failed'); }
  }

  const products = active?.config?.products ?? [];
  const vtpassVerificationRequired = active?.provider === 'VTPASS' && ['ELECTRICITY', 'WATER', 'CABLE_TV', 'EDUCATION'].includes(active.service_type);

  return (
    <div className="space-y-6">
      <div className="mb-4 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-900">
        Looking for a professional? Browse the dedicated{' '}
        <Link href="/professional-services" className="font-black underline">Professional Services department</Link>{' '}
        — every service listing on WMPC lives there, not in the general marketplace.
      </div>
      <ProfessionalServicesDirectory />
      <div>
        <h2 className="text-2xl font-black text-slate-900">Service orders</h2>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        <Link href="/services/flights" className="rounded-lg bg-primary-700 px-3 py-1.5 font-bold text-white hover:bg-primary-700">✈️ Flight booking</Link>
        <Link href="/services/voice" className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50">📞 WMPC voice</Link>
      </div>
        <p className="mt-1 text-sm text-slate-600">Digital service purchases are unavailable until their providers and workflows have been verified.</p>
      </div>

      {catalog.length === 0 && <p className="rounded-xl bg-slate-100 p-4 text-sm text-slate-700">No digital services are currently available for purchase. <Link href="/dashboard/digital-services" className="font-semibold underline">Explore the planned services</Link>.</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {catalog.map((entry) => (
          <Card key={entry.id}>
            <div className="flex items-center gap-3">
              <span className="text-3xl">{ICON[entry.service_type] || '🧾'}</span>
              <div>
                <p className="font-semibold text-gray-900">{entry.label}</p>
                <p className="text-xs text-gray-400 capitalize">{entry.service_type === 'BULK_SMS' ? 'Communications · WMPC SMS workspace' : <>{entry.category} · {entry.provider}{Number(entry.price_markup) > 0 ? ` · +${entry.price_markup}%` : ''}</>}</p>
              </div>
            </div>
            <div className="mt-3">{entry.service_type === 'BULK_SMS' ? <Link href="/dashboard/sms" className="inline-block rounded-lg bg-primary-700 px-3 py-2 text-sm font-bold text-white hover:bg-primary-800">Open SMS workspace</Link> : <Button size="sm" onClick={() => resetPurchase(entry)}>Get quote</Button>}</div>
          </Card>
        ))}
      </div>

      {active && (
        <div id="service-checkout" className="scroll-mt-24">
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
            {active.provider === 'HEROSMS' && (
              <Input label="Activation country (ISO-2)" maxLength={2} value={herosmsCountry} onChange={(e) => editField((value) => setHerosmsCountry(value.toUpperCase()), e.target.value)} placeholder="e.g. NG" />
            )}
            {active.provider === 'TRUPHONE' && (
              <>
                <Input label="First name" value={esimSubscriber.firstName} onChange={(e) => setEsimSubscriber({ ...esimSubscriber, firstName: e.target.value })} />
                <Input label="Last name" value={esimSubscriber.lastName} onChange={(e) => setEsimSubscriber({ ...esimSubscriber, lastName: e.target.value })} />
                <Input label="Country (ISO-2)" maxLength={2} value={esimSubscriber.country} onChange={(e) => setEsimSubscriber({ ...esimSubscriber, country: e.target.value.toUpperCase() })} />
              </>
            )}
            {['AIRALO', 'TRUPHONE'].includes(active.provider) ? (
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span className="block">Provider package</span>
                <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" value={productCode} onChange={(e) => editField(setProductCode, e.target.value)}>
                  <option value="">Select package…</option>
                  {esimPackages.map((pkg) => <option key={pkg.productCode} value={pkg.productCode}>{pkg.label ?? pkg.productCode} · {pkg.currency} {pkg.faceValue}</option>)}
                </select>
                <Button type="button" size="sm" variant="secondary" isLoading={loadingPackages} onClick={loadEsimPackages}>Load packages</Button>
              </label>
            ) : products.length > 0 ? (
              <label className="space-y-1 text-sm font-medium text-gray-700">
                <span className="block">{active.config?.productCodeLabel ?? 'Product'}</span>
                <select className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900" value={productCode} onChange={(event) => editField(setProductCode, event.target.value)}>
                  <option value="">Select…</option>
                  {products.map((product) => <option key={product.code} value={product.code}>{product.label ?? product.code.replace(/_/g, ' ')}</option>)}
                </select>
              </label>
            ) : <Input label={`${active.config?.productCodeLabel ?? 'Product code'}${active.config?.productCodeRequired ? '' : ' (optional)'}`} value={productCode} onChange={(event) => editField(setProductCode, event.target.value)} />}
            {!['AIRALO', 'TRUPHONE'].includes(active.provider) && <Input label="Face value (NGN)" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => editField(setAmount, event.target.value)} />}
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
                {quote.providerAmount !== undefined && quote.providerCurrency && quote.providerCurrency !== quote.currency && (
                  <p>Provider price: <strong>{quote.providerCurrency} {quote.providerAmount.toFixed(2)}</strong> · FX {quote.exchangeRate}</p>
                )}
                <p>Service value: <strong>{formatNaira(quote.faceValue)}</strong></p>
                <p>WMPC markup ({quote.markupPercent}%): <strong>{formatNaira(quote.markupAmount)}</strong></p>
                <p className="text-base">Amount due: <strong>{formatNaira(quote.chargeAmount)}</strong></p>
                <label className="block max-w-xs text-sm font-medium text-gray-700">Payment method
                  <select className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                    <option value="WALLET">WMPC Wallet</option>
                    {gateways.map((gateway) => <option key={gateway} value={gateway}>{gateway.replace(/_/g, ' ')}</option>)}
                  </select>
                </label>
                <Button className="mt-2" type="button" isLoading={purchasing} onClick={confirmPurchase}>Confirm and {paymentMethod === 'WALLET' ? 'pay from wallet' : `continue to ${paymentMethod}`}</Button>
              </div>
            </Alert>
          )}
        </Card>
        </div>
      )}

      <Card title="My service orders">
        {orders.length === 0 ? <p className="text-sm text-gray-500">No purchases yet.</p> : (
          <div className="divide-y divide-gray-100">
            {orders.map((order) => (
              <div key={order.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-gray-900">{order.service_type.replace(/_/g, ' ')} · {order.destination} · {formatNaira(Number(order.amount))}</p>
                  <p className="text-xs text-gray-500">{formatDate(order.created_at)} · Service {order.status}{order.payment_status && order.payment_status !== 'NOT_REQUIRED' ? ` · Payment ${order.payment_status}` : ''}{order.external_ref ? ` · ${order.external_ref}` : ''}</p>
                  {order.legacy_notice && <p className="mt-1 text-xs font-semibold text-amber-700">{order.legacy_notice}</p>}
                  {order.fulfillment && Object.keys(order.fulfillment).length > 0 && (
                    <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap rounded bg-green-50 p-2 text-xs text-green-900">{JSON.stringify(order.fulfillment, null, 2)}</pre>
                  )}
                  {esimDetails[order.id] !== undefined && <pre className="mt-1 max-w-xl overflow-x-auto whitespace-pre-wrap rounded bg-blue-50 p-2 text-xs text-blue-900">{JSON.stringify(esimDetails[order.id], null, 2)}</pre>}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {order.available_actions?.includes('OTP_VERIFY') && (
                    <>
                      <input className="w-28 rounded border border-gray-300 px-2 py-1.5 text-sm" inputMode="numeric" placeholder="OTP code" value={otpCodes[order.id] ?? ''} onChange={(event) => setOtpCodes({ ...otpCodes, [order.id]: event.target.value })} />
                      <Button size="sm" onClick={() => verifyOtp(order.id)}>Verify</Button>
                    </>
                  )}
                  {order.service_type !== 'BULK_SMS' && order.payment_authorization_url && order.payment_status === 'REQUIRES_ACTION' && <a className="rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white" href={order.payment_authorization_url}>Pay now</a>}
                  {order.service_type !== 'BULK_SMS' && ['REQUIRES_ACTION', 'PROCESSING'].includes(order.payment_status ?? '') && <Button size="sm" variant="secondary" onClick={() => confirmGatewayPayment(order.id)}>Check payment</Button>}
                  {order.service_type !== 'BULK_SMS' && order.payment_status === 'SUCCEEDED' && order.status === 'PENDING' && <Button size="sm" onClick={() => resumeGatewayService(order.id)}>Resume fulfilment</Button>}
                  {order.available_actions?.includes('NUMBER_RELEASE') && <Button size="sm" variant="danger" onClick={() => releaseNumber(order.id)}>Release</Button>}
                  {order.available_actions?.includes('ESIM_USAGE') && <Button size="sm" variant="secondary" onClick={() => loadEsimDetail(order.id, 'usage')}>Usage</Button>}
                  {order.available_actions?.includes('ESIM_INSTRUCTIONS') && <Button size="sm" variant="secondary" onClick={() => loadEsimDetail(order.id, 'instructions')}>Install</Button>}
                  {order.available_actions?.includes('RESOURCE_TOP_UP') && <Button size="sm" variant="secondary" onClick={() => topUpEsim(order.id)}>Top up</Button>}
                  {order.service_type !== 'BULK_SMS' && (order.status === 'PROCESSING' || order.status === 'INITIATED') && <Button size="sm" variant="secondary" onClick={() => poll(order.id)}>Refresh</Button>}
                  {order.service_type === 'BULK_SMS' && ['PENDING', 'PROCESSING', 'INITIATED'].includes(order.status) && <span className="text-xs text-amber-700">Contact support to reconcile this retired order.</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function ServicesPageClient() {
  return (
    <ServiceAccessGate path="/services">
      <Suspense fallback={<div className="flex justify-center py-12"><Loading text="Loading services…" /></div>}>
        <Services />
      </Suspense>
    </ServiceAccessGate>
  );
}
