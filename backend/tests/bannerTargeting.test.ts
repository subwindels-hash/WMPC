import { describe, it, expect } from 'vitest';
import {
  bannerMatchesViewer,
  rankBanners,
  resolveBannerDestination,
  assertBannerDestination,
  isWindowLive,
} from '../src/services/monetization.service.js';

// Customer Marketplace Experience §6 — admin-managed banner advertisements.

const unrestricted = {
  target_audience: 'ALL',
  target_countries: [] as string[],
  target_states: [] as string[],
  target_cities: [] as string[],
};

describe('banner targeting: audience', () => {
  it('ALL matches every viewer, signed in or not', () => {
    expect(bannerMatchesViewer(unrestricted, { audience: 'GUESTS' })).toBe(true);
    expect(bannerMatchesViewer(unrestricted, { audience: 'RETURNING_CUSTOMERS' })).toBe(true);
    expect(bannerMatchesViewer(unrestricted, {})).toBe(true);
  });

  it('a targeted audience excludes everyone else', () => {
    const banner = { ...unrestricted, target_audience: 'NEW_CUSTOMERS' };
    expect(bannerMatchesViewer(banner, { audience: 'NEW_CUSTOMERS' })).toBe(true);
    expect(bannerMatchesViewer(banner, { audience: 'RETURNING_CUSTOMERS' })).toBe(false);
  });

  it('treats an unidentified viewer as a guest', () => {
    const guestsOnly = { ...unrestricted, target_audience: 'GUESTS' };
    expect(bannerMatchesViewer(guestsOnly, {})).toBe(true);
    expect(bannerMatchesViewer(guestsOnly, { audience: null })).toBe(true);
  });
});

describe('banner targeting: geography', () => {
  it('an empty geo list means unrestricted', () => {
    expect(bannerMatchesViewer(unrestricted, { country: 'Nigeria' })).toBe(true);
    expect(bannerMatchesViewer(unrestricted, {})).toBe(true);
  });

  it('matches case- and whitespace-insensitively', () => {
    const banner = { ...unrestricted, target_countries: ['Nigeria'], target_cities: ['Lagos'] };
    expect(bannerMatchesViewer(banner, { country: ' nigeria ', city: 'LAGOS' })).toBe(true);
  });

  it('excludes a viewer outside the targeted geography', () => {
    const banner = { ...unrestricted, target_states: ['Lagos', 'Abuja'] };
    expect(bannerMatchesViewer(banner, { state: 'Kano' })).toBe(false);
    expect(bannerMatchesViewer(banner, { state: 'Abuja' })).toBe(true);
  });

  it('does not serve a geo-restricted banner to an unknown location', () => {
    const banner = { ...unrestricted, target_countries: ['Nigeria'] };
    expect(bannerMatchesViewer(banner, {})).toBe(false);
  });

  it('AND-s country, state and city', () => {
    const banner = { ...unrestricted, target_countries: ['Nigeria'], target_cities: ['Lagos'] };
    expect(bannerMatchesViewer(banner, { country: 'Nigeria', city: 'Ibadan' })).toBe(false);
    expect(bannerMatchesViewer(banner, { country: 'Nigeria', city: 'Lagos' })).toBe(true);
  });
});

describe('banner ranking', () => {
  it('orders by priority, then newest first, without mutating the input', () => {
    const input = [
      { id: 1, priority: 1, created_at: new Date('2026-01-01') },
      { id: 2, priority: 9, created_at: new Date('2026-01-01') },
      { id: 3, priority: 9, created_at: new Date('2026-02-01') },
    ];
    const ranked = rankBanners(input);
    expect(ranked.map((b) => b.id)).toEqual([3, 2, 1]);
    expect(input.map((b) => b.id)).toEqual([1, 2, 3]);
  });
});

describe('banner destinations', () => {
  it('resolves entity destinations to canonical WMPC routes', () => {
    expect(resolveBannerDestination({ destination_type: 'PRODUCT', destination_id: 42, target_url: '/x' })).toBe('/products/42');
    expect(resolveBannerDestination({ destination_type: 'VENDOR', destination_id: 7, target_url: '/x' })).toBe('/stores/7');
    expect(resolveBannerDestination({ destination_type: 'CATEGORY', destination_id: 3, target_url: '/x' })).toBe('/search?category=3');
  });

  it('falls back to the raw URL for URL destinations', () => {
    expect(resolveBannerDestination({ destination_type: 'URL', destination_id: null, target_url: '/deals' })).toBe('/deals');
  });

  it('rejects an entity destination with no id', () => {
    expect(() => assertBannerDestination('PRODUCT', undefined)).toThrow();
    expect(() => assertBannerDestination('URL', undefined)).not.toThrow();
  });
});

describe('banner expiry (§6: expired banners must stop displaying)', () => {
  const banner = { start_at: new Date('2026-01-01'), end_at: new Date('2026-01-31'), is_active: true };

  it('stops serving after end_at', () => {
    expect(isWindowLive(banner, new Date('2026-01-15'))).toBe(true);
    expect(isWindowLive(banner, new Date('2026-02-01'))).toBe(false);
  });
});
