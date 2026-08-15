// ============================================================
// GDS flight-search adapter configuration (session 35).
// The deterministic WMPC-side inventory is the sandbox stand-in;
// this config carries live GDS credentials (Amadeus-style REST
// contract) when a carrier agreement exists. Same shape as the
// other Nigerian-services provider configs.
// ============================================================

export interface GdsConfig {
  enabled: boolean;
  environment: 'sandbox' | 'live';
  clientId: string;
  clientSecret: string;
  baseUrl: string;
  timeoutMs: number;
  configured: boolean;
}

const PLATFORM_CONFIG_KEY = 'ng_providers:gds';

export async function loadConfig(): Promise<GdsConfig> {
  const { getSetting } = await import('../platformSetting.service.js');
  const raw = await getSetting(PLATFORM_CONFIG_KEY);
  const value = (raw?.value ?? {}) as Record<string, unknown>;
  const clientId = String(value.clientId ?? process.env.GDS_CLIENT_ID ?? '');
  const clientSecret = String(value.clientSecret ?? process.env.GDS_CLIENT_SECRET ?? '');
  const environment = value.environment === 'live' ? 'live' : 'sandbox';
  return {
    enabled: value.enabled !== false,
    environment,
    clientId,
    clientSecret,
    baseUrl: String(value.baseUrl ?? 'https://test.api.amadeus.com'),
    timeoutMs: Number(value.timeoutMs ?? 10_000),
    configured: Boolean(clientId && clientSecret),
  };
}

export async function saveConfig(adminId: number, value: Record<string, unknown>): Promise<GdsConfig> {
  const { upsertSetting } = await import('../platformSetting.service.js');
  await upsertSetting(adminId, PLATFORM_CONFIG_KEY, value, 'ng_providers');
  return loadConfig();
}
