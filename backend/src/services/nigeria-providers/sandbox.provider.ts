import type { Provider, ProviderResult, PurchaseInput } from './types.js';

// Deterministic sandbox: no external calls. The same WMPC request id always
// produces the same provider reference, which makes crash/retry tests faithful
// to the production adapter idempotency contract.
export const sandboxProvider: Provider = {
  name: 'SANDBOX',
  supportedServices: '*',
  isConfigured: () => true,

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
    return {
      status: 'SUCCESS',
      externalRef,
      message: 'Sandbox: fulfilled',
      raw: { simulated: true, requestId: input.requestId, destination: input.destination },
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
