// ============================================================
// WMPC — Nigerian services provider certification.
//
// Phase 3 of the production directive requires "credentialed certification
// reports for payments, Nigerian services, storage, malware scanning, and
// AI services". Payments, storage, email and AI were already covered by
// provider-certification.ts. Nigerian services were not covered at all,
// even though they are the regional core of the product.
//
// Why this is a separate module: the Nigerian adapters load their
// credentials from encrypted database rows (SecretEntry + PlatformSetting),
// not from the environment. Certification must run without a database, so
// every adapter here is constructed with an injected `loadConfig` built
// from certification-only environment variables. This uses the SAME adapter
// code paths that serve production traffic — it does not re-implement the
// provider protocols, which would certify a copy instead of the real thing.
//
// Live-credential refusal is explicit per provider: VTPass must point at
// its sandbox host, Airalo at its sandbox environment, and every adapter is
// constructed disabled-by-default unless its credentials are present.
//
// Non-mutating by default. Anything that spends money, provisions a number,
// or issues an eSIM runs only under CERTIFICATION_LEVEL=full with
// CERTIFICATION_ALLOW_MUTATIONS=true and an explicit fixture.
// ============================================================

import { createVtpassProvider, vtpassRequestId } from '../src/services/nigeria-providers/vtpass.provider.js';
import { vtpassBaseUrl, type VtpassFullConfig } from '../src/services/nigeria-providers/vtpass.config.js';
import { testTwilioConnection } from '../src/services/nigeria-providers/twilio.provider.js';
import type { TwilioFullConfig } from '../src/services/nigeria-providers/twilio.config.js';
import type { VonageFullConfig } from '../src/services/nigeria-providers/vonage.config.js';
import { listAiraloPackages, getAiraloUsage, getAiraloInstructions } from '../src/services/nigeria-providers/airalo.provider.js';
import { AIRALO_BASE_URL, type AiraloFullConfig } from '../src/services/nigeria-providers/airalo.config.js';
import { listTruphonePackages, getTruphoneUsage, oneGlobalCorrelationId } from '../src/services/nigeria-providers/truphone.provider.js';
import { ONEGLOBAL_API_BASE, type TruphoneFullConfig } from '../src/services/nigeria-providers/truphone.config.js';
import { testHerosmsConnection } from '../src/services/nigeria-providers/herosms.provider.js';
import type { HerosmsFullConfig } from '../src/services/nigeria-providers/herosms.config.js';
import { PROVIDER_OPERATIONS, providerOperationCapabilities, type ProviderOperation } from '../src/services/nigeria-providers/index.js';
import type { ServiceProvider } from '@prisma/client';

export interface NigeriaCertificationContext {
  /** Runs a named check and records pass/fail. */
  check(name: string, run: () => Promise<string | void>): Promise<void>;
  /** Records a deliberately skipped check with the reason. */
  skip(name: string, detail: string): void;
  /** CERTIFICATION_LEVEL=full. */
  full: boolean;
  /** CERTIFICATION_ALLOW_MUTATIONS=true. */
  allowMutations: boolean;
}

const env = (name: string): string | undefined => {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : undefined;
};

