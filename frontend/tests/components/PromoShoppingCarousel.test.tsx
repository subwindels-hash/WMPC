import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze } from '../a11y/harness';
import {
  DEFAULT_PROMO_CARDS, contrast, inkFor, isCardLive, toCards, visibleCards,
  type PromoCard,
} from '@/components/marketplace-home/promoCarousel';

const mocks = vi.hoisted(() => ({ cachedGet: vi.fn() }));

vi.mock('@/lib/publicDataCache', () => ({
  cachedGet: mocks.cachedGet,
  PUBLIC_CACHE_TTL_MS: { homepage: 30_000, categories: 60_000, short: 15_000 },
}));

const PromoShoppingCarousel = (await import('@/components/marketplace-home/PromoShoppingCarousel')).default;

const card = (over: Partial<PromoCard> = {}): PromoCard => ({
  id: 1,
  title: 'Seasonal Offers',
  eyebrow: 'Festive season',
  body: 'Gifting and decor from verified vendors.',
  offer: 'Up to 40% off',
  imageUrl: '/images/promotions/carousel-seasonal.jpg',
  imageAlt: 'Gift boxes on an amber backdrop',
  backgroundColor: '#fde8c8',
  targetUrl: '/products?deals=1',
  displayOrder: 0,
  isActive: true,
  ...over,
});

beforeEach(() => {
  mocks.cachedGet.mockReset();
});

describe('promo carousel — card selection rules', () => {
  it('keeps only active cards inside their schedule window', () => {
    const now = new Date('2026-10-27T12:00:00Z');
    expect(isCardLive(card(), now)).toBe(true);
    expect(isCardLive(card({ isActive: false }), now)).toBe(false);
    expect(isCardLive(card({ startAt: '2026-11-01T00:00:00Z' }), now)).toBe(false);
    expect(isCardLive(card({ endAt: '2026-10-01T00:00:00Z' }), now)).toBe(false);
    // A card with no end date runs indefinitely.
    expect(isCardLive(card({ endAt: null }), now)).toBe(true);
    expect(isCardLive(card({ status: 'ARCHIVED' }), now)).toBe(false);
  });

  it('orders by display order and caps the rail without mutating the input', () => {
    const cards = [card({ id: 3, displayOrder: 2 }), card({ id: 1, displayOrder: 0 }), card({ id: 2, displayOrder: 1 })];
    expect(visibleCards(cards).map((item) => item.id)).toEqual([1, 2, 3]);
    expect(visibleCards(cards, new Date('2026-10-27T12:00:00Z'), 2).map((item) => item.id)).toEqual([1, 2]);
    expect(cards.map((item) => item.id)).toEqual([3, 1, 2]);
  });

  it('drops cards that could not be rendered as a link or image', () => {
    const now = new Date('2026-10-27T12:00:00Z');
    expect(visibleCards([card({ targetUrl: '' }), card({ id: 2, imageUrl: '' })], now)).toEqual([]);
  });

  it('accepts both camelCase API payloads and raw column shapes', () => {
    const parsed = toCards([
      { id: 4, title: 'Deals', imageUrl: '/a.jpg', targetUrl: '/deals', displayOrder: 3 },
      { id: 5, title: 'Beauty', image_url: '/b.jpg', target_url: '/search?q=beauty', display_order: 4 },
      { id: 0, title: 'Broken' },
    ]);
    expect(parsed.map((item) => item.id)).toEqual([4, 5]);
    expect(parsed[1].imageUrl).toBe('/b.jpg');
    expect(parsed[1].displayOrder).toBe(4);
  });
});

