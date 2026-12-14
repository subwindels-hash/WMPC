'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api, { AUTH_SESSION_CLEARED_EVENT, getAccessToken } from '@/lib/api';

interface KeyRecord { id: number; name: string; key_prefix: string; scopes: string[]; environment: string; is_active: boolean; rotated_at?: string | null; last_used_at?: string | null }
interface HookRecord { id: number; url: string; events: string[]; is_active: boolean }
interface UsageRecord {
  api_keys: Array<{ id: number; name: string; environment: string; is_active: boolean; last_used_at: string | null }>;
  cards_issued: { total: number; by_environment: Record<string, number> };
  redemptions_7d: Array<{ status: string; count: number; total_amount: number }>;
  webhook_deliveries_7d: Record<string, number>;
}
// Never keep server-only fields (key_hash, webhook secret) in component state.
const publicKeyRecord = (key: KeyRecord): KeyRecord => ({ id: key.id, name: key.name, key_prefix: key.key_prefix, scopes: key.scopes ?? [], environment: key.environment ?? 'SANDBOX', is_active: key.is_active, rotated_at: key.rotated_at ?? null, last_used_at: key.last_used_at ?? null });

const GIFT_SCOPES = [
  { id: 'gift_cards:read', label: 'gift_cards:read — card details, balance, validate, transactions' },
  { id: 'gift_cards:write', label: 'gift_cards:write — issue and cancel cards, create sandbox test cards' },
  { id: 'gift_cards:redeem', label: 'gift_cards:redeem — redeem value (most sensitive)' },
  { id: 'gift_cards:refund', label: 'gift_cards:refund — reverse (refund) a redemption you performed' },
  { id: 'developers:read', label: 'developers:read — read your developer profile' },
  { id: 'sms:read', label: 'sms:read — SMS quotes, status, balance and validation' },
  { id: 'sms:write', label: 'sms:write — submit SMS campaigns and manage contacts' },
];
const HOOK_EVENTS = ['gift_card.created', 'gift_card.activated', 'gift_card.redeemed', 'gift_card.balance_changed', 'gift_card.cancelled', 'gift_card.expired', 'gift_card.refunded'];

const SECTION = 'scroll-mt-20';
const H2 = 'mt-10 text-xl font-bold';
const P = 'mt-3 text-sm leading-6 text-slate-700';
const CODE = 'mt-3 overflow-x-auto rounded-lg bg-[#18212f] p-4 font-mono text-xs leading-relaxed text-slate-100';

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section id={id} className={`${SECTION} min-w-0`}><h2 className={H2}>{title}</h2>{children}</section>;
}

