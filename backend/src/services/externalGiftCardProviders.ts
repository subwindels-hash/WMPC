/**
 * Named provider modules for the external gift-card marketplace.
 *
 * These adapters intentionally do not guess a provider's endpoints or payloads.
 * Each module binds a supplier identity to the shared normalized REST transport;
 * its `transport` mapping must be configured from that supplier's official API
 * documentation and verified against an authorized sandbox account before use.
 * They are not evidence of provider eligibility, resale rights, or live readiness.
 */
import {
  ConfigurableRestGiftCardProviderAdapter,
  type ExternalRestProviderConfig,
} from './externalGiftCardMarketplace.adapter.js';

export interface NamedProviderCredentials {
  clientId: string | null;
  clientSecret: string | null;
  apiKey: string | null;
  webhookSecret: string | null;
}

abstract class NamedRestProviderAdapter extends ConfigurableRestGiftCardProviderAdapter {
  protected constructor(
    code: string,
    baseUrl: string,
    credentials: NamedProviderCredentials,
    config: ExternalRestProviderConfig,
  ) {
    super(code, baseUrl, credentials.clientId, credentials.clientSecret, credentials.apiKey, credentials.webhookSecret, config);
  }
}

export class TilloProviderAdapter extends NamedRestProviderAdapter {
  constructor(baseUrl: string, credentials: NamedProviderCredentials, config: ExternalRestProviderConfig) { super('tillo', baseUrl, credentials, config); }
}

export class GiftbitProviderAdapter extends NamedRestProviderAdapter {
  constructor(baseUrl: string, credentials: NamedProviderCredentials, config: ExternalRestProviderConfig) { super('giftbit', baseUrl, credentials, config); }
}

export class BlackhawkNetworkProviderAdapter extends NamedRestProviderAdapter {
  constructor(baseUrl: string, credentials: NamedProviderCredentials, config: ExternalRestProviderConfig) { super('blackhawk', baseUrl, credentials, config); }
}

export class InCommProviderAdapter extends NamedRestProviderAdapter {
  constructor(baseUrl: string, credentials: NamedProviderCredentials, config: ExternalRestProviderConfig) { super('incomm', baseUrl, credentials, config); }
}

export class TremendousProviderAdapter extends NamedRestProviderAdapter {
  constructor(baseUrl: string, credentials: NamedProviderCredentials, config: ExternalRestProviderConfig) { super('tremendous', baseUrl, credentials, config); }
}

export class EisyGlobalProviderAdapter extends NamedRestProviderAdapter {
  constructor(baseUrl: string, credentials: NamedProviderCredentials, config: ExternalRestProviderConfig) { super('eisyglobal', baseUrl, credentials, config); }
}

export type NamedProviderAdapterFactory = (
  baseUrl: string,
  credentials: NamedProviderCredentials,
  config: ExternalRestProviderConfig,
) => ConfigurableRestGiftCardProviderAdapter;

/** Canonical provider codes and explicit aliases accepted by the admin registry. */
export const NAMED_EXTERNAL_GIFT_CARD_PROVIDER_ADAPTERS: Readonly<Partial<Record<string, NamedProviderAdapterFactory>>> = Object.freeze({
  tillo: (baseUrl, credentials, config) => new TilloProviderAdapter(baseUrl, credentials, config),
  giftbit: (baseUrl, credentials, config) => new GiftbitProviderAdapter(baseUrl, credentials, config),
  blackhawk: (baseUrl, credentials, config) => new BlackhawkNetworkProviderAdapter(baseUrl, credentials, config),
  'blackhawk-network': (baseUrl, credentials, config) => new BlackhawkNetworkProviderAdapter(baseUrl, credentials, config),
  incomm: (baseUrl, credentials, config) => new InCommProviderAdapter(baseUrl, credentials, config),
  'incomm-payments': (baseUrl, credentials, config) => new InCommProviderAdapter(baseUrl, credentials, config),
  tremendous: (baseUrl, credentials, config) => new TremendousProviderAdapter(baseUrl, credentials, config),
  eisyglobal: (baseUrl, credentials, config) => new EisyGlobalProviderAdapter(baseUrl, credentials, config),
  'eisy-global': (baseUrl, credentials, config) => new EisyGlobalProviderAdapter(baseUrl, credentials, config),
});
