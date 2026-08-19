import { createError } from '../../middleware/errorHandler.js';
import type { Provider, ProviderResult, PurchaseInput } from './types.js';

/** Stable non-negative hash. Same input always yields the same digits. */
function sandboxSeed(value: string, modulo: number): number {
  return String(value)
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % modulo, 7);
}

/**
 * Deterministic sandbox fulfilment credentials for the resource-bearing
 * service types.
 *
 * `processPaidServiceOrder` only encrypts a `fulfillment_data` blob when the
 * adapter returns one, and `ownedEsimOrder` refuses to serve an eSIM whose
 * credentials are missing. The sandbox adapter returned none, so a SANDBOX
 * ESIM order — which the seeded catalog makes purchasable — completed as
 * SUCCESS but could never be installed or inspected.
 *
 * Shapes mirror the real adapters exactly (Airalo: iccid/lpa/matchingId/qrCode;
 * Twilio: providerResourceId/phoneNumber) so the sandbox exercises the same
 * downstream code paths rather than a parallel one. Values are simulated and
 * flagged as such; the ICCID uses the 18–22 digit form the Airalo validator
 * enforces, and numbers come from the reserved +1 555 test range.
 */
function sandboxFulfillment(serviceType: string, externalRef: string): Record<string, unknown> | undefined {
  const type = String(serviceType ?? '').toUpperCase();
  if (type === 'ESIM') {
    const iccid = `8991${String(sandboxSeed(externalRef, 10 ** 8)).padStart(8, '0')}${String(sandboxSeed(`${externalRef}#b`, 10 ** 7)).padStart(7, '0')}`;
    const matchingId = `SBX-${String(sandboxSeed(`${externalRef}#m`, 10 ** 6)).padStart(6, '0')}`;
    return {
      simulated: true,
      providerOrderId: externalRef,
      iccid,
      matchingId,
      lpa: 'LPA:1$sandbox.wmpc.invalid$' + matchingId,
      qrCode: `LPA:1$sandbox.wmpc.invalid$${matchingId}`,
      activationCode: matchingId,
    };
  }
  if (type === 'VIRTUAL_NUMBER') {
    return {
      simulated: true,
      providerResourceId: externalRef,
      phoneNumber: `+1555${String(sandboxSeed(externalRef, 10 ** 7)).padStart(7, '0')}`,
      status: 'in-use',
    };
  }
  return undefined;
}

// Deterministic sandbox: no external calls. The same WMPC request id always
// produces the same provider reference, which makes crash/retry tests faithful
// to the production adapter idempotency contract.
export const sandboxProvider: Provider = {
  name: 'SANDBOX',
  supportedServices: '*',
  isConfigured: () => true,

  // Deterministic top-up / refund so the whole lifecycle (buy → top up →
  // refund) is exercisable with no external account and no network egress.
  async topUpResource(input): Promise<ProviderResult> {
    return {
      status: 'SUCCESS',
      externalRef: `SBX-TOPUP-${input.requestId}`,
      message: `Sandbox: ${input.packageCode} applied to ${input.resourceId}`,
      raw: { simulated: true, resourceId: input.resourceId, packageCode: input.packageCode },
      fulfillment: { simulated: true, toppedUp: true, packageCode: input.packageCode },
    };
  },

  async refundOrder(input): Promise<ProviderResult> {
    return {
      status: 'SUCCESS',
      externalRef: `SBX-REFUND-${input.requestId}`,
      message: `Sandbox: refund accepted for ${input.externalRef}`,
      raw: { simulated: true, refunded: input.amount, currency: input.currency },
    };
  },

  async purchase(input: PurchaseInput): Promise<ProviderResult> {
    const externalRef = `SBX-${input.requestId}`;
    if (input.amount >= 5000) {
      return {
        status: 'PROCESSING',
        externalRef,
        message: 'Sandbox: queued for fulfilment',
        raw: { simulated: true, requestId: input.requestId },
      };
    }
    // Resource-bearing service types must hand back the credentials the rest of
    // the platform reads back later. Without this a SANDBOX ESIM order reached
    // SUCCESS with `fulfillment_data` NULL, so `ownedEsimOrder` threw
    // 409 ESIM_CREDENTIALS_UNAVAILABLE and every downstream eSIM branch
    // (usage, instructions) was unreachable dead code.
    const fulfillment = sandboxFulfillment(input.serviceType, externalRef);
    return {
      status: 'SUCCESS',
      externalRef,
      message: 'Sandbox: fulfilled',
      raw: { simulated: true, requestId: input.requestId, destination: input.destination },
      ...(fulfillment ? { fulfillment } : {}),
    };
  },

  async checkStatus(externalRef: string): Promise<ProviderResult> {
    return { status: 'SUCCESS', externalRef, message: 'Sandbox: fulfilled on poll', raw: { simulated: true } };
  },
};

/**
 * Sandbox OTP check.
 *
 * SANDBOX advertises `supportedServices: '*'`, so a SANDBOX OTP order can be
 * created and paid for — but `verifyServiceOtp` only handled TWILIO and VONAGE
 * and threw HTTP 501 for everything else, stranding a paid order with no way
 * to complete it. Sandbox must therefore answer OTP checks too.
 *
 * Deterministic by design (no external calls, no randomness): the fixed test
 * code approves, anything else is rejected. Never enable SANDBOX for OTP in
 * production — `isConfigured()` is true precisely because it is a stand-in.
 */
export const SANDBOX_OTP_CODE = '000000';

export async function checkSandboxOtp(
  destination: string,
  code: string,
): Promise<{ approved: boolean; response: Record<string, unknown> }> {
  const approved = String(code).trim() === SANDBOX_OTP_CODE;
  return {
    approved,
    response: { simulated: true, destination, approved, provider: 'SANDBOX' },
  };
}