export default function DeveloperPortal() {
  const [keys, setKeys] = useState<KeyRecord[]>([]);
  const [hooks, setHooks] = useState<HookRecord[]>([]);
  const [usage, setUsage] = useState<UsageRecord | null>(null);
  const [me, setMe] = useState<{ approved_for_production: boolean; production_access_requested_at: string | null; organization_name: string | null } | null>(null);
  const [keyName, setKeyName] = useState('');
  const [keyEnv, setKeyEnv] = useState<'SANDBOX' | 'PRODUCTION'>('SANDBOX');
  const [keyScopes, setKeyScopes] = useState<string[]>(['gift_cards:read']);
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [rawHookSecret, setRawHookSecret] = useState<string | null>(null);
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<string[]>(['gift_card.created', 'gift_card.redeemed']);
  const [orgName, setOrgName] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    if (!getAccessToken()) return;
    try {
      const [k, h, u, m] = await Promise.all([
        api.get('/developer/api-keys'),
        api.get('/developer/webhooks'),
        api.get('/developer/usage'),
        api.get('/developers/me/session'),
      ]);
      setKeys(((k.data.data as KeyRecord[]) ?? []).map(publicKeyRecord));
      setHooks((h.data.data as HookRecord[]) ?? []);
      setUsage((u.data.data as UsageRecord) ?? null);
      setMe(m.data.data as typeof me);
    } catch {
      setError('Unable to load your developer workspace. Sign in again or contact support.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    const clear = () => { setAuthenticated(false); setKeys([]); setHooks([]); setUsage(null); setMe(null); setRawKey(null); setRawHookSecret(null); };
    window.addEventListener(AUTH_SESSION_CLEARED_EVENT, clear);
    if (getAccessToken()) { setAuthenticated(true); if (active) void load(); }
    return () => { active = false; window.removeEventListener(AUTH_SESSION_CLEARED_EVENT, clear); };
  }, [load]);

  async function createKey(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setStatus(''); setRawKey(null);
    try {
      const { data } = await api.post('/developer/api-keys', { name: keyName.trim(), scopes: keyScopes, environment: keyEnv });
      const result = data.data as { apiKey: KeyRecord; rawKey: string };
      if (!result.apiKey || typeof result.rawKey !== 'string') throw new Error('Unexpected response');
      setKeys((current) => [publicKeyRecord(result.apiKey), ...current]);
      setRawKey(result.rawKey); setKeyName('');
    } catch { setError('Unable to create a key. Check your session and try again.'); }
    finally { setBusy(false); }
  }

  async function rotateKey(id: number) {
    setBusy(true); setError(''); setStatus(''); setRawKey(null);
    try {
      const { data } = await api.post(`/developer/api-keys/${id}/rotate`);
      const result = data.data as { apiKey: KeyRecord; rawKey: string };
      setKeys((current) => current.map((k) => (k.id === id ? publicKeyRecord(result.apiKey) : k)));
      setRawKey(result.rawKey);
      setStatus('Credential rotated. Update your integration with the new secret now.');
    } catch { setError('Unable to rotate the key.'); }
    finally { setBusy(false); }
  }

  async function revokeKey(id: number) {
    setBusy(true); setError(''); setRawKey(null);
    try {
      await api.delete(`/developer/api-keys/${id}`);
      setKeys((current) => current.map((key) => (key.id === id ? { ...key, is_active: false } : key)));
      setStatus('Credential revoked. It is rejected immediately.');
    } catch { setError('Unable to revoke the key.'); }
    finally { setBusy(false); }
  }

  async function createHook(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setStatus(''); setRawHookSecret(null);
    try {
      const { data } = await api.post('/developer/webhooks', { url: hookUrl.trim(), events: hookEvents });
      const result = data.data as { webhook: HookRecord; secret: string };
      setHooks((current) => [{ id: result.webhook.id, url: result.webhook.url, events: result.webhook.events, is_active: result.webhook.is_active }, ...current]);
      setRawHookSecret(result.secret);
      setHookUrl('');
    } catch { setError('Unable to register the webhook endpoint.'); }
    finally { setBusy(false); }
  }

  async function disableHook(id: number) {
    setBusy(true); setError(''); setStatus('');
    try {
      await api.delete(`/developer/webhooks/${id}`);
      setHooks((current) => current.map((h) => (h.id === id ? { ...h, is_active: false } : h)));
      setStatus('Webhook endpoint disabled. Pending deliveries for it are dead-lettered.');
    } catch { setError('Unable to disable the webhook endpoint.'); }
    finally { setBusy(false); }
  }

  async function rotateHookSecret(id: number) {
    setBusy(true); setError(''); setStatus(''); setRawHookSecret(null);
    try {
      const { data } = await api.post(`/developer/webhooks/${id}/rotate-secret`);
      setRawHookSecret((data.data as { secret: string }).secret);
      setStatus('Signing secret rotated. Update your receiver before the next delivery.');
    } catch { setError('Unable to rotate the signing secret.'); }
    finally { setBusy(false); }
  }

  async function requestProduction(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setStatus('');
    try {
      const { data } = await api.post('/developer/production-access', orgName.trim() ? { organization_name: orgName.trim() } : {});
      setMe((prev) => ({ ...(prev ?? { approved_for_production: false, organization_name: null }), ...(data.data as object) } as typeof me));
      setStatus('Production access requested. An administrator will review your application.');
    } catch { setError('Unable to submit the production access request.'); }
    finally { setBusy(false); }
  }

  return <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
    <header className="space-y-2">
      <h1 className="text-3xl font-bold">WMPC Developer Portal</h1>
      <p className="text-sm leading-6 text-slate-700">Integrate the WMPC Gift Card system into your own applications through the documented public API. Gift card balances and transactions are the same authoritative records the marketplace uses — there is no separate wallet or redemption engine.</p>
      <p className="text-sm text-slate-700">Building a messaging integration? Read the <Link href="/developer/sms" className="font-semibold underline">Bulk SMS API guide</Link>. Its sandbox only validates input and never sends a message.</p>
      <nav aria-label="Portal sections" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {[['getting-started', 'Getting Started'], ['gift-card-api', 'Gift Card API'], ['authentication', 'Authentication & API Keys'], ['sandbox', 'Sandbox / Test Environment'], ['examples', 'Code Examples'], ['webhooks', 'Webhooks & Events'], ['errors', 'Error Codes'], ['rate-limits', 'Rate Limits & Quotas'], ['versioning', 'Versioning'], ['production', 'Production Access']].map(([id, label]) =>
          <Link key={id} href={`#${id}`} className="underline">{label}</Link>)}
      </nav>
    </header>

    {/* ---------------- Getting Started ---------------- */}
    <Section id="getting-started" title="Getting Started">
      <ol className={`${P} list-decimal space-y-2 pl-5`}>
        <li><Link href="/login" className="font-semibold underline">Sign in</Link> (or register) a WMPC account.</li>
        <li>Create a <strong>SANDBOX</strong> API key below with the scopes your integration needs. Save the secret — it is shown once.</li>
        <li>Call <code className="rounded bg-slate-100 px-1">GET /api/v1/developers/me</code> with your key to verify access.</li>
        <li>Issue a test card, validate, redeem and cancel in sandbox. Register a webhook endpoint to receive signed events.</li>
        <li>Request production access when your integration is ready; an administrator reviews and activates it.</li>
      </ol>
    </Section>

    {/* ---------------- Gift Card API ---------------- */}
    <Section id="gift-card-api" title="Gift Card API Documentation">
      <p className={P}><Link href="/developer/licensing/v1" className="font-semibold underline">Licensing API v1</Link> — explore the <Link href="/developer/licensing/v1#sdk" className="font-semibold underline">SDK catalogue</Link>, sandbox commands and decision simulator.</p>
      <p className={P}>The complete reviewed contract — request/response schemas, parameters and copy-ready examples — is in the <Link href="/developer/api" className="font-semibold underline">API Documentation</Link>. An importable OpenAPI artifact is served at <code className="rounded bg-slate-100 px-1">/developer/api/openapi.json</code> (usable in Postman, Swagger UI and similar tools).</p>
      <div className={`${CODE} whitespace-pre`}>{`POST   /api/v1/gift-cards                          issue a card (Idempotency-Key required)
GET    /api/v1/gift-cards/{id}                  permitted card details (never the code)
GET    /api/v1/gift-cards/{id}/balance          remaining balance
POST   /api/v1/gift-cards/redeem                redeem by card_id or presented code (Idempotency-Key)
POST   /api/v1/gift-cards/validate              eligibility check (no mutation)
GET    /api/v1/gift-cards/transactions          authorized history (cursor pagination)
POST   /api/v1/gift-cards/{id}/cancel           cancel a card you issued
POST   /api/v1/gift-cards/redemptions/{ref}/reverse   reverse a redemption you performed
POST   /api/v1/gift-cards/sandbox/test-cards    provision sandbox scenario cards
GET    /api/v1/developers/me                    your account and API access info`}</div>
      <p className={P}><strong>Visibility rules.</strong> By card id you can only act on cards your application issued — any other id (including other applications&rsquo; cards and customer cards) returns an indistinguishable <code className="rounded bg-slate-100 px-1">404 NOT_FOUND</code>, so ids cannot be enumerated. To redeem a card a holder presents, send its secret <code className="rounded bg-slate-100 px-1">code</code> (and <code className="rounded bg-slate-100 px-1">pin</code> when set): that authorizes <em>validate</em> and <em>redeem</em> only, never read-by-id or cancellation, and never for a card assigned to a WMPC account.</p>
    </Section>

    {/* ---------------- Authentication + keys (interactive) ---------------- */}
    <Section id="authentication" title="Authentication and API Keys">
      <p className={P}>Authenticate every server-to-server request with your API key:</p>
      <div className={`${CODE} whitespace-pre`}>{`Authorization: Bearer wmck_your_api_key
# — or —
X-API-Key: wmck_your_api_key`}</div>
      <p className={P}>Keys are stored as SHA-256 hashes. Secrets are displayed <strong>only</strong> at creation and rotation — never in responses, browser storage or logs. Least-privilege scopes apply per route; rotate immediately if a secret is compromised, or revoke it for instant cutoff. Sandbox and production credentials are separate: a sandbox key can never reach production records.</p>
      {!authenticated
        ? <p className={P}><Link href="/login" className="font-semibold underline">Sign in</Link> to manage keys and webhooks.</p>
        : <div className="mt-4 space-y-4">
          <form onSubmit={createKey} className="space-y-3 rounded-xl border border-slate-300 p-4">
            <h3 className="font-semibold">Create an API key</h3>
            <label className="block text-sm font-semibold">Integration name
              <input className="mt-2 block w-full rounded border border-slate-400 p-3 font-normal" placeholder="e.g. checkout-service" value={keyName} onChange={(e) => setKeyName(e.target.value)} required /></label>
            <fieldset className="text-sm"><legend className="font-semibold">Environment</legend>
              <label className="mr-4 inline-flex items-center gap-2"><input type="radio" name="env" checked={keyEnv === 'SANDBOX'} onChange={() => setKeyEnv('SANDBOX')} /> Sandbox (test data only)</label>
              <label className="inline-flex items-center gap-2"><input type="radio" name="env" checked={keyEnv === 'PRODUCTION'} onChange={() => setKeyEnv('PRODUCTION')} /> Production (requires approval)</label>
            </fieldset>
            <fieldset className="text-sm"><legend className="font-semibold">Scopes</legend>
              {GIFT_SCOPES.map((s) => <label key={s.id} className="flex items-center gap-2 py-1"><input type="checkbox" checked={keyScopes.includes(s.id)} onChange={(e) => setKeyScopes((cur) => e.target.checked ? [...cur, s.id] : cur.filter((x) => x !== s.id))} /> {s.label}</label>)}
            </fieldset>
            <button type="submit" disabled={busy || !keyName.trim()} className="rounded bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">Create key</button>
          </form>

          {rawKey && <div className="space-y-3 rounded border border-amber-400 bg-amber-50 p-4" role="status">
            <p className="text-sm font-bold">Save this secret now — it is shown only in this response.</p>
            <code className="block break-all text-sm">{rawKey}</code>
            <p className="text-sm">Held only in this page’s memory, never browser storage. If lost, rotate or revoke the key.</p>
            <button type="button" className="rounded border border-slate-500 px-3 py-2 text-sm font-semibold" onClick={() => setRawKey(null)}>Dismiss secret</button>
          </div>}

          <h3 className="font-semibold">Your API keys ({keys.length})</h3>
          <ul className="space-y-2">{keys.map((key) => <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 p-3 text-sm">
            <div className="min-w-0 break-all"><strong>{key.name}</strong> · {key.key_prefix}… · {key.environment} · {key.is_active ? 'Active' : 'Revoked'}
              <p className="mt-1 text-xs text-slate-600">Scopes: {key.scopes?.join(', ') || 'none'}{key.last_used_at ? ` · last used ${key.last_used_at.slice(0, 10)}` : ''}{key.rotated_at ? ` · rotated ${key.rotated_at.slice(0, 10)}` : ''}</p></div>
            <div className="flex gap-2">
              {key.is_active && <button type="button" disabled={busy} onClick={() => rotateKey(key.id)} className="rounded border border-slate-400 px-3 py-2 font-semibold disabled:opacity-50">Rotate</button>}
              {key.is_active && <button type="button" disabled={busy} onClick={() => revokeKey(key.id)} className="rounded border border-red-500 px-3 py-2 font-semibold text-red-800 disabled:opacity-50" aria-label={`Revoke ${key.name}`}>Revoke</button>}
            </div>
          </li>)}</ul>
          {!keys.length && <p className="text-sm text-slate-600">No API keys yet.</p>}
        </div>}
    </Section>

    {/* ---------------- Sandbox ---------------- */}
    <Section id="sandbox" title="Sandbox / Test Environment">
      <p className={P}>Sandbox keys create <strong>SANDBOX</strong> cards. They live in the same engine but can never affect production balances, ledgers or analytics. Requests with a sandbox credential carrying <code className="rounded bg-slate-100 px-1">X-WMPC-Environment: production</code> are refused.</p>
      <p className={P}><strong>Provision deterministic test cards</strong> with a single call using a sandbox key (the response returns test codes and the test PIN — sandbox data only):</p>
      <div className={`${CODE} whitespace-pre`}>{`curl --request POST 'https://api.your-deployment.example/api/v1/gift-cards/sandbox/test-cards' \\
  --header 'Authorization: Bearer wmck_your_sandbox_key'

# → 8 scenario cards: ACTIVE · LOW_BALANCE · EXPIRED · CANCELLED · SUSPENDED
#   PIN_PROTECTED (pin "1234") · USD_CURRENCY · ASSIGNED_TO_ACCOUNT`}</div>
      <p className={P}><strong>Simulate service failures</strong> without touching data by adding
        <code className="rounded bg-slate-100 px-1">X-WMPC-Simulate: service_unavailable | timeout | rate_limited | internal_error</code>
        to any request made with a sandbox key (503 / 504 / 429 / 500). Production credentials are refused.</p>
      <p className={P}>Exercise these scenarios during integration — each is covered by WMPC’s automated integration tests:</p>
      <ul className={`${P} list-disc space-y-1 pl-5`}>
        <li><strong>Successful redemption</strong> — redeem part of a sandbox card’s balance (status PARTIAL), then the remainder (COMPLETED).</li>
        <li><strong>Insufficient balance</strong> — an amount above the remaining balance fails with <code>INSUFFICIENT_BALANCE</code>; <code>validate</code> reports it without side effects.</li>
        <li><strong>Invalid card</strong> — an unknown id returns <code>NOT_FOUND</code> (identical for unauthorized ids — no enumeration).</li>
        <li><strong>Expired / cancelled cards</strong> — <code>GIFT_CARD_EXPIRED</code> / <code>GIFT_CARD_CANCELLED</code>.</li>
        <li><strong>Duplicate requests</strong> — repeat a redemption with the same <code>Idempotency-Key</code>: the original response returns unchanged with <code>Idempotent-Replay: true</code>; no second ledger entry.</li>
        <li><strong>Permission failures</strong> — a read-only key redeeming fails with <code>INSUFFICIENT_SCOPE</code>; invalid credentials fail with <code>401</code>.</li>
        <li><strong>Assigned cards</strong> — a card assigned to a WMPC account fails with <code>GIFT_CARD_OWNERSHIP</code> unless redeemed by that account.</li>
        <li><strong>Reversals</strong> — reverse a redemption (partial or full) and verify the balance is restored once; over-reversal fails with <code>REVERSAL_EXCEEDS_REDEMPTION</code> and a repeat with <code>ALREADY_REVERSED</code>.</li>
        <li><strong>Service errors</strong> — conflicts under concurrency return <code>409 GIFT_CARD_BALANCE_RACE</code>; retry safely with the same idempotency key. Use <code>X-WMPC-Simulate</code> for deterministic 5xx/429 handling.</li>
        <li><strong>Permission failures</strong> — a read-only key redeeming fails with <code>INSUFFICIENT_SCOPE</code>; 10 unrecognised codes in 15 minutes return <code>429 CODE_ATTEMPTS_EXCEEDED</code>; invalid credentials fail with <code>401</code>.</li>
      </ul>
    </Section>

    {/* ---------------- Examples ---------------- */}
    <Section id="examples" title="Code Examples and SDKs">
      <p className={P}>Issue a card (cURL):</p>
      <div className={`${CODE} whitespace-pre`}>{`curl --request POST 'https://api.your-deployment.example/api/v1/gift-cards' \\
  --header 'Authorization: Bearer wmck_your_sandbox_key' \\
  --header 'Content-Type: application/json' \\
  --header 'Idempotency-Key: order-2026-10-23-0001' \\
  --data '{"amount": 25000, "currency": "NGN", "recipient_email": "recipient@example.test"}'`}</div>
      <p className={P}>Redeem with JavaScript / TypeScript (fetch):</p>
      <div className={`${CODE} whitespace-pre`}>{`const response = await fetch('https://api.your-deployment.example/api/v1/gift-cards/redeem', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer wmck_your_sandbox_key',
    'Content-Type': 'application/json',
    'Idempotency-Key': crypto.randomUUID(), // one key per logical redemption
  },
  body: JSON.stringify({ card_id: 4125, amount: 3000 }),
});
const result = await response.json();
if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Request failed');
console.log(result.data.transaction_reference);`}</div>
      <p className={P}>Validate with Python (requests):</p>
      <div className={`${CODE} whitespace-pre`}>{`import requests

response = requests.post(
    "https://api.your-deployment.example/api/v1/gift-cards/validate",
    headers={"Authorization": "Bearer wmck_your_sandbox_key"},
    json={"card_id": 4125, "amount": 3000, "currency": "NGN"},
    timeout=15,
)
data = response.json()["data"]
if not data["valid"]:
    print("reject:", data["code"])   # e.g. INSUFFICIENT_BALANCE`}</div>
      <p className={P}>Generate typed clients from the OpenAPI artifact (<code className="rounded bg-slate-100 px-1">/developer/api/openapi.json</code>) with your preferred tooling (openapi-generator, orval, …). WMPC publishes reviewed TypeScript/Python/PHP/Java/.NET reference clients under <Link href="/developer/api" className="underline">API Documentation</Link>.</p>
    </Section>

    {/* ---------------- Webhooks (interactive) ---------------- */}
    <Section id="webhooks" title="Webhooks and Events">
      <p className={P}>Register a public HTTPS endpoint (plain HTTP is accepted only for localhost-style receivers outside production; private, loopback and link-local destinations are refused) to receive signed gift-card events. Supported events mirror the real implementation — you only receive what actually happens:</p>
      <div className={`${CODE} whitespace-pre`}>{HOOK_EVENTS.join('\n')}</div>
      <p className={P}>Each delivery carries:</p>
      <div className={`${CODE} whitespace-pre`}>{`X-WMPC-Event-Id      evt_…   (stable across retries — dedupe on this)
X-WMPC-Event-Type    gift_card.redeemed
X-WMPC-Timestamp     2026-10-23T10:15:00.000Z   (signed)
X-WMPC-Delivery      1
X-WMPC-Signature     v1=<hex>  HMAC-SHA256(secret, timestamp + "." + raw_body)`}</div>
      <p className={P}>Verify the signature and reject timestamps older than 5 minutes (replay protection). Failed deliveries retry with backoff (8 attempts across 24h); duplicates share the same event id. Payloads never include card codes, PINs or credentials.</p>
      <div className={`${CODE} whitespace-pre`}>{`// Node — verify a delivery
const crypto = require('crypto');
function verify(rawBody, timestamp, signature, secret) {
  const age = Math.abs(Date.now() - Date.parse(timestamp));
  if (age > 5 * 60 * 1000) return false; // replay window
  const expected = crypto.createHmac('sha256', secret)
    .update(timestamp + '.' + rawBody).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}`}</div>
      {!authenticated ? null : <form onSubmit={createHook} className="mt-4 space-y-3 rounded-xl border border-slate-300 p-4">
        <h3 className="font-semibold">Register a webhook endpoint</h3>
        <label className="block text-sm font-semibold">HTTPS endpoint URL
          <input className="mt-2 block w-full rounded border border-slate-400 p-3 font-normal" placeholder="https://your-app.example/hooks/wmpc" value={hookUrl} onChange={(e) => setHookUrl(e.target.value)} type="url" required /></label>
        <fieldset className="text-sm"><legend className="font-semibold">Events</legend>
          {HOOK_EVENTS.map((ev) => <label key={ev} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={hookEvents.includes(ev)} onChange={(e) => setHookEvents((cur) => e.target.checked ? [...cur, ev] : cur.filter((x) => x !== ev))} /> {ev}</label>)}
        </fieldset>
        <button type="submit" disabled={busy || !hookUrl.trim()} className="rounded bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">Register endpoint</button>
      </form>}
      {rawHookSecret && <div className="space-y-3 rounded border border-amber-400 bg-amber-50 p-4" role="status">
        <p className="text-sm font-bold">Webhook signing secret — shown once. Store it to verify deliveries.</p>
        <code className="block break-all text-sm">{rawHookSecret}</code>
        <button type="button" className="rounded border border-slate-500 px-3 py-2 text-sm font-semibold" onClick={() => setRawHookSecret(null)}>Dismiss secret</button>
      </div>}
      {authenticated && <ul className="mt-3 space-y-2">{hooks.map((h) => <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-200 p-3 text-sm"><div className="min-w-0 break-all"><strong>{h.url}</strong>
        <p className="mt-1 text-xs text-slate-600">{h.events.join(', ') || 'all subscribed events'} · {h.is_active ? 'Active' : 'Disabled'}</p></div>
        {h.is_active && <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => rotateHookSecret(h.id)} className="rounded border border-slate-400 px-3 py-2 font-semibold disabled:opacity-50">Rotate secret</button>
          <button type="button" disabled={busy} onClick={() => disableHook(h.id)} className="rounded border border-red-500 px-3 py-2 font-semibold text-red-800 disabled:opacity-50" aria-label={`Disable ${h.url}`}>Disable</button>
        </div>}</li>)}</ul>}
    </Section>

    {/* ---------------- Errors ---------------- */}
    <Section id="errors" title="Error Codes and Troubleshooting">
      <p className={P}>Errors return <code className="rounded bg-slate-100 px-1">{"{ success: false, error: { code, message } }"}</code> with conventional HTTP status codes.</p>
      <div className="mt-3 overflow-x-auto"><table className="min-w-full border-collapse text-left text-sm">
        <thead><tr className="border-b border-slate-400"><th className="p-2">HTTP</th><th className="p-2">Code</th><th className="p-2">Meaning / fix</th></tr></thead>
        <tbody className="align-top">
          {[
            ['400', 'IDEMPOTENCY_KEY_REQUIRED / INVALID_IDEMPOTENCY_KEY', 'Send an Idempotency-Key (8–128 chars of [A-Za-z0-9._:-]) on issuance and redemption.'],
            ['400', 'INVALID_AMOUNT / INVALID_CURRENCY', 'Positive amount; 3-letter ISO currency code.'],
            ['401', 'INVALID_API_KEY', 'Missing, unknown or revoked credential. Rotate if compromised.'],
            ['403', 'INSUFFICIENT_SCOPE', 'The key lacks the required scope for this route.'],
            ['403', 'ENVIRONMENT_FORBIDDEN', 'Sandbox/production mismatch between credential and record.'],
            ['403', 'PRODUCTION_ACCESS_NOT_APPROVED', 'Production calls need an approved application (see Production Access).'],
            ['403', 'ISSUANCE_NOT_ENABLED', 'Production issuance is off until WMPC enables it for your account.'],
            ['403', 'API_ACCESS_DISABLED / SANDBOX_ACCESS_DISABLED', 'WMPC switched off API or sandbox access for your account; contact support.'],
            ['403', 'DAILY_ISSUANCE_LIMIT_EXCEEDED', 'Issuing today would exceed your configured daily limit.'],
            ['403', 'HTTPS_REQUIRED', 'Production only accepts HTTPS requests (credentials never travel in plaintext).'],
            ['402', 'INSUFFICIENT_FUNDS / ISSUANCE_FUNDING_REQUIRED', 'Production issuance is funded from your WMPC wallet — top it up first.'],
            ['400', 'CURRENCY_NOT_ALLOWED / ISSUANCE_LIMIT_EXCEEDED', 'Currency or amount outside the configured issuance rules.'],
            ['403', 'GIFT_CARD_OWNERSHIP', 'The card is assigned to a WMPC account and can only be redeemed by its owner.'],
            ['409', 'GIFT_CARD_ASSIGNED', 'Assigned cards cannot be cancelled through the API; ask WMPC support.'],
            ['409', 'GIFT_CARD_CANCELLED / GIFT_CARD_EXPIRED / GIFT_CARD_SUSPENDED', 'Value cannot be restored to a card in this state.'],
            ['400/409', 'REVERSAL_EXCEEDS_REDEMPTION / ALREADY_REVERSED / REVERSAL_WINDOW_EXPIRED', 'Reversals restore at most the original redemption, once, within 180 days.'],
            ['403', 'SANDBOX_ONLY', 'Test-card provisioning requires a sandbox credential.'],
            ['429', 'CODE_ATTEMPTS_EXCEEDED', '10 unrecognised card codes from this credential in 15 minutes — wait before retrying.'],
            ['404', 'NOT_FOUND', 'Card not found or not visible to this credential (uniform response — no enumeration).'],
            ['409', 'GIFT_CARD_BALANCE_RACE', 'Concurrent change; retry with the same Idempotency-Key.'],
            ['409', 'INVALID_TRANSITION', 'Lifecycle rules forbid this (e.g. cancelling a redeemed card).'],
            ['409', 'IDEMPOTENCY_IN_PROGRESS', 'Duplicate arrived mid-execution; retry shortly.'],
            ['422', 'IDEMPOTENCY_KEY_REUSE', 'Same key with a different body — use a fresh key per logical operation.'],
            ['429', 'RATE_LIMITED / QUOTA_EXCEEDED', 'Back off per the Retry-After header; daily quota needs an admin increase.'],
          ].map(([http, code, meaning]) => <tr key={code} className="border-b border-slate-200"><td className="p-2 font-mono">{http}</td><td className="p-2 font-mono text-xs">{code}</td><td className="p-2">{meaning}</td></tr>)}
        </tbody>
      </table></div>
    </Section>

    {/* ---------------- Rate limits ---------------- */}
    <Section id="rate-limits" title="API Usage, Rate Limits and Quotas">
      <p className={P}>Default limits: <strong>60 requests/minute</strong> per credential (admin-configurable), plus optional daily quotas. Redemption endpoints are additionally rate-limited to slow gift-card code guessing. Every response reports the live budget through <code className="rounded bg-slate-100 px-1">RateLimit-*</code> headers — follow those rather than hard-coding.</p>
      {!authenticated || !usage ? null : <div className="mt-4 rounded-xl border border-slate-300 p-4 text-sm">
        <h3 className="font-semibold">Your usage (last 7 days)</h3>
        <p className="mt-2">Cards issued: {usage.cards_issued.total} ({Object.entries(usage.cards_issued.by_environment).map(([env, n]) => `${env}: ${n}`).join(', ') || 'none'})</p>
        <p>Redemptions: {usage.redemptions_7d.map((r) => `${r.status}: ${r.count} (${r.total_amount})`).join(', ') || 'none'}</p>
        <p>Webhook deliveries: {Object.entries(usage.webhook_deliveries_7d).map(([s, n]) => `${s}: ${n}`).join(', ') || 'none'}</p>
        <p className="mt-2 text-xs text-slate-600">Per-key last-used times are listed in Authentication and API Keys above. Administrators configure limits under Super Admin → Gift Card API.</p>
      </div>}
    </Section>

    {/* ---------------- Versioning ---------------- */}
    <Section id="versioning" title="API Versioning and Changelog">
      <p className={P}>All endpoints live under <code className="rounded bg-slate-100 px-1">/api/v1</code>. Backward-incompatible changes will ship under a new version prefix; v1 fields are only added, never removed. The reviewed reference at <Link href="/developer/api" className="underline">API Documentation</Link> is the source of truth for supported operations.</p>
      <ul className={`${P} list-disc space-y-1 pl-5`}>
        <li><strong>1.0</strong> — Gift Card Public API: issuance, retrieval, balance, validation, redemption, transactions, cancellation, developer profile; signed webhooks; idempotent financial operations.</li>
        <li><strong>1.1</strong> — Per-application data scoping (issuer-only access by id), holder access by presented code, redemption reversals, sandbox test-card provisioning and failure simulation, webhook secret rotation and endpoint disable, wallet-funded production issuance with configured limits.</li>
      </ul>
    </Section>

    {/* ---------------- Production ---------------- */}
    <Section id="production" title="Production Access and Support">
      <p className={P}>Production credentials are separate from sandbox and only work after an administrator approves your application. Approval is independent per environment — sandbox testing continues regardless of the review.</p>
      <p className={P}><strong>Production issuance is wallet-funded.</strong> Enablement is granted by WMPC per application; the face value of every production card is debited from your WMPC wallet (with a ledger entry) in the same transaction that creates the card, and unredeemed value is returned to that wallet if you cancel the card. Configure per-card and per-day limits and allowed currencies with WMPC before going live — the live values are returned by <code className="rounded bg-slate-100 px-1">GET /api/v1/developers/me</code>.</p>
      <p className={P}>Issuance, sandbox access and overall API access are three independent switches an administrator can change at any time; switches and limits are visible in the response of <code className="rounded bg-slate-100 px-1">GET /api/v1/developers/me</code> under <code className="rounded bg-slate-100 px-1">access</code>.</p>
      {!authenticated ? <p className={P}><Link href="/login" className="font-semibold underline">Sign in</Link> to request production access.</p> : me?.approved_for_production
        ? <p className={`${P} font-semibold text-green-800`}>Your application is approved for production access.</p>
        : <form onSubmit={requestProduction} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="min-w-0 flex-1 text-sm font-semibold">Organization name (optional)
            <input className="mt-2 block w-full rounded border border-slate-400 p-3 font-normal" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Example Integrations Ltd" /></label>
          <button type="submit" disabled={busy} className="rounded bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{me?.production_access_requested_at ? 'Re-request production access' : 'Request production access'}</button>
          {me?.production_access_requested_at && <p className="w-full text-sm text-slate-600">Requested on {me.production_access_requested_at.slice(0, 10)} — awaiting review.</p>}
        </form>}
      <p className={P}>Need help? <Link href="/support" className="font-semibold underline">Contact support</Link> with your integration name and key prefix (never the secret). Face value of a gift card is stored value for goods and services — it is never cash and cannot be converted to money through this API.</p>
    </Section>

    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {status && <p role="status" className="text-sm text-green-800">{status}</p>}
  </div>;
}