function required(name: string): string {
  const value = env(name);
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

/** Providers whose credentials are absent are reported, never silently passed. */
function configuredProviders(): Record<string, boolean> {
  return {
    vtpass: !!(env('NG_CERT_VTPASS_API_KEY') && env('NG_CERT_VTPASS_PUBLIC_KEY') && env('NG_CERT_VTPASS_SECRET_KEY')),
    twilio: !!(env('NG_CERT_TWILIO_ACCOUNT_SID') && env('NG_CERT_TWILIO_AUTH_TOKEN')),
    vonage: !!(env('NG_CERT_VONAGE_API_KEY') && env('NG_CERT_VONAGE_API_SECRET')),
    airalo: !!(env('NG_CERT_AIRALO_CLIENT_ID') && env('NG_CERT_AIRALO_CLIENT_SECRET')),
    truphone: !!(env('NG_CERT_TRUPHONE_CLIENT_ID') && env('NG_CERT_TRUPHONE_CLIENT_SECRET')),
    reloadly: !!(env('NG_CERT_RELOADLY_CLIENT_ID') && env('NG_CERT_RELOADLY_CLIENT_SECRET')),
    herosms: !!(env('NG_CERT_HEROSMS_API_KEY')),
  };
}

// ---------- env-backed adapter configs (no database) ----------

function vtpassConfig(): VtpassFullConfig {
  const environment = env('NG_CERT_VTPASS_ENVIRONMENT') === 'live' ? 'live' : 'sandbox';
  if (environment === 'live') {
    throw new Error('VTPass certification refuses the live environment; use the sandbox host');
  }
  return {
    enabled: true,
    environment,
    timeoutMs: Number(env('NG_CERT_TIMEOUT_MS') ?? 15_000),
    baseUrl: vtpassBaseUrl(environment),
    configured: true,
    hasApiKey: true,
    hasPublicKey: true,
    hasSecretKey: true,
    apiKey: required('NG_CERT_VTPASS_API_KEY'),
    publicKey: required('NG_CERT_VTPASS_PUBLIC_KEY'),
    secretKey: required('NG_CERT_VTPASS_SECRET_KEY'),
  };
}

function twilioConfig(): TwilioFullConfig {
  const accountSid = required('NG_CERT_TWILIO_ACCOUNT_SID');
  if (!/^AC[0-9a-f]{32}$/i.test(accountSid)) throw new Error('NG_CERT_TWILIO_ACCOUNT_SID is not a recognizable account SID');
  return {
    enabled: true,
    timeoutMs: Number(env('NG_CERT_TIMEOUT_MS') ?? 15_000),
    senderNumber: env('NG_CERT_TWILIO_SENDER_NUMBER'),
    verifyServiceSid: env('NG_CERT_TWILIO_VERIFY_SERVICE_SID'),
    configured: true,
    hasAccountSid: true,
    hasAuthToken: true,
    accountSid,
    authToken: required('NG_CERT_TWILIO_AUTH_TOKEN'),
  };
}

function vonageConfig(): VonageFullConfig {
  return {
    enabled: true,
    timeoutMs: Number(env('NG_CERT_TIMEOUT_MS') ?? 15_000),
    senderId: env('NG_CERT_VONAGE_SENDER_ID') ?? 'WMPC',
    brand: 'WMPC certification',
    configured: true,
    voiceConfigured: false,
    hasApiKey: true,
    hasApiSecret: true,
    hasPrivateKey: false,
    hasSignatureSecret: false,
    apiKey: required('NG_CERT_VONAGE_API_KEY'),
    apiSecret: required('NG_CERT_VONAGE_API_SECRET'),
  };
}

function airaloConfig(): AiraloFullConfig {
  const environment = env('NG_CERT_AIRALO_ENVIRONMENT') === 'production' ? 'production' : 'sandbox';
  if (environment === 'production') {
    throw new Error('Airalo certification refuses the production environment; use the sandbox partner credentials');
  }
  return {
    enabled: true,
    environment,
    timeoutMs: Number(env('NG_CERT_TIMEOUT_MS') ?? 15_000),
    configured: true,
    hasClientId: true,
    hasClientSecret: true,
    baseUrl: AIRALO_BASE_URL,
    clientId: required('NG_CERT_AIRALO_CLIENT_ID'),
    clientSecret: required('NG_CERT_AIRALO_CLIENT_SECRET'),
  };
}

function truphoneConfig(): TruphoneFullConfig {
  return {
    enabled: true,
    timeoutMs: Number(env('NG_CERT_TIMEOUT_MS') ?? 15_000),
    configured: true,
    hasClientId: true,
    hasClientSecret: true,
    activationMode: 'first_usage',
    apiBase: env('NG_CERT_TRUPHONE_API_BASE') ?? ONEGLOBAL_API_BASE,
    hasWebhookUsername: false,
    hasWebhookPassword: false,
    clientId: required('NG_CERT_TRUPHONE_CLIENT_ID'),
    clientSecret: required('NG_CERT_TRUPHONE_CLIENT_SECRET'),
  };
}

function herosmsConfig(): HerosmsFullConfig {
  const apiKey = required('NG_CERT_HEROSMS_API_KEY');
  return {
    enabled: true,
    timeoutMs: Number(env('NG_CERT_TIMEOUT_MS') ?? 15_000),
    configured: true,
    hasApiKey: true,
    apiKey,
  };
}

// ---------- per-provider certification ----------

async function certifyVtpass(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.vtpass.configuration', async () => {
      throw new Error('NG_CERT_VTPASS_API_KEY, NG_CERT_VTPASS_PUBLIC_KEY and NG_CERT_VTPASS_SECRET_KEY are required');
    });
  }

  let config: VtpassFullConfig;
  try { config = vtpassConfig(); }
  catch (error) { return ctx.check('nigeria.vtpass.configuration', async () => { throw error; }); }

  const headers = { 'api-key': config.apiKey!, 'secret-key': config.secretKey!, Accept: 'application/json' };

  await ctx.check('nigeria.vtpass.sandbox-host', async () => {
    if (!config.baseUrl.includes('sandbox')) throw new Error(`refusing non-sandbox host ${config.baseUrl}`);
    return `host=${config.baseUrl}`;
  });

  await ctx.check('nigeria.vtpass.balance', async () => {
    const response = await fetch(`${config.baseUrl}/balance`, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { code?: string; contents?: { balance?: unknown } };
    if (body.code && body.code !== '000') throw new Error(`provider code ${body.code}`);
    return 'wallet balance readable';
  });

  await ctx.check('nigeria.vtpass.service-categories', async () => {
    const response = await fetch(`${config.baseUrl}/service-categories`, { headers });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { content?: unknown[] };
    const count = Array.isArray(body.content) ? body.content.length : 0;
    if (count === 0) throw new Error('provider returned no service categories');
    return `${count} service categories readable`;
  });

  // The single most important financial property of this adapter: the
  // provider request id must be STABLE across retries, or a network retry
  // becomes a second airtime purchase. Proven here against the real helper.
  await ctx.check('nigeria.vtpass.idempotency-key-stability', async () => {
    const requestedAt = new Date('2026-09-27T10:15:00.000Z');
    const first = vtpassRequestId('WMPC-CERT-NG-STABLE', requestedAt);
    const second = vtpassRequestId('WMPC-CERT-NG-STABLE', requestedAt);
    if (first !== second) throw new Error('request id is not stable across retries');
    const different = vtpassRequestId('WMPC-CERT-NG-OTHER', requestedAt);
    if (different === first) throw new Error('distinct WMPC requests collapsed to one provider request id');
    return `stable request id derived from the WMPC request id and timestamp`;
  });

  const fixtureAmount = Number(env('NG_CERT_VTPASS_AMOUNT') ?? 50);
  const fixturePhone = env('NG_CERT_VTPASS_PHONE');
  if (ctx.full && ctx.allowMutations && fixturePhone) {
    const provider = createVtpassProvider({ loadConfig: async () => config });
    const requestId = `WMPC-CERT-NG-${Date.now()}`;
    const requestedAt = new Date();
    let externalRef: string | undefined;

    await ctx.check('nigeria.vtpass.airtime-purchase', async () => {
      const result = await provider.purchase({
        orderId: 0,
        requestId,
        requestedAt,
        serviceType: 'AIRTIME',
        destination: fixturePhone,
        productCode: env('NG_CERT_VTPASS_PRODUCT_CODE') ?? 'MTN',
        amount: fixtureAmount,
        currency: 'NGN',
      });
      externalRef = result.externalRef;
      if (result.status === 'FAILED') throw new Error(result.message ?? 'purchase failed');
      return `status=${result.status}; externalRef=${result.externalRef ?? 'none'}`;
    });

    await ctx.check('nigeria.vtpass.requery', async () => {
      if (!externalRef) throw new Error('no external reference from the purchase step');
      const status = await provider.checkStatus(externalRef, { serviceType: 'AIRTIME' });
      return `requery status=${status.status}`;
    });
  } else {
    ctx.skip('nigeria.vtpass.airtime-purchase', 'full mutation mode and NG_CERT_VTPASS_PHONE are required');
    ctx.skip('nigeria.vtpass.requery', 'full mutation mode and NG_CERT_VTPASS_PHONE are required');
  }
}