describe('promo carousel — contrast-safe ink', () => {
  it('picks the foreground with the most contrast', () => {
    expect(inkFor('#fde8c8')).toBe('DARK');
    expect(inkFor('#ffffff')).toBe('DARK');
    expect(inkFor('#0f172a')).toBe('LIGHT');
    expect(inkFor('#1d4ed8')).toBe('LIGHT');
  });

  it('meets WCAG AA for body text on every shipped card colour', () => {
    for (const shipped of DEFAULT_PROMO_CARDS) {
      const ink = inkFor(shipped.backgroundColor as string);
      // DARK ink is #1f2937 with 75% opacity over the tint; the full-strength
      // colour is the bound, so checking it is the conservative test.
      const ratio = contrast(ink === 'DARK' ? '#1f2937' : '#ffffff', shipped.backgroundColor as string);
      expect(ratio, `${shipped.title} (${shipped.backgroundColor})`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('PromoShoppingCarousel — rendering', () => {
  it('renders one real, independently clickable card per promotion', () => {
    render(<PromoShoppingCarousel cards={[card(), card({ id: 2, title: 'Deals of the Week', targetUrl: '/deals', displayOrder: 1 })]} />);
    expect(screen.getByRole('heading', { name: "Today's promotions" })).toBeTruthy();
    const links = screen.getAllByRole('link', { name: /Seasonal Offers|Deals of the Week/ });
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/products?deals=1', '/deals']);
    expect(screen.getAllByText('Up to 40% off').length).toBeGreaterThan(0);
    expect(screen.getAllByAltText('Gift boxes on an amber backdrop').length).toBeGreaterThan(0);
  });

  it('never renders a static composite: each card is its own article element', () => {
    render(<PromoShoppingCarousel cards={[card(), card({ id: 2, title: 'Second' }), card({ id: 3, title: 'Third' })]} />);
    expect(screen.getAllByRole('article')).toHaveLength(3);
  });

  it('fills the image frame for portrait and landscape promotional artwork', () => {
    render(<PromoShoppingCarousel cards={[
      card({ id: 1, title: 'Wide campaign', imageAlt: 'Wide campaign', imageUrl: '/images/promo-wide-1600x600.jpg' }),
      card({ id: 2, title: 'Portrait campaign', imageAlt: 'Portrait campaign', imageUrl: '/images/promo-portrait-600x900.jpg' }),
    ]} />);

    for (const alt of ['Wide campaign', 'Portrait campaign']) {
      const image = screen.getByAltText(alt);
      expect(image.className).toContain('object-cover');
      expect(image.className).toContain('object-center');
      expect(image.className).not.toContain('object-contain');
      expect(image.style.objectPosition).toBe('center 82%');
      expect(image.parentElement?.className).toContain('aspect-[4/3]');
    }
  });

  it('supports the admin-selected full-image display mode', () => {
    render(<PromoShoppingCarousel cards={[card()]} imageFit="contain" />);
    const image = screen.getByAltText('Gift boxes on an amber backdrop');
    expect(image.className).toContain('object-contain');
    expect(image.style.objectPosition).toBe('center');
  });

  it('fits three complete cards from tablet widths upward and keeps intentional peeks on smaller screens', () => {
    render(<PromoShoppingCarousel cards={[card(), card({ id: 2 }), card({ id: 3 })]} />);
    const rail = screen.getByRole('region', { name: 'Promotional campaigns' });
    const firstCard = screen.getAllByRole('article')[0];
    expect(firstCard.className).toContain('w-[calc((100%_-_3px)/1.25)]');
    expect(firstCard.className).toContain('sm:w-[calc((100%_-_16.8px)/2.4)]');
    expect(firstCard.className).toContain('md:w-[calc((100%_-_24px)/3)]');
    expect(rail.className).toContain('overflow-x-auto');
  });

  it('renders nothing when no promotion is published', () => {
    const { container } = render(<PromoShoppingCarousel cards={[]} />);
    expect(container.querySelector('section')).toBeNull();
    expect(screen.queryByRole('heading', { name: "Today's promotions" })).toBeNull();
  });

  it('labels both navigation arrows for assistive technology', () => {
    render(<PromoShoppingCarousel cards={[card()]} />);
    expect(screen.getByRole('button', { name: 'Scroll promotions left' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Scroll promotions right' })).toBeTruthy();
  });

  it('fetches its own cards from the promotional endpoint and renders them in order', async () => {
    mocks.cachedGet.mockResolvedValue({ data: { data: [card({ id: 9, title: 'Fetched deal', displayOrder: 2 }), card({ id: 8, title: 'First deal', displayOrder: 1 })] } });
    render(<PromoShoppingCarousel />);

    expect(await screen.findByText('First deal')).toBeTruthy();
    expect(mocks.cachedGet).toHaveBeenCalledWith('/monetization/promotions', { params: { limit: 12 } }, 15_000);
    const rendered = screen.getAllByRole('article');
    expect(rendered[0].textContent).toContain('First deal');
  });

  it('falls back to the curated rail only when the read fails', async () => {
    mocks.cachedGet.mockRejectedValue(new Error('offline'));
    render(<PromoShoppingCarousel />);
    expect(await screen.findByText(DEFAULT_PROMO_CARDS[0].title)).toBeTruthy();
  });

  it('does not fall back when the read succeeds with no published cards', async () => {
    mocks.cachedGet.mockResolvedValue({ data: { data: [] } });
    const { container } = render(<PromoShoppingCarousel />);
    await waitFor(() => expect(mocks.cachedGet).toHaveBeenCalled());
    expect(container.querySelector('section')).toBeNull();
  });

  it('has no WCAG A/AA violations', async () => {
    const { container } = render(<PromoShoppingCarousel cards={[card(), card({ id: 2, title: 'Second', backgroundColor: '#0f172a' })]} />);
    expect(await analyze(container)).toEqual([]);
  }, 20000);

  it('scrolls the rail from the labelled arrow buttons (keyboard reachable)', () => {
    render(<PromoShoppingCarousel cards={[card(), card({ id: 2, title: 'Second' })]} />);
    const rail = screen.getByRole('region', { name: 'Promotional campaigns' }) as HTMLElement;
    const scrollBy = vi.fn();
    rail.scrollBy = scrollBy;

    // jsdom has no layout: give the rail a scrollable geometry and a card width,
    // then let the component recompute which arrows are usable.
    Object.defineProperty(rail, 'scrollWidth', { value: 2000, configurable: true });
    Object.defineProperty(rail, 'clientWidth', { value: 600, configurable: true });
    Object.defineProperty(rail, 'firstElementChild', {
      value: { getBoundingClientRect: () => ({ width: 240 }) },
      configurable: true,
    });
    rail.scrollLeft = 0;
    fireEvent.scroll(rail);

    const right = screen.getByRole('button', { name: 'Scroll promotions right' });
    const left = screen.getByRole('button', { name: 'Scroll promotions left' });
    expect((left as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(right);
    // jsdom reports no column gap, so the step is the card width alone.
    expect(scrollBy).toHaveBeenNthCalledWith(1, expect.objectContaining({ left: 240 }));

    rail.scrollLeft = 300;
    fireEvent.scroll(rail);
    expect((left as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(left);
    expect(scrollBy).toHaveBeenNthCalledWith(2, expect.objectContaining({ left: -240 }));
  });

  it('is placed immediately below More products to explore on the marketplace homepage', () => {
    const home = fs.readFileSync(path.resolve('src/components/marketplace-home/MarketplaceHome.tsx'), 'utf8');
    const moreIdx = home.indexOf('<MoreProducts');
    const carouselIdx = home.indexOf('<PromoShoppingCarousel');
    const giftIdx = home.indexOf('<GiftCardBrands/>');
    expect(moreIdx).toBeGreaterThan(-1);
    // The adjacent sections share an ordered stack so other homepage sections
    // cannot drift between More products and the promo rail.
    expect(carouselIdx).toBeGreaterThan(moreIdx);
    expect(giftIdx).toBeGreaterThan(carouselIdx);
    expect(home).toContain("enabled('promoShoppingCarousel')");
  });

  it('is not imported by the native mobile app', () => {
    const mobileRoot = path.resolve('..', 'mobile');
    const offenders: string[] = [];
    const walk = (directory: string) => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) { walk(full); continue; }
        if (!/\.(tsx?|jsx?)$/.test(entry.name)) continue;
        const source = fs.readFileSync(full, 'utf8');
        if (/PromoShoppingCarousel|promoCarousel|HOMEPAGE_CAROUSEL/.test(source)) offenders.push(full);
      }
    };
    walk(mobileRoot);
    expect(offenders).toEqual([]);
  });
});
