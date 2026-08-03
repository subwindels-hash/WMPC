import type { Provider } from './types.js';
import { ServiceProvider } from '@prisma/client';
import { sandboxProvider } from './sandbox.provider.js';

// Provider registry. New adapters register here; the catalog picks one per
// (service_type, provider). Only the sandbox ships wired; the others throw a
// clear "not configured" so the abstraction is real but doesn't make external
// calls in this environment.

const notConfigured = (name: string): Provider => ({
  name,
  async purchase() {
    throw new Error(`${name} provider not configured (set credentials in platform settings)`);
  },
  async checkStatus() {
    throw new Error(`${name} provider not configured`);
  },
});

export const PROVIDER_REGISTRY: Record<ServiceProvider, Provider> = {
  SANDBOX: sandboxProvider,
  VTPASS: notConfigured('VTPASS'),
  TWILIO: notConfigured('TWILIO'),
  VONAGE: notConfigured('VONAGE'),
  AIRALO: notConfigured('AIRALO'),
  TRUPHONE: notConfigured('TRUPHONE'),
};

export function getProvider(name: ServiceProvider): Provider {
  const provider = PROVIDER_REGISTRY[name];
  if (!provider) throw new Error(`Unknown provider: ${name}`);
  return provider;
}
