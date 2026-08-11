import type { Provider } from './types.js';
import { providerSupports } from './types.js';
import { ServiceProvider } from '@prisma/client';
import { sandboxProvider } from './sandbox.provider.js';
import { vtpassProvider } from './vtpass.provider.js';
import { twilioProvider } from './twilio.provider.js';
import { vonageProvider } from './vonage.provider.js';

export const NIGERIAN_PROVIDER_NAMES = ['SANDBOX', 'VTPASS', 'TWILIO', 'VONAGE', 'AIRALO', 'TRUPHONE'] as const;

const CAPABILITIES: Record<ServiceProvider, readonly string[] | '*'> = {
  SANDBOX: '*',
  VTPASS: ['AIRTIME', 'DATA', 'VTU', 'ELECTRICITY', 'WATER', 'CABLE_TV', 'INTERNET', 'EDUCATION'],
  TWILIO: ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP', 'WHATSAPP'],
  VONAGE: ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP'],
  AIRALO: ['ESIM', 'DATA'],
  TRUPHONE: ['ESIM', 'DATA'],
};

// Credentials are intentionally not accepted from API payloads or catalog
// JSON. Until a concrete secret-backed adapter is registered, fail closed.
const notConfigured = (name: ServiceProvider): Provider => ({
  name,
  supportedServices: CAPABILITIES[name],
  isConfigured: () => false,
  async purchase() {
    throw new Error(`${name} provider not configured (configure its secret-backed adapter)`);
  },
  async checkStatus() {
    throw new Error(`${name} provider not configured`);
  },
});

export const PROVIDER_REGISTRY: Record<ServiceProvider, Provider> = {
  SANDBOX: sandboxProvider,
  VTPASS: vtpassProvider,
  TWILIO: twilioProvider,
  VONAGE: vonageProvider,
  AIRALO: notConfigured('AIRALO'),
  TRUPHONE: notConfigured('TRUPHONE'),
};

export function getProvider(name: ServiceProvider, serviceType?: string): Provider {
  const provider = PROVIDER_REGISTRY[name];
  if (!provider) throw new Error(`Unknown provider: ${name}`);
  if (serviceType && !providerSupports(provider, serviceType)) {
    throw new Error(`${name} does not support ${serviceType}`);
  }
  return provider;
}

export function providerCapabilities(name: ServiceProvider): readonly string[] | '*' {
  return CAPABILITIES[name];
}
