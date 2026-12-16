'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';

type CommercialApprovalForm = {
  nigerianMerchantAccepted: boolean; apiAccessApproved: boolean; marketplaceResaleApproved: boolean;
  legalReviewApproved: boolean; paymentProcessingApproved: boolean; permittedActivities: string;
  approvedCountries: string; settlementCurrencies: string; providerConfirmationReference: string;
  legalReviewReference: string; paymentApprovalReference: string; providerConfirmationDate: string; reviewExpiresAt: string;
};
const emptyCommercialApproval: CommercialApprovalForm = {
  nigerianMerchantAccepted: false, apiAccessApproved: false, marketplaceResaleApproved: false,
  legalReviewApproved: false, paymentProcessingApproved: false, permittedActivities: 'SELL',
  approvedCountries: '', settlementCurrencies: 'NGN', providerConfirmationReference: '',
  legalReviewReference: '', paymentApprovalReference: '', providerConfirmationDate: '', reviewExpiresAt: '',
};

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please retry.';
};

function GiftCardTradingAdmin() {
  const [providers, setProviders] = useState<Record<string, unknown>[]>([]);
  const [products, setProducts] = useState<Record<string, unknown>[]>([]);
  const [redemptions, setRedemptions] = useState<Record<string, unknown>[]>([]);
  const [reconciliation, setReconciliation] = useState<Record<string, unknown>[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [providerForm, setProviderForm] = useState({ id: '', code: '', name: '', providerType: 'BUYBACK_API', environment: 'SANDBOX', baseUrl: '', apiKey: '', apiSecret: '', webhookSecret: '', isEnabled: false, buybackCapabilitiesConfirmed: false, capabilityAttestation: '', commercialApproval: emptyCommercialApproval, transportConfig: '{}' });
  const [productForm, setProductForm] = useState({ providerId: '', externalProductCode: '', brand: '', name: '', country: 'US', currency: 'USD', cardType: 'DIGITAL_CODE', cardFormat: 'DIGITAL', minValue: '10.00', maxValue: '500.00', rateSource: 'PROVIDER', exchangeRate: '', serviceFeeType: 'PERCENT', serviceFeePercent: '0', serviceFeeFlatNgn: '0', minFeeNgn: '0', maxFeeNgn: '', rateMaxAgeSeconds: '3600', quoteTtlSeconds: '300', reason: 'Initial provider catalogue configuration', enabled: false, requiresCode: true, requiresPin: false, requiresImage: false, requiresReceipt: false });

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, c, r, rec] = await Promise.all([
        api.get('/gift-card-trading/admin/providers'),
        api.get('/gift-card-trading/admin/products'),
        api.get('/gift-card-trading/admin/redemptions?limit=100'),
        api.get('/gift-card-trading/admin/reconciliation'),
      ]);
      setProviders(p.data?.data ?? []);
      setProducts(c.data?.data ?? []);
      setRedemptions(r.data?.data ?? []);
      setReconciliation(rec.data?.data ?? []);
    } catch (e) { setError(errorMessage(e)); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, successText: string) => {
    setBusy(true); setError(''); setStatus('');
    try { await action(); setStatus(successText); await load(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const saveProvider = async (event: React.FormEvent) => {
    event.preventDefault();
    let transportConfig: unknown;
    try {
      transportConfig = JSON.parse(providerForm.transportConfig || '{}');
      if (!transportConfig || typeof transportConfig !== 'object' || Array.isArray(transportConfig)) throw new Error('object required');
    } catch {
      setError('Provider transport configuration must be a valid JSON object.');
      return;
    }
    setBusy(true); setError(''); setStatus('');
    try {
      const a = providerForm.commercialApproval;
      const splitCodes = (value: string) => value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
      const approvalReady = Boolean(a.providerConfirmationDate && a.providerConfirmationReference.trim() && a.legalReviewReference.trim() && a.paymentApprovalReference.trim() && splitCodes(a.approvedCountries).length && splitCodes(a.settlementCurrencies).length && splitCodes(a.permittedActivities).length);
      const commercialApproval = approvalReady ? {
        nigerianMerchantAccepted: a.nigerianMerchantAccepted,
        apiAccessApproved: a.apiAccessApproved,
        marketplaceResaleApproved: a.marketplaceResaleApproved,
        legalReviewApproved: a.legalReviewApproved,
        paymentProcessingApproved: a.paymentProcessingApproved,
        permittedActivities: splitCodes(a.permittedActivities),
        approvedCountries: splitCodes(a.approvedCountries),
        settlementCurrencies: splitCodes(a.settlementCurrencies),
        providerConfirmationReference: a.providerConfirmationReference.trim(),
        legalReviewReference: a.legalReviewReference.trim(),
        paymentApprovalReference: a.paymentApprovalReference.trim(),
        providerConfirmationDate: new Date(`${a.providerConfirmationDate}T12:00:00.000Z`).toISOString(),
        ...(a.reviewExpiresAt ? { reviewExpiresAt: new Date(`${a.reviewExpiresAt}T12:00:00.000Z`).toISOString() } : {}),
      } : undefined;
      const providerPayload = {
        id: providerForm.id ? Number(providerForm.id) : undefined,
        code: providerForm.code,
        name: providerForm.name,
        providerType: providerForm.providerType,
        environment: providerForm.environment,
        baseUrl: providerForm.baseUrl || null,
        isEnabled: providerForm.isEnabled,
        capabilityAttestation: providerForm.capabilityAttestation || undefined,
        commercialApproval,
        transportConfig,
        capabilities: providerForm.buybackCapabilitiesConfirmed ? {
          canQuote: true, canVerify: true, canRedeem: true, canSettle: true,
          canWebhook: true, canPollStatus: true, manualReviewOnly: false,
        } : {},
      };
      const response = providerForm.id
        ? await api.patch(`/gift-card-trading/admin/providers/${providerForm.id}`, providerPayload)
        : await api.post('/gift-card-trading/admin/providers', providerPayload);
      const providerId = response.data?.data?.id;
      if (providerId && (providerForm.apiKey || providerForm.apiSecret || providerForm.webhookSecret)) {
        await api.put(`/gift-card-trading/admin/providers/${providerId}/secrets`, {
          apiKey: providerForm.apiKey || undefined,
          apiSecret: providerForm.apiSecret || undefined,
          webhookSecret: providerForm.webhookSecret || undefined,
        });
      }
      setProviderForm({ id: '', code: '', name: '', providerType: 'BUYBACK_API', environment: 'SANDBOX', baseUrl: '', apiKey: '', apiSecret: '', webhookSecret: '', isEnabled: false, buybackCapabilitiesConfirmed: false, capabilityAttestation: '', commercialApproval: emptyCommercialApproval, transportConfig: '{}' });
      setStatus(providerForm.isEnabled ? 'Provider enabled. Product listing still remains health- and capability-gated.' : 'Provider saved disabled. A production provider must be contractually authorized, sandbox-tested, settlement-confirmed, and reviewed before any product is enabled.');
      await load();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const saveProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(''); setStatus('');
    try {
      await api.post('/gift-card-trading/admin/products', {
        ...productForm,
        providerId: Number(productForm.providerId),
        rateMaxAgeSeconds: Number(productForm.rateMaxAgeSeconds),
        quoteTtlSeconds: Number(productForm.quoteTtlSeconds),
        exchangeRate: productForm.exchangeRate || null,
        maxFeeNgn: productForm.maxFeeNgn || null,
      });
      setStatus('Product saved disabled. Rates are never invented, and products stay unavailable until capability and rate checks pass.');
      await load();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const saveSecrets = async (providerId: number, event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body: Record<string, string> = {};
    for (const key of ['apiKey', 'apiSecret', 'webhookSecret']) {
      const value = String(form.get(key) ?? '');
      if (value) body[key] = value;
    }
    await run(() => api.put(`/gift-card-trading/admin/providers/${providerId}/secrets`, body), 'Credentials encrypted in WMPC vault. Plaintext is not returned.');
    event.currentTarget.reset();
  };

  const reconciliationRows = Array.isArray(reconciliation) ? reconciliation : (reconciliation as { reports?: Record<string, unknown>[] }).reports ?? [];

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="rounded-3xl bg-slate-950 px-6 py-8 text-white sm:px-9">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-300">Super Admin · Financial controls</p>
        <h1 className="mt-2 text-3xl font-black">Gift Card Trading Management</h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">Provider status, explicit catalogue configuration, status history and wallet-ledger reconciliation. Provider acceptance and card verification do not create available balance; only a confirmed, matched provider settlement can post the idempotent wallet credit.</p>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">{error}</div>}
      {status && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">{status}</div>}

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
        <strong>Release blocker:</strong> the repository has no selected or contract-approved third-party gift-card buyback provider. Reloadly is issuance-only and cannot be used for customer card buyback. The generic REST adapter is an integration contract, not evidence of provider authorization or a live settlement. Keep providers and products disabled until a supported buyback contract, documentation, credentials, legal review, and sandbox settlement evidence are available.
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-xl font-extrabold">Provider registry</h2><p className="mt-1 text-sm text-slate-600">No plaintext secret is shown after save.</p></div><button onClick={() => void load()} className="rounded-lg border px-4 py-2 text-sm font-semibold">Refresh</button></div>
        <div className="mt-4 grid gap-3">{providers.map((provider) => <article key={String(provider.id)} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold">{String(provider.name)} <span className="font-normal text-slate-500">({String(provider.code)})</span></h3><p className="mt-1 text-xs text-slate-600">{String(provider.provider_type)} · {String(provider.environment)} · {String(provider.health_status)} · {provider.is_enabled ? 'enabled' : 'disabled'}</p><p className={`mt-1 text-xs font-semibold ${provider.environment === 'PRODUCTION' ? (provider.commercialSellApproved ? 'text-emerald-700' : 'text-rose-700') : 'text-slate-500'}`}>{provider.environment === 'PRODUCTION' ? (provider.commercialSellApproved ? 'Commercial SELL approval recorded' : 'Commercial SELL approval missing — production stays blocked') : 'Sandbox — approval gate bypassed for test traffic'}</p><p className="mt-1 text-xs text-slate-500">{JSON.stringify(provider.capabilities ?? {})}</p></div><div className="flex gap-2"><button onClick={() => {
            const caps = (provider.capabilities ?? {}) as Record<string, unknown>;
            const storedApproval = (provider.commercialApproval ?? {}) as Partial<CommercialApprovalForm> & { permittedActivities?: string[]; approvedCountries?: string[]; settlementCurrencies?: string[] };
            const toDate = (value?: string) => value ? new Date(value).toISOString().slice(0, 10) : '';
            setProviderForm({
              id: String(provider.id), code: String(provider.code), name: String(provider.name),
              providerType: String(provider.provider_type), environment: String(provider.environment),
              baseUrl: String(provider.base_url ?? ''), apiKey: '', apiSecret: '', webhookSecret: '',
              transportConfig: JSON.stringify(provider.transportConfig ?? {}, null, 2),
              isEnabled: Boolean(provider.is_enabled),
              buybackCapabilitiesConfirmed: Boolean(caps.canQuote && caps.canVerify && caps.canRedeem && caps.canSettle && (caps.canWebhook || caps.canPollStatus)),
              capabilityAttestation: '',
              commercialApproval: {
                nigerianMerchantAccepted: storedApproval.nigerianMerchantAccepted ?? false,
                apiAccessApproved: storedApproval.apiAccessApproved ?? false,
                marketplaceResaleApproved: storedApproval.marketplaceResaleApproved ?? false,
                legalReviewApproved: storedApproval.legalReviewApproved ?? false,
                paymentProcessingApproved: storedApproval.paymentProcessingApproved ?? false,
                permittedActivities: storedApproval.permittedActivities?.join(', ') ?? 'SELL',
                approvedCountries: storedApproval.approvedCountries?.join(', ') ?? '',
                settlementCurrencies: storedApproval.settlementCurrencies?.join(', ') ?? 'NGN',
                providerConfirmationReference: storedApproval.providerConfirmationReference ?? '',
                legalReviewReference: storedApproval.legalReviewReference ?? '',
                paymentApprovalReference: storedApproval.paymentApprovalReference ?? '',
                providerConfirmationDate: toDate(storedApproval.providerConfirmationDate),
                reviewExpiresAt: toDate(storedApproval.reviewExpiresAt),
              },
            });
          }} className="rounded border px-3 py-2 text-xs font-semibold">Edit config</button><button disabled={busy} onClick={() => void run(() => api.post(`/gift-card-trading/admin/providers/${provider.id}/test`), 'Provider test completed; review health and capability details.')} className="rounded border px-3 py-2 text-xs font-semibold disabled:opacity-50">Test connection</button><button disabled={busy} onClick={() => void run(() => api.post(`/gift-card-trading/admin/providers/${provider.id}/sync`), 'Provider catalogue sync completed. Synced items remain disabled until reviewed.')} className="rounded border px-3 py-2 text-xs font-semibold disabled:opacity-50">Sync catalogue</button></div></div>
          <p className="mt-2 text-xs text-slate-600">API key {provider.hasApiKey ? `stored ${String(provider.apiKeyMasked ?? '')}` : 'not stored'} · API secret {provider.hasApiSecret ? `stored ${String(provider.apiSecretMasked ?? '')}` : 'not stored'} · webhook secret {provider.hasWebhookSecret ? `stored ${String(provider.webhookSecretMasked ?? '')}` : 'not stored'}</p>
          <form onSubmit={(e) => void saveSecrets(Number(provider.id), e)} className="mt-4 grid gap-2 sm:grid-cols-3">
            <input name="apiKey" type="password" autoComplete="new-password" placeholder="Replace API key" className="rounded border p-2 text-sm" />
            <input name="apiSecret" type="password" autoComplete="new-password" placeholder="Replace API secret" className="rounded border p-2 text-sm" />
            <input name="webhookSecret" type="password" autoComplete="new-password" placeholder="Replace webhook secret" className="rounded border p-2 text-sm" />
            <button disabled={busy} className="rounded bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 sm:col-span-3">Store supplied credentials securely</button>
          </form>
        </article>)}</div>
        {providers.length === 0 && <p className="mt-5 text-sm text-slate-500">No gift-card trading providers configured.</p>}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={(e) => void saveProvider(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-extrabold">Register a provider (disabled)</h2>
          <p className="text-xs text-slate-500">The generic adapter follows a documented WMPC contract, not an assumed vendor API. Credentials are sent separately into the encrypted vault.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input required value={providerForm.code} onChange={(e) => setProviderForm({ ...providerForm, code: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') })} placeholder="Provider code" className="rounded border p-3 text-sm" />
            <input required value={providerForm.name} onChange={(e) => setProviderForm({ ...providerForm, name: e.target.value })} placeholder="Provider display name" className="rounded border p-3 text-sm" />
            <select value={providerForm.providerType} onChange={(e) => setProviderForm({ ...providerForm, providerType: e.target.value })} className="rounded border p-3 text-sm"><option value="BUYBACK_API">Buyback API</option><option value="RATE_DISCOVERY">Rate discovery only</option><option value="CONTROLLED_DESK">Manual review desk</option></select>
            <select value={providerForm.environment} onChange={(e) => setProviderForm({ ...providerForm, environment: e.target.value })} className="rounded border p-3 text-sm"><option value="SANDBOX">Sandbox</option><option value="PRODUCTION">Production</option></select>
            <input value={providerForm.baseUrl} onChange={(e) => setProviderForm({ ...providerForm, baseUrl: e.target.value })} placeholder="HTTPS provider API base URL" className="rounded border p-3 text-sm sm:col-span-2" />
            <label className="text-xs text-slate-600 sm:col-span-2">Adapter transport settings (auth mode and endpoint path overrides; do not put credentials here)
              <textarea value={providerForm.transportConfig} onChange={(e) => setProviderForm({ ...providerForm, transportConfig: e.target.value })} placeholder={'{\n  "authMode": "OAUTH2_CLIENT_CREDENTIALS",\n  "oauthTokenUrl": "https://auth.provider.example/oauth/token",\n  "paths": { "products": "/v2/products", "quotes": "/v2/quotes" }\n}'} className="mt-1 min-h-28 w-full rounded border p-3 font-mono text-xs" />
            </label>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={providerForm.buybackCapabilitiesConfirmed} onChange={(e) => setProviderForm({ ...providerForm, buybackCapabilitiesConfirmed: e.target.checked })} />I have verified the provider contract and its documentation confirms quoting, verification, customer-card buyback, final cash settlement, and signed webhook/polling capabilities.</label>
            {providerForm.buybackCapabilitiesConfirmed && <textarea required minLength={40} value={providerForm.capabilityAttestation} onChange={(e) => setProviderForm({ ...providerForm, capabilityAttestation: e.target.value })} placeholder="Record the contract/documentation references and settlement guarantee (audited; no secrets)." className="min-h-20 rounded border p-3 text-sm sm:col-span-2" />}
            {providerForm.environment === 'PRODUCTION' && <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              <p className="text-sm font-bold text-amber-950">Production commercial approval (required before enablement)</p>
              <p className="text-xs text-amber-900">Only attest after checking source documents. These references are audit pointers, not uploaded evidence. Customer country support alone does not qualify a Nigerian merchant.</p>
              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                {([
                  ['nigerianMerchantAccepted', 'Provider accepts Windels as a Nigerian-registered merchant'],
                  ['apiAccessApproved', 'Commercial API access explicitly approved'],
                  ['marketplaceResaleApproved', 'Third-party marketplace activity explicitly allowed'],
                  ['legalReviewApproved', 'Legal/compliance review completed'],
                  ['paymentProcessingApproved', 'Payment and settlement route approved'],
                ] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={providerForm.commercialApproval[key]} onChange={(e) => setProviderForm({ ...providerForm, commercialApproval: { ...providerForm.commercialApproval, [key]: e.target.checked } })} />{label}</label>)}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {([
                  ['permittedActivities', 'Permitted Windels activities (SELL, BUY, EXCHANGE, BULK)'],
                  ['approvedCountries', 'Approved countries (ISO-2)'],
                  ['settlementCurrencies', 'Approved settlement currencies (ISO-4217)'],
                ] as const).map(([key, label]) => <label key={key} className="text-xs">{label}<input value={providerForm.commercialApproval[key]} onChange={(e) => setProviderForm({ ...providerForm, commercialApproval: { ...providerForm.commercialApproval, [key]: e.target.value } })} placeholder="comma-separated" className="mt-1 block w-full rounded border p-2" /></label>)}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {([
                  ['providerConfirmationReference', 'Provider email / contract reference'],
                  ['legalReviewReference', 'Legal review reference'],
                  ['paymentApprovalReference', 'Payment approval reference'],
                ] as const).map(([key, label]) => <label key={key} className="text-xs">{label}<input value={providerForm.commercialApproval[key]} onChange={(e) => setProviderForm({ ...providerForm, commercialApproval: { ...providerForm.commercialApproval, [key]: e.target.value } })} className="mt-1 block w-full rounded border p-2" /></label>)}
                <label className="text-xs">Provider confirmation date<input type="date" value={providerForm.commercialApproval.providerConfirmationDate} onChange={(e) => setProviderForm({ ...providerForm, commercialApproval: { ...providerForm.commercialApproval, providerConfirmationDate: e.target.value } })} className="mt-1 block w-full rounded border p-2" /></label>
                <label className="text-xs">Review expiry (optional)<input type="date" value={providerForm.commercialApproval.reviewExpiresAt} onChange={(e) => setProviderForm({ ...providerForm, commercialApproval: { ...providerForm.commercialApproval, reviewExpiresAt: e.target.value } })} className="mt-1 block w-full rounded border p-2" /></label>
              </div>
            </div>}
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={providerForm.isEnabled} onChange={(e) => setProviderForm({ ...providerForm, isEnabled: e.target.checked })} />Enable provider only after approved capability attestation and sandbox verification.</label>
            <input type="password" autoComplete="new-password" value={providerForm.apiKey} onChange={(e) => setProviderForm({ ...providerForm, apiKey: e.target.value })} placeholder="API key (write-only)" className="rounded border p-3 text-sm" />
            <input type="password" autoComplete="new-password" value={providerForm.apiSecret} onChange={(e) => setProviderForm({ ...providerForm, apiSecret: e.target.value })} placeholder="Request signing secret" className="rounded border p-3 text-sm" />
            <input type="password" autoComplete="new-password" value={providerForm.webhookSecret} onChange={(e) => setProviderForm({ ...providerForm, webhookSecret: e.target.value })} placeholder="Webhook signing secret" className="rounded border p-3 text-sm sm:col-span-2" />
          </div>
          <button disabled={busy} className="rounded bg-slate-950 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{providerForm.id ? 'Save provider changes' : 'Register provider'}</button>
        </form>

        <form onSubmit={(e) => void saveProduct(e)} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-extrabold">Configure supported product</h2>
          <p className="text-xs text-slate-500">Catalogue discovery alone never activates a product or writes a rate.</p>
          <select required value={productForm.providerId} onChange={(e) => setProductForm({ ...productForm, providerId: e.target.value })} className="w-full rounded border p-3 text-sm"><option value="">Choose provider</option>{providers.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.name)} ({String(p.code)})</option>)}</select>
          <div className="grid gap-3 sm:grid-cols-2">
            <input required value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} placeholder="Brand" className="rounded border p-3 text-sm" />
            <input required value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} placeholder="Product / card type name" className="rounded border p-3 text-sm" />
            <input required value={productForm.country} onChange={(e) => setProductForm({ ...productForm, country: e.target.value.toUpperCase() })} placeholder="Country code" className="rounded border p-3 text-sm" />
            <input required value={productForm.currency} onChange={(e) => setProductForm({ ...productForm, currency: e.target.value.toUpperCase() })} placeholder="Card currency" className="rounded border p-3 text-sm" />
            <input required value={productForm.cardType} onChange={(e) => setProductForm({ ...productForm, cardType: e.target.value })} placeholder="Provider card type" className="rounded border p-3 text-sm" />
            <select value={productForm.rateSource} onChange={(e) => setProductForm({ ...productForm, rateSource: e.target.value })} className="rounded border p-3 text-sm"><option value="PROVIDER">Provider-sourced rate</option><option value="ADMIN_TABLE">Audited admin rate</option></select>
            <input value={productForm.externalProductCode} onChange={(e) => setProductForm({ ...productForm, externalProductCode: e.target.value })} placeholder="Exact provider product code" className="rounded border p-3 text-sm sm:col-span-2" />
            <input required value={productForm.minValue} onChange={(e) => setProductForm({ ...productForm, minValue: e.target.value })} placeholder="Minimum value" className="rounded border p-3 text-sm" />
            <input required value={productForm.maxValue} onChange={(e) => setProductForm({ ...productForm, maxValue: e.target.value })} placeholder="Maximum value" className="rounded border p-3 text-sm" />
            {productForm.rateSource === 'ADMIN_TABLE' && <input required value={productForm.exchangeRate} onChange={(e) => setProductForm({ ...productForm, exchangeRate: e.target.value })} placeholder="Audited rate (NGN/unit)" className="rounded border p-3 text-sm sm:col-span-2" />}
            <input required value={productForm.serviceFeePercent} onChange={(e) => setProductForm({ ...productForm, serviceFeePercent: e.target.value })} placeholder="Service fee %" className="rounded border p-3 text-sm" />
            <input required value={productForm.reason} onChange={(e) => setProductForm({ ...productForm, reason: e.target.value })} placeholder="Audit reason" className="rounded border p-3 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={productForm.enabled} onChange={(e) => setProductForm({ ...productForm, enabled: e.target.checked })} />Enable product (requires healthy settlement-capable provider and exact supported product code)</label>
          <button disabled={busy || !productForm.providerId} className="rounded bg-slate-950 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Save product configuration</button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-extrabold">Configured products</h2>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="p-2">Brand / product</th><th className="p-2">Region</th><th className="p-2">Rate source</th><th className="p-2">Rate</th><th className="p-2">Availability</th><th className="p-2">Provider</th></tr></thead><tbody>{products.map((p) => <tr key={String(p.id)} className="border-b border-slate-100"><td className="p-2 font-semibold">{String(p.brand)}<small className="block font-normal text-slate-500">{String(p.name)} · {String(p.card_type)}</small></td><td className="p-2">{String(p.country)} / {String(p.currency)}</td><td className="p-2">{String(p.rate_source)}</td><td className="p-2">{p.exchange_rate == null ? '—' : String(p.exchange_rate)}</td><td className="p-2">{String(p.availability_status)} {p.is_enabled ? '· enabled' : '· disabled'}</td><td className="p-2">{String((p.provider as Record<string, unknown> | undefined)?.code ?? '')}</td></tr>)}</tbody></table></div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold">Redemption monitoring</h2><p className="text-sm text-slate-600">Sensitive card codes are never returned in this console.</p></div><button disabled={busy} onClick={() => void run(() => api.post('/gift-card-trading/admin/reconciliation/run'), 'Reconciliation sweep finished.')} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Run reconciliation</button></div>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="p-2">Redemption</th><th className="p-2">Customer</th><th className="p-2">Status</th><th className="p-2">Card</th><th className="p-2">Quoted net</th><th className="p-2">Provider ref</th><th className="p-2">Action</th></tr></thead><tbody>{redemptions.map((r) => <tr key={String(r.redemption_uid)} className="border-b border-slate-100"><td className="p-2 font-semibold">{String(r.redemption_uid)}<small className="block text-slate-500">{String(r.masked_code ?? '')}</small></td><td className="p-2">{String((r.user as Record<string, unknown> | undefined)?.email ?? r.user_id)}</td><td className="p-2">{String(r.status)}</td><td className="p-2">{String((r.product as Record<string, unknown> | undefined)?.brand ?? '')} · {String(r.requested_card_amount)}</td><td className="p-2">₦{String(r.net_payout_ngn)}</td><td className="p-2">{String(r.provider_reference ?? '—')}</td><td className="p-2"><button disabled={busy || ['SETTLED', 'REJECTED', 'CANCELLED'].includes(String(r.status))} onClick={() => void run(() => api.post(`/gift-card-trading/admin/redemptions/${r.redemption_uid}/transition`, { nextStatus: 'UNDER_REVIEW', reason: 'Administrative review requested' }), 'Redemption flagged for review.')} className="rounded border px-2 py-1 text-xs disabled:opacity-50">Review</button></td></tr>)}</tbody></table></div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-extrabold">Provider settlement reconciliation</h2>
        <div className="mt-3 space-y-2">{reconciliationRows.map((r, i) => <div key={String(r.reconciliation_uid ?? i)} className="flex flex-wrap justify-between gap-2 rounded-lg bg-slate-50 p-3 text-sm"><span>{String(r.reconciliation_uid ?? r.redemptionUid ?? 'Reconciliation')} · {String(r.redemption_id ?? '')}</span><strong>{String(r.status ?? r.reconciliation ?? '')}</strong></div>)}{reconciliationRows.length === 0 && <p className="text-sm text-slate-500">No reconciliation discrepancies reported.</p>}</div>
      </section>
    </div>
  );
}

export default function Page() {
  return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><GiftCardTradingAdmin /></DashboardLayout></ProtectedRoute>;
}