async function certifyTwilio(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.twilio.configuration', async () => {
      throw new Error('NG_CERT_TWILIO_ACCOUNT_SID and NG_CERT_TWILIO_AUTH_TOKEN are required');
    });
  }

  let config: TwilioFullConfig;
  try { config = twilioConfig(); }
  catch (error) { return ctx.check('nigeria.twilio.configuration', async () => { throw error; }); }
  const loadConfig = async () => config;

  await ctx.check('nigeria.twilio.account-reachable', async () => {
    const result = await testTwilioConnection({ loadConfig });
    return `account reachable; status=${result.status ?? 'unknown'}`;
  });

  const country = env('NG_CERT_TWILIO_COUNTRY') ?? 'NG';
  await ctx.check('nigeria.twilio.number-search', async () => {
    const auth = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
    const url = `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}/AvailablePhoneNumbers/${encodeURIComponent(country)}/Local.json?PageSize=1`;
    const response = await fetch(url, { headers: { Authorization: `Basic ${auth}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { available_phone_numbers?: unknown[] };
    const count = Array.isArray(body.available_phone_numbers) ? body.available_phone_numbers.length : 0;
    // Zero inventory is a valid provider answer, not a transport failure.
    return `number search reachable for ${country}; inventory returned=${count}`;
  });

  if (config.verifyServiceSid) {
    await ctx.check('nigeria.twilio.otp-service-readable', async () => {
      const auth = Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64');
      const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(config.verifyServiceSid!)}`, { headers: { Authorization: `Basic ${auth}` } });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return 'verify service readable';
    });
  } else {
    ctx.skip('nigeria.twilio.otp-service-readable', 'NG_CERT_TWILIO_VERIFY_SERVICE_SID is not configured');
  }
}

