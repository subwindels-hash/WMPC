import { describe, it, expect, vi, afterEach } from 'vitest';

const { countryFindUnique } = vi.hoisted(() => ({ countryFindUnique: vi.fn() }));

vi.mock('@prisma/client', () => ({
  PrismaClient: class {
    constructor() {
      return { country: { findUnique: countryFindUnique } };
    }
  },
  Prisma: {
    sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
    join: (values: unknown[]) => ({ values }),
    joinWithNewline: (values: unknown[]) => ({ values }),
    raw: (value: string) => ({ value }),
    empty: '',
  },
}));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));

import { isPrivateIp, ipPrivacyHash, trustedHeaderCountry } from '../src/services/geoIp.service.js';

afterEach(() => {
  vi.unstubAllEnvs();
  countryFindUnique.mockReset();
});

describe('Geo-IP detection', () => {
  it('detects private and loopback IPs', () => {
    expect(isPrivateIp('127.0.0.1')).toBe(true);
    expect(isPrivateIp('10.0.0.1')).toBe(true);
    expect(isPrivateIp('192.168.1.1')).toBe(true);
    expect(isPrivateIp('8.8.8.8')).toBe(false);
  });

  it('creates stable privacy hashes without exposing raw IP', () => {
    const a = ipPrivacyHash('203.0.113.10');
    const b = ipPrivacyHash('203.0.113.10');
    expect(a).toMatch(/^[a-f0-9]{32}$/);
    expect(a).toBe(b);
    expect(a).not.toContain('203.0.113.10');
  });
});

// Regression coverage for PR #187 review finding M-1: the visitor-intelligence
// write path may only trust a CDN country header under the platform's own
// GEOIP_TRUST_HEADERS gate, and only for ISO codes that exist in the
// country table — an untrusted or unknown header must never land on the map.
describe('trusted CDN country header', () => {
  it('accepts a known ISO code from a CDN header', async () => {
    countryFindUnique.mockImplementation(
      async ({ where }: { where: { iso2: string } }) =>
        where.iso2 === 'NG' || where.iso2 === 'GB' ? { id: 1, iso2: where.iso2 } : null,
    );
    expect(await trustedHeaderCountry({ 'cf-ipcountry': 'ng' })).toBe('NG');
    expect(countryFindUnique).toHaveBeenCalledWith({ where: { iso2: 'NG' } });
    expect(await trustedHeaderCountry({ 'x-vercel-ip-country': 'GB' })).toBe('GB');
  });

  it('rejects country codes that are not in the country table', async () => {
    countryFindUnique.mockResolvedValue(null);
    expect(await trustedHeaderCountry({ 'cf-ipcountry': 'ZZ' })).toBeNull();
    expect(countryFindUnique).toHaveBeenCalledWith({ where: { iso2: 'ZZ' } });
  });

  it('rejects malformed header values before touching the database', async () => {
    expect(await trustedHeaderCountry({ 'cf-ipcountry': 'not-a-country' })).toBeNull();
    expect(await trustedHeaderCountry({ 'cf-ipcountry': '' })).toBeNull();
    expect(await trustedHeaderCountry({})).toBeNull();
    expect(await trustedHeaderCountry(undefined)).toBeNull();
    expect(countryFindUnique).not.toHaveBeenCalled();
  });

  it('ignores headers entirely when GEOIP_TRUST_HEADERS is disabled', async () => {
    vi.resetModules();
    vi.stubEnv('GEOIP_TRUST_HEADERS', 'false');
    const fresh = await import('../src/services/geoIp.service.js');
    expect(await fresh.trustedHeaderCountry({ 'cf-ipcountry': 'NG' })).toBeNull();
    expect(await fresh.trustedHeaderCountry({ 'x-vercel-ip-country': 'NG' })).toBeNull();
    expect(countryFindUnique).not.toHaveBeenCalled();
    vi.resetModules();
  });
});
