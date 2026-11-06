import { afterEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/localization/country/route';

describe('trusted hosting country endpoint', () => {
  afterEach(() => { delete process.env.WMPC_GEO_COUNTRY_HEADER; });
  it('ignores an unconfigured or unapproved header', async () => {
    const request = new NextRequest('https://example.test/api/localization/country', { headers: { 'cf-ipcountry': 'GB', 'x-country': 'US' } });
    expect((await GET(request).json()).country).toBeNull();
    process.env.WMPC_GEO_COUNTRY_HEADER = 'x-country';
    expect((await GET(request).json()).country).toBeNull();
  });
  it('validates configured hosting values and prevents shared caching', async () => {
    process.env.WMPC_GEO_COUNTRY_HEADER = 'cf-ipcountry';
    const response = GET(new NextRequest('https://example.test/api/localization/country', { headers: { 'cf-ipcountry': 'de' } }));
    expect((await response.json()).country).toBe('DE');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect((await GET(new NextRequest('https://example.test', { headers: { 'cf-ipcountry': 'XX' } })).json()).country).toBeNull();
  });
});