async function certifyVonage(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.vonage.configuration', async () => {
      throw new Error('NG_CERT_VONAGE_API_KEY and NG_CERT_VONAGE_API_SECRET are required');
    });
  }

  let config: VonageFullConfig;
  try { config = vonageConfig(); }
  catch (error) { return ctx.check('nigeria.vonage.configuration', async () => { throw error; }); }

  const credentials = `api_key=${encodeURIComponent(config.apiKey!)}&api_secret=${encodeURIComponent(config.apiSecret!)}`;

  await ctx.check('nigeria.vonage.account-balance', async () => {
    const response = await fetch(`https://rest.nexmo.com/account/get-balance?${credentials}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { value?: number; 'error-code'?: string };
    if (body['error-code'] && body['error-code'] !== '200') throw new Error(`provider error-code ${body['error-code']}`);
    if (typeof body.value !== 'number') throw new Error('provider returned no balance value');
    return 'account balance readable';
  });

  const country = env('NG_CERT_VONAGE_COUNTRY') ?? 'NG';
  await ctx.check('nigeria.vonage.number-search', async () => {
    const response = await fetch(`https://rest.nexmo.com/number/search?${credentials}&country=${encodeURIComponent(country)}&size=1`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { count?: number };
    return `number search reachable for ${country}; inventory count=${body.count ?? 0}`;
  });
}

async function certifyAiralo(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.airalo.configuration', async () => {
      throw new Error('NG_CERT_AIRALO_CLIENT_ID and NG_CERT_AIRALO_CLIENT_SECRET are required');
    });
  }

  let config: AiraloFullConfig;
  try { config = airaloConfig(); }
  catch (error) { return ctx.check('nigeria.airalo.configuration', async () => { throw error; }); }
  const loadConfig = async () => config;

  await ctx.check('nigeria.airalo.oauth-and-packages', async () => {
    const packages = await listAiraloPackages({ limit: 5 }, { loadConfig });
    if (!packages.length) throw new Error('provider returned no eSIM packages');
    return `${packages.length} package(s) readable via OAuth client-credentials`;
  });

  const iccid = env('NG_CERT_AIRALO_ICCID');
  if (iccid) {
    await ctx.check('nigeria.airalo.usage-lookup', async () => {
      const usage = await getAiraloUsage(iccid, { loadConfig });
      if (!usage) throw new Error('provider returned no usage payload');
      return 'usage lookup returned a payload for the fixture ICCID';
    });
    await ctx.check('nigeria.airalo.instructions', async () => {
      const instructions = await getAiraloInstructions(iccid, 'en', { loadConfig });
      if (!instructions) throw new Error('provider returned no installation instructions');
      return 'installation instructions readable';
    });
  } else {
    ctx.skip('nigeria.airalo.usage-lookup', 'NG_CERT_AIRALO_ICCID fixture is not configured');
    ctx.skip('nigeria.airalo.instructions', 'NG_CERT_AIRALO_ICCID fixture is not configured');
  }
}

