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

export const NIGERIAN_PROVIDER_NAMES = ['SANDBOX', 'VTPASS', 'TWILIO', 'VONAGE', 'AIRALO', 'TRUPHONE', 'RELOADLY'] as const;

const CAPABILITIES: Record<ServiceProvider, readonly string[] | '*'> = {
  SANDBOX: '*',
  VTPASS: ['AIRTIME', 'DATA', 'VTU', 'ELECTRICITY', 'WATER', 'CABLE_TV', 'INTERNET', 'EDUCATION'],
  TWILIO: ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP', 'WHATSAPP'],
  VONAGE: ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP'],
  AIRALO: ['ESIM', 'DATA'],
  TRUPHONE: ['ESIM'],
  RELOADLY: ['INTERNATIONAL_AIRTIME'],
};

export const PROVIDER_REGISTRY: Record<ServiceProvider, Provider> = {
  SANDBOX: sandboxProvider,
  VTPASS: vtpassProvider,
  TWILIO: twilioProvider,
  VONAGE: vonageProvider,
  AIRALO: airaloProvider,
  TRUPHONE: truphoneProvider,
  RELOADLY: reloadlyProvider,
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
