// ============================================================
// Reloadly-style international airtime adapter configuration.
// Same shape as the other Nigerian-services provider configs:
// sandbox-capable (deterministic, no external calls) and ready for
// live credentials. The WMPC request id is forwarded as Reloadly's
// custom identifier so provider-side idempotency holds on retries.
// ============================================================

export interface ReloadlyConfig {
  enabled: boolean;
  environment: 'sandbox' | 'live';
  clientId: string;
  clientSecret: string;
  timeoutMs: number;
  configured: boolean;
}

const PLATFORM_CONFIG_KEY = 'ng_providers:reloadly';

export async function loadConfig(): Promise<ReloadlyConfig> {
  const { getSetting } = await import('../platformSetting.service.js');
  const raw = await getSetting(PLATFORM_CONFIG_KEY);
  const value = (raw?.value ?? {}) as Record<string, unknown>;
  const clientId = String(value.clientId ?? process.env.RELOADLY_CLIENT_ID ?? '');
  const clientSecret = String(value.clientSecret ?? process.env.RELOADLY_CLIENT_SECRET ?? '');
  const configured = Boolean(clientId && clientSecret);
  const environment = value.environment === 'live' ? 'live' : 'sandbox';
  return {
    enabled: value.enabled !== false,
    environment,
    clientId,
    clientSecret,
    timeoutMs: Number(value.timeoutMs ?? 10_000),
    configured,
  };
}

export async function saveConfig(adminId: number, value: Record<string, unknown>): Promise<ReloadlyConfig> {
  const { upsertSetting } = await import('../platformSetting.service.js');
  await upsertSetting(adminId, PLATFORM_CONFIG_KEY, value, 'ng_providers');
  return loadConfig();
}

export function reloadlyEndpoints(environment: 'sandbox' | 'live'): { auth: string; topups: string; countries: string } {
  const base = environment === 'live' ? 'https://topups.reloadly.com' : 'https://topups-sandbox.reloadly.com';
  return { auth: `${base}/oauth/token`, topups: `${base}/topups`, countries: `${base}/countries` };
}
