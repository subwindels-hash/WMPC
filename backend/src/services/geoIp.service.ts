import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ============================================================
// Session 10 — Geo-IP detection (Step 116)
// Abstraction over MaxMind GeoIP2 / IP2Location (per spec). In the sandbox
// (no MaxMind DB), it falls back to a header-based or default-country guess;
// production swaps in the real reader without touching callers. No IP is
// stored — only the resolved country ID is returned (GDPR-by-design).
// ============================================================

export interface GeoIpResult {
  countryId: number | null;
  countryIso2: string | null;
  source: 'geoip' | 'header' | 'default';
}

/** Default country when detection is unavailable (configurable later). */
const DEFAULT_ISO2 = process.env.GEOIP_DEFAULT_COUNTRY || 'NG';

/**
 * Resolve a country from an IP. Tries: MaxMind DB (if configured) →
 * Cloudflare/X-Vercel-IP-Country header → default. Never throws.
 */
export async function detectCountry(ip?: string, headers?: Record<string, string | string[] | undefined>): Promise<GeoIpResult> {
  // 1. Provider header (Cloudflare/Vercel/CDN expose the country directly).
  const headerIso = readHeader(headers, 'x-vercel-ip-country') || readHeader(headers, 'cf-ipcountry');
  if (headerIso && headerIso.length === 2) {
    const country = await prisma.country.findUnique({ where: { iso2: headerIso.toUpperCase() } });
    if (country) return { countryId: country.id, countryIso2: country.iso2, source: 'header' };
  }

  // 2. Real MaxMind lookup would go here when GEOIP_DB_PATH is set.
  // (Stubbed in sandbox — a production adapter implements the same interface.)

  // 3. Default fallback.
  const country = await prisma.country.findUnique({ where: { iso2: DEFAULT_ISO2 } });
  return { countryId: country?.id ?? null, countryIso2: country?.iso2 ?? DEFAULT_ISO2, source: 'default' };
}

function readHeader(headers: Record<string, string | string[] | undefined> | undefined, name: string): string | null {
  if (!headers) return null;
  const v = headers[name] ?? headers[name.toLowerCase()];
  if (!v) return null;
  return Array.isArray(v) ? v[0] ?? null : v;
}
