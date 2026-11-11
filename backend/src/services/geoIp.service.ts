import { createHash } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 10 — Geo-IP detection (Step 116)
// Privacy-by-design: no raw IP is persisted by this service.
// Headers are trusted from CDNs/proxies only when configured.
// A production MaxMind/IP2Location adapter can implement lookupCountry().
// ============================================================

export interface GeoIpResult {
  countryId: number | null;
  countryIso2: string | null;
  source: 'geoip' | 'header' | 'default';
  privacyHash?: string;
}

const DEFAULT_ISO2 = process.env.GEOIP_DEFAULT_COUNTRY || 'NG';
const TRUSTED_GEO_HEADERS = (process.env.GEOIP_TRUST_HEADERS || 'true').toLowerCase() !== 'false';
const HEADER_OVERRIDES_PRIVATE = process.env.GEOIP_HEADER_OVERRIDES_PRIVATE === 'true';

function readHeader(headers: Record<string, string | string[] | undefined> | undefined, name: string): string | null {
  if (!headers) return null;
  const v = headers[name] ?? headers[name.toLowerCase()];
  if (!v) return null;
  return Array.isArray(v) ? v[0] ?? null : v;
}

export function isPrivateIp(ip: string): boolean {
  const value = ip.trim();
  if (value === '::1' || value === '::ffff:127.0.0.1' || value === '127.0.0.1') return true;
  const v4 = value.replace('::ffff:', '');
  const parts = v4.split('.').map(Number);
  if (parts.length === 4) {
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
  }
  return /^fc00:/i.test(value) || /^fe80:/i.test(value) || /^fd/i.test(value);
}

export function ipPrivacyHash(ip: string): string {
  return createHash('sha256').update(`geoip:${ip.trim()}`).digest('hex').slice(0, 32);
}

function clientIp(ip: string | undefined, headers: Record<string, string | string[] | undefined> | undefined): string | undefined {
  if (!TRUSTED_GEO_HEADERS || !headers) return ip;
  const forwardedFor = readHeader(headers, 'x-forwarded-for');
  if (forwardedFor) return forwardedFor.split(',')[0]?.trim();
  return readHeader(headers, 'x-real-ip') ?? ip;
}

/**
 * Production adapter hook. Implement MaxMind/IP2Location here without
 * changing callers. Returns null when unavailable.
 */
export async function lookupCountry(_ip: string): Promise<string | null> {
  return null;
}

export async function detectCountry(ip?: string, headers?: Record<string, string | string[] | undefined>): Promise<GeoIpResult> {
  const effectiveIp = clientIp(ip, headers);
  const privacyHash = effectiveIp ? ipPrivacyHash(effectiveIp) : undefined;

  const headerIso = TRUSTED_GEO_HEADERS
    ? readHeader(headers, 'x-vercel-ip-country') || readHeader(headers, 'cf-ipcountry')
    : null;

  if (headerIso && /^[A-Za-z]{2}$/.test(headerIso)) {
    const country = await prisma.country.findUnique({ where: { iso2: headerIso.toUpperCase() } });
    if (country) return { countryId: country.id, countryIso2: country.iso2, source: 'header', privacyHash };
  }

  if (effectiveIp && !isPrivateIp(effectiveIp)) {
    const providerIso = await lookupCountry(effectiveIp);
    if (providerIso && /^[A-Za-z]{2}$/.test(providerIso)) {
      const country = await prisma.country.findUnique({ where: { iso2: providerIso.toUpperCase() } });
      if (country) return { countryId: country.id, countryIso2: country.iso2, source: 'geoip', privacyHash };
    }
  } else if (HEADER_OVERRIDES_PRIVATE && headerIso) {
    // For local/dev behind trusted proxies, allow CDN header to override private IP.
    const country = await prisma.country.findUnique({ where: { iso2: headerIso.toUpperCase() } });
    if (country) return { countryId: country.id, countryIso2: country.iso2, source: 'header', privacyHash };
  }

  const country = await prisma.country.findUnique({ where: { iso2: DEFAULT_ISO2 } });
  return { countryId: country?.id ?? null, countryIso2: country?.iso2 ?? DEFAULT_ISO2, source: 'default', privacyHash };
}

/**
 * Country from a CDN edge header for the visitor-intelligence write path,
 * gated exactly like detectCountry(): only when GEOIP_TRUST_HEADERS is
 * enabled (default) and only for ISO codes that exist in the country table.
 * Returns null otherwise so callers fall back to the IP-based lookup —
 * an untrusted or unknown header never lands on the visitor map.
 */
export async function trustedHeaderCountry(
  headers: Record<string, string | string[] | undefined> | undefined,
): Promise<string | null> {
  if (!TRUSTED_GEO_HEADERS || !headers) return null;
  const iso = readHeader(headers, 'x-vercel-ip-country') || readHeader(headers, 'cf-ipcountry');
  if (!iso || !/^[A-Za-z]{2}$/.test(iso)) return null;
  const country = await prisma.country.findUnique({ where: { iso2: iso.toUpperCase() } });
  return country?.iso2 ?? null;
}

export async function geoIpStatus() {
  return {
    trustedGeoHeaders: TRUSTED_GEO_HEADERS,
    headerOverridesPrivate: HEADER_OVERRIDES_PRIVATE,
    defaultCountry: DEFAULT_ISO2,
    providerAdapterConfigured: false,
    privacyHashEnabled: true,
  };
}
