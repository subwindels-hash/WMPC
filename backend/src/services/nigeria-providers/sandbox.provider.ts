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
