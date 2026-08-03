import type { Provider, ProviderResult, PurchaseInput } from './types.js';

// Sandbox provider — always available, makes NO external calls. Returns a
// deterministic result so the Nigerian Service Module is fully functional in
// dev/CI. Real adapters (VTPASS/Twilio/Vonage/Airalo) implement the same
// interface and are selected per-catalog entry in production.

export const sandboxProvider: Provider = {
  name: 'SANDBOX',

  async purchase(input: PurchaseInput): Promise<ProviderResult> {
    // Simulate an external provider: small orders succeed synchronously, larger
    // ones go async (PROCESSING) so the status-polling path is exercised.
    const externalRef = `SBX-${input.orderId}-${Date.now().toString(36)}`;
    if (input.amount >= 5000) {
      return { status: 'PROCESSING', externalRef, message: 'Sandbox: queued for fulfilment', raw: { simulated: true } };
    }
    return { status: 'SUCCESS', externalRef, message: 'Sandbox: fulfilled', raw: { simulated: true, destination: input.destination } };
  },

  async checkStatus(externalRef: string): Promise<ProviderResult> {
    // Sandbox always resolves async orders to SUCCESS on poll.
    return { status: 'SUCCESS', externalRef, message: 'Sandbox: fulfilled on poll', raw: { simulated: true } };
  },
};
