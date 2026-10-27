import fs from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import api from '@/lib/api';
import GiftCardBrands, { brandAvatarHue, externalBrandCount } from '@/components/marketplace-home/GiftCardBrands';

const brands = [
  { id: 1, name: 'Amazon', logo_url: null, category: 'shopping' },
  { id: 2, name: 'Netflix', logo_url: 'https://cdn.example.com/netflix.png', category: 'entertainment' },
  { id: 3, name: 'Steam', logo_url: null, category: 'gaming' },
];

describe('GiftCardBrands — homepage gift-card line', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the WMPC gift card plus one tile per external brand and counts only the external brands', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: brands } } as never);
    render(<GiftCardBrands />);

    expect(screen.getByRole('heading', { name: 'Gift cards' })).toBeVisible();

    // The WMPC native gift card opens the section and links to the native platform.
    expect(await screen.findByRole('link', { name: /WMPC Gift Card/ })).toHaveAttribute('href', '/gift-cards');

    // One tile per external brand, sent to the external gift-card marketplace.
    for (const brand of brands) {
      expect(screen.getByRole('link', { name: new RegExp(brand.name) })).toHaveAttribute('href', '/gift-cards/external');
    }

    // The header count follows the external gift card brands — the WMPC
    // native card is displayed in the line but never counted as a brand.
    expect(screen.getByTestId('gift-card-brand-count')).toHaveTextContent('3 brands');
    expect(externalBrandCount(brands)).toBe(3);
  });

  it('requests the live external brand catalogue', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: brands } } as never);
    render(<GiftCardBrands />);
    await screen.findByTestId('gift-card-brand-count');
    expect(api.get).toHaveBeenCalledWith('/external-gift-cards/brands', { params: { limit: 24 } });
  });

  it('keeps the WMPC card visible with a zero brand count when no external brands are connected', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('offline'));
    render(<GiftCardBrands />);

    expect(await screen.findByTestId('gift-card-brand-count')).toHaveTextContent('0 brands');
    expect(screen.getByRole('link', { name: /WMPC Gift Card/ })).toBeVisible();
  });

  it('falls back to a deterministic initials avatar when a brand has no logo', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [brands[0]] } } as never);
    render(<GiftCardBrands />);
    expect(await screen.findByRole('link', { name: /Amazon/ })).toHaveTextContent('AM');
    expect(brandAvatarHue('Amazon')).toBe(brandAvatarHue('Amazon'));
    expect(brandAvatarHue('Amazon')).not.toBe(brandAvatarHue('Netflix'));
  });

  it('keeps the gift-card rail and browsing history below More products to explore after relocating the carousel', () => {
    const home = fs.readFileSync(
      path.resolve('src/components/marketplace-home/MarketplaceHome.tsx'),
      'utf8',
    );
    const carouselIdx = home.indexOf('<PromotionalCarousel');
    const discoverIdx = home.indexOf('<DiscoverBestSellers');
    const moreIdx = home.indexOf('<MoreProducts');
    const giftIdx = home.indexOf('<GiftCardBrands');
    const browsingIdx = home.indexOf('<BrowsingHistoryRecommendations');
    expect(carouselIdx).toBeGreaterThan(-1);
    expect(discoverIdx).toBeGreaterThan(carouselIdx);
    expect(moreIdx).toBeGreaterThan(discoverIdx);
    expect(giftIdx).toBeGreaterThan(moreIdx);
    expect(browsingIdx).toBeGreaterThan(giftIdx);
  });
});