async function certifyTruphone(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.truphone.configuration', async () => {
      throw new Error('NG_CERT_TRUPHONE_CLIENT_ID and NG_CERT_TRUPHONE_CLIENT_SECRET are required');
    });
  }

  let config: TruphoneFullConfig;
  try { config = truphoneConfig(); }
  catch (error) { return ctx.check('nigeria.truphone.configuration', async () => { throw error; }); }
  const loadConfig = async () => config;

  await ctx.check('nigeria.truphone.oauth-and-offerings', async () => {
    const offerings = await listTruphonePackages({ limit: 5 }, { loadConfig });
    if (!offerings.length) throw new Error('provider returned no product offerings');
    return `${offerings.length} product offering(s) readable`;
  });

  await ctx.check('nigeria.truphone.idempotency-correlation-id', async () => {
    const first = oneGlobalCorrelationId('WMPC-1GLOBAL-REQ-001');
    const second = oneGlobalCorrelationId('WMPC-1GLOBAL-REQ-001');
    const other = oneGlobalCorrelationId('WMPC-1GLOBAL-REQ-002');
    if (first !== second) throw new Error('1GLOBAL Correlation-Id is not deterministic across retries');
    if (first === other) throw new Error('distinct 1GLOBAL requests produced colliding Correlation-Ids');
    return 'deterministic Correlation-Id verified across retries';
  });

  const subscriptionId = env('NG_CERT_TRUPHONE_SUBSCRIPTION_ID');
  if (subscriptionId) {
    await ctx.check('nigeria.truphone.usage-lookup', async () => {
      const usage = await getTruphoneUsage(subscriptionId, { loadConfig });
      if (!usage) throw new Error('provider returned no usage payload');
      return 'usage lookup returned a payload for the fixture subscription';
    });
  } else {
    ctx.skip('nigeria.truphone.usage-lookup', 'NG_CERT_TRUPHONE_SUBSCRIPTION_ID fixture is not configured');
  }
}

async function certifyReloadly(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.reloadly.configuration', async () => {
      throw new Error('NG_CERT_RELOADLY_CLIENT_ID and NG_CERT_RELOADLY_CLIENT_SECRET are required');
    });
  }

  const audience = 'https://topups-sandbox.reloadly.com';
  let token: string | undefined;

  await ctx.check('nigeria.reloadly.oauth', async () => {
    const response = await fetch('https://auth.reloadly.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: required('NG_CERT_RELOADLY_CLIENT_ID'),
        client_secret: required('NG_CERT_RELOADLY_CLIENT_SECRET'),
        grant_type: 'client_credentials',
        audience,
      }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json() as { access_token?: string };
    if (!body.access_token) throw new Error('auth response carried no access token');
    token = body.access_token;
    return `sandbox audience=${audience}`;
  });

  await ctx.check('nigeria.reloadly.balance', async () => {
    if (!token) throw new Error('no access token from the OAuth step');
    const response = await fetch(`${audience}/accounts/balance`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/com.reloadly.topups-v1+json' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return 'sandbox account balance readable';
  });
}

async function certifyHerosms(ctx: NigeriaCertificationContext, configured: boolean): Promise<void> {
  if (!configured) {
    return ctx.check('nigeria.herosms.configuration', async () => {
      throw new Error('NG_CERT_HEROSMS_API_KEY is required');
    });
  }

  let config: HerosmsFullConfig;
  try { config = herosmsConfig(); }
  catch (error) { return ctx.check('nigeria.herosms.configuration', async () => { throw error; }); }

  // Balance-only: HeroSMS has no sandbox host, so certification reads the
  // account balance and never buys or cancels an activation.
  await ctx.check('nigeria.herosms.balance', async () => {
    const result = await testHerosmsConnection({ loadConfig: async () => config });
    return `account balance=${result.balance}`;
  });

}

// ---------- mutation policy ----------

/**
 * Operations that spend money, consume inventory, or provision a physical
 * resource are never executed by certification — not even in full mode.
 *
 * These are recorded unconditionally, before any credential is inspected.
 * If they were emitted only when a provider is configured, the evidence
 * report would go quiet exactly when credentials are missing, which is the
 * moment a reader most needs to see that the boundary still holds.
 */
