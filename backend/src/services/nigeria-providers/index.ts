import type { Provider } from './types.js';
import { providerSupports } from './types.js';
import { ServiceProvider } from '@prisma/client';
import { sandboxProvider } from './sandbox.provider.js';
import { vtpassProvider } from './vtpass.provider.js';
import { twilioProvider } from './twilio.provider.js';
import { vonageProvider } from './vonage.provider.js';
import { airaloProvider } from './airalo.provider.js';
import { truphoneProvider } from './truphone.provider.js';
import { reloadlyProvider } from './reloadly.provider.js';
import { herosmsProvider } from './herosms.provider.js';

export const NIGERIAN_PROVIDER_NAMES = ['SANDBOX', 'VTPASS', 'TWILIO', 'VONAGE', 'AIRALO', 'TRUPHONE', 'RELOADLY', 'HEROSMS'] as const;

export const PROVIDER_OPERATIONS = [
  'OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE', 'ESIM_PACKAGES',
  'ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'RESOURCE_TOP_UP', 'PROVIDER_REFUND',
] as const;
export type ProviderOperation = (typeof PROVIDER_OPERATIONS)[number];

const OPERATION_CAPABILITIES: Record<ServiceProvider, readonly ProviderOperation[]> = {
  SANDBOX: PROVIDER_OPERATIONS,
  VTPASS: [],
  TWILIO: ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE'],
  VONAGE: ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE'],
  AIRALO: ['ESIM_PACKAGES', 'ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'PROVIDER_REFUND'],
  TRUPHONE: ['ESIM_PACKAGES', 'ESIM_USAGE', 'ESIM_INSTRUCTIONS', 'RESOURCE_TOP_UP'],
  RELOADLY: [],
  HEROSMS: ['OTP_VERIFY', 'NUMBER_SEARCH', 'NUMBER_RELEASE'],
};

const CAPABILITIES: Record<ServiceProvider, readonly string[] | '*'> = {
  SANDBOX: '*',
  VTPASS: ['AIRTIME', 'DATA', 'VTU', 'ELECTRICITY', 'WATER', 'CABLE_TV', 'INTERNET', 'EDUCATION'],
  TWILIO: ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP', 'WHATSAPP'],
  VONAGE: ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP'],
  AIRALO: ['ESIM', 'DATA'],
  TRUPHONE: ['ESIM'],
  RELOADLY: ['INTERNATIONAL_AIRTIME'],
  HEROSMS: ['VIRTUAL_NUMBER', 'OTP'],
};

export const PROVIDER_REGISTRY: Record<ServiceProvider, Provider> = {
  SANDBOX: sandboxProvider,
  VTPASS: vtpassProvider,
  TWILIO: twilioProvider,
  VONAGE: vonageProvider,
  AIRALO: airaloProvider,
  TRUPHONE: truphoneProvider,
  RELOADLY: reloadlyProvider,
  HEROSMS: herosmsProvider,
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

export function providerOperationCapabilities(name: ServiceProvider): readonly ProviderOperation[] {
  return OPERATION_CAPABILITIES[name];
}

export function providerSupportsOperation(name: ServiceProvider, operation: ProviderOperation): boolean {
  return OPERATION_CAPABILITIES[name].includes(operation);
}