/**
 * Sandbox eSIM usage. SANDBOX supports every service type, so a SANDBOX ESIM
 * order is reachable; usage lookup previously threw 501 for it. Deterministic:
 * derived from the identifier, so repeated calls agree.
 */
export async function getSandboxEsimUsage(identifier: string) {
  const seed = String(identifier)
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 1000, 7);
  const totalMb = 5000;
  const usedMb = seed % totalMb;
  return {
    simulated: true,
    identifier,
    totalMb,
    usedMb,
    remainingMb: totalMb - usedMb,
    status: 'ACTIVE' as const,
  };
}

/**
 * Sandbox virtual-number release. Without this a SANDBOX VIRTUAL_NUMBER order
 * could be purchased but never released (501), leaving the resource ACTIVE
 * forever with no user-facing way to close it.
 */
export async function releaseSandboxNumber(externalRef: string) {
  return { released: true, simulated: true, externalRef };
}

/**
 * Sandbox virtual-number search.
 *
 * The service catalog seeds a `VIRTUAL_NUMBER` row for SANDBOX, and both the
 * purchase and release paths already have SANDBOX branches — but the *search*
 * that precedes a purchase threw HTTP 501 `NUMBER_PROVIDER_UNSUPPORTED` for
 * every provider other than TWILIO/VONAGE. That left the sandbox virtual-number
 * journey with a hole in the middle: a number could be bought and released but
 * never browsed, so the flow could not be exercised (or demoed, or tested
 * end-to-end) without live Twilio/Vonage credentials.
 *
 * Deterministic by construction — the same country/pattern/limit always yields
 * the same catalogue, so retry and snapshot tests stay faithful. Numbers are
 * drawn from the reserved test ranges and are never dialable. This is a
 * stand-in for a provider catalogue, never a source of real inventory.
 */
const SANDBOX_NUMBER_TYPES = ['Local', 'Mobile', 'TollFree'] as const;

export async function searchSandboxNumbers(input: {
  country: string;
  type?: string;
  contains?: string;
  limit?: number;
}): Promise<Array<Record<string, unknown>>> {
  const country = String(input.country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    throw createError(400, 'INVALID_COUNTRY', 'Country must be a two-letter ISO code');
  }
  const type = SANDBOX_NUMBER_TYPES.includes(input.type as (typeof SANDBOX_NUMBER_TYPES)[number])
    ? (input.type as (typeof SANDBOX_NUMBER_TYPES)[number])
    : 'Local';
  const limit = Math.max(1, Math.min(50, input.limit ?? 20));
  const digits = (input.contains ?? '').replace(/\D/g, '');

  // Stable per-country seed so the same query is byte-identical across calls.
  const seed = country.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 9973, 17);

  return Array.from({ length: limit }, (_, index) => {
    const serial = String((seed + index * 7) % 10000).padStart(4, '0');
    // Reserved test range (+1 500 555 01xx) with the requested pattern, when
    // supplied, embedded so `contains` filtering is observably honoured.
    const national = `555${digits.slice(0, 4).padEnd(4, '0')}${serial}`;
    return {
      simulated: true,
      provider: 'SANDBOX',
      phone_number: `+1${national}`,
      friendly_name: `Sandbox ${type} ${country} ${serial}`,
      iso_country: country,
      type,
      capabilities: { voice: true, SMS: true, MMS: type !== 'TollFree' },
      monthly_cost: type === 'TollFree' ? '2.00' : '1.00',
      currency: 'USD',
    };
  });
}

/**
 * Sandbox eSIM package catalogue.
 *
 * Same defect class as `searchSandboxNumbers`: the catalog seeds an `ESIM` row
 * for SANDBOX and both fulfilment and usage now have SANDBOX branches, but
 * package *discovery* — the step that supplies the `productCode` a purchase
 * needs — accepted only AIRALO/TRUPHONE and rejected SANDBOX with HTTP 400.
 * The sandbox eSIM journey therefore had a hole in the middle and could not be
 * exercised end to end without live Airalo/1GLOBAL credentials.
 *
 * Returns the same `ProviderQuote` shape the real adapters return, so callers
 * need no sandbox-specific handling. Deterministic: identical queries yield
 * byte-identical catalogues.
 */
const SANDBOX_ESIM_PLANS = [
  { code: 'SBX-1GB-7D', label: 'Sandbox 1 GB · 7 days', data: '1 GB', validity: '7 days', price: 1500 },
  { code: 'SBX-3GB-30D', label: 'Sandbox 3 GB · 30 days', data: '3 GB', validity: '30 days', price: 3500 },
  { code: 'SBX-5GB-30D', label: 'Sandbox 5 GB · 30 days', data: '5 GB', validity: '30 days', price: 4800 },
  { code: 'SBX-10GB-30D', label: 'Sandbox 10 GB · 30 days', data: '10 GB', validity: '30 days', price: 9000 },
] as const;

export async function listSandboxEsimPackages(input: { country?: string; limit?: number } = {}) {
  const country = String(input.country ?? 'NG').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    throw createError(400, 'INVALID_COUNTRY', 'Country must be a two-letter ISO code');
  }
  const limit = Math.max(1, Math.min(500, input.limit ?? SANDBOX_ESIM_PLANS.length));
  return SANDBOX_ESIM_PLANS.slice(0, limit).map(plan => ({
    faceValue: plan.price,
    currency: 'NGN',
    productCode: `${plan.code}-${country}`,
    label: `${plan.label} (${country})`,
    details: {
      simulated: true,
      id: `${plan.code}-${country}`,
      title: plan.label,
      price: plan.price,
      currency: 'NGN',
      data: plan.data,
      validity: plan.validity,
      country,
    },
  }));
}