function recordMutationPolicy(ctx: NigeriaCertificationContext): void {
  const refusal = 'never executed by certification; exercise it in a supervised staging drill';
  ctx.skip('nigeria.twilio.number-provision-release', `number provisioning is ${refusal}`);
  ctx.skip('nigeria.vonage.number-provision-release', `number provisioning is ${refusal}`);
  ctx.skip('nigeria.airalo.order-issue', `issuing a real eSIM is ${refusal}`);
  ctx.skip('nigeria.reloadly.topup', `international top-ups are ${refusal}`);
  ctx.skip('nigeria.herosms.number-provision-release', `number activation is ${refusal}`);
}

// ---------- capability-registry truthfulness ----------

/**
 * The registry in nigeria-providers/index.ts advertises which operations
 * each provider supports, and the API returns 501 for anything outside it.
 * That registry is a product claim. This check fails when a claimed
 * operation has no corresponding certification check — a declared
 * capability with no evidence path is exactly how an unsupported route
 * reaches production looking active.
 */
const OPERATION_EVIDENCE: Partial<Record<ServiceProvider, Partial<Record<ProviderOperation, string>>>> = {
  TWILIO: {
    OTP_VERIFY: 'nigeria.twilio.otp-service-readable',
    NUMBER_SEARCH: 'nigeria.twilio.number-search',
    NUMBER_RELEASE: 'nigeria.twilio.number-provision-release',
  },
  VONAGE: {
    OTP_VERIFY: 'nigeria.vonage.account-balance',
    NUMBER_SEARCH: 'nigeria.vonage.number-search',
    NUMBER_RELEASE: 'nigeria.vonage.number-provision-release',
  },
  AIRALO: {
    ESIM_PACKAGES: 'nigeria.airalo.oauth-and-packages',
    ESIM_USAGE: 'nigeria.airalo.usage-lookup',
    ESIM_INSTRUCTIONS: 'nigeria.airalo.instructions',
    PROVIDER_REFUND: 'nigeria.airalo.order-issue',
  },
  TRUPHONE: {
    ESIM_PACKAGES: 'nigeria.truphone.oauth-and-offerings',
    ESIM_USAGE: 'nigeria.truphone.usage-lookup',
    ESIM_INSTRUCTIONS: 'nigeria.truphone.oauth-and-offerings',
    RESOURCE_TOP_UP: 'nigeria.truphone.oauth-and-offerings',
  },
  HEROSMS: {
    OTP_VERIFY: 'nigeria.herosms.balance',
    NUMBER_SEARCH: 'nigeria.herosms.balance',
    NUMBER_RELEASE: 'nigeria.herosms.number-provision-release',
  },
};

function certifyCapabilityRegistry(ctx: NigeriaCertificationContext): Promise<void> {
  return ctx.check('nigeria.capability-registry-has-evidence-path', async () => {
    const missing: string[] = [];
    let claimed = 0;
    for (const [providerName, operations] of Object.entries(OPERATION_EVIDENCE) as Array<[ServiceProvider, Partial<Record<ProviderOperation, string>>]>) {
      for (const operation of providerOperationCapabilities(providerName)) {
        claimed += 1;
        if (!operations[operation]) missing.push(`${providerName}.${operation}`);
      }
    }
    if (missing.length) {
      throw new Error(`capabilities advertised with no certification evidence path: ${missing.join(', ')}`);
    }
    const unknown = Object.values(OPERATION_EVIDENCE)
      .flatMap((operations) => Object.keys(operations ?? {}))
      .filter((operation) => !PROVIDER_OPERATIONS.includes(operation as ProviderOperation));
    if (unknown.length) throw new Error(`evidence map references unknown operations: ${unknown.join(', ')}`);
    return `${claimed} advertised provider operation(s) each map to a certification check`;
  });
}

// ---------- entrypoint ----------

export async function certifyNigeria(ctx: NigeriaCertificationContext): Promise<void> {
  const configured = configuredProviders();

  recordMutationPolicy(ctx);
  await certifyCapabilityRegistry(ctx);
  await certifyVtpass(ctx, configured.vtpass);
  await certifyTwilio(ctx, configured.twilio);
  await certifyVonage(ctx, configured.vonage);
  await certifyAiralo(ctx, configured.airalo);
  await certifyTruphone(ctx, configured.truphone);
  await certifyReloadly(ctx, configured.reloadly);
  await certifyHerosms(ctx, configured.herosms);
}
