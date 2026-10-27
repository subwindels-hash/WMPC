import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROMOTIONAL_CAROUSEL,
  isPromotionalCardLive,
  normalizePromotionalCard,
  normalizePromotionalCards,
  publicPromotionalCarouselConfig,
  readableTextColor,
  validateHomepagePromotionalCarousel,
  withPublicPromotionalCarousel,
} from '../src/services/promotionalCarousel.schema.js';
import {
  MAX_PROMOTIONAL_MEDIA_BYTES,
  parseByteRange,
  validatePromotionalMediaUpload,
} from '../src/utils/promotionalMedia.js';

const imageCard = {
  id: 'image-1',
  type: 'image',
  intro: 'NEW',
  headline: 'Fresh finds',
  offer: 'From ₦3,500',
  ctaLabel: 'Shop now',
  destination: '/products?sort=newest',
  backgroundColor: '#fff',
  imageUrl: '/images/marketplace-fallback.png',
  imageAlt: 'Marketplace products',
  isActive: true,
};

const videoCard = {
  ...imageCard,
  id: 'video-1',
  type: 'video',
  headline: 'See it live',
  imageUrl: '',
  posterUrl: '/images/promotions/live-studio.jpg',
  videoUrl: '/media/promotional-carousel/live-studio.mp4',
  captionsUrl: '/media/promotional-carousel/live-studio.en.vtt',
  isActive: true,
};

describe('mixed-media promotional carousel — schema', () => {
  it('mixes image and video cards in one normalized, ordered list', () => {
    const cards = normalizePromotionalCards([imageCard, videoCard]);
    expect(cards.map((card) => card.type)).toEqual(['image', 'video']);
    expect(cards.map((card) => card.sortOrder)).toEqual([0, 10]);
    expect(cards[1].showControls).toBe(true);
  });

  it('rejects missing media and unsafe destinations or media URLs', () => {
    expect(() => normalizePromotionalCard({ ...imageCard, imageUrl: '' })).toThrow(/requires imageUrl/);
    expect(() => normalizePromotionalCard({ ...videoCard, videoUrl: '' })).toThrow(/requires posterUrl and videoUrl/);
    expect(() => normalizePromotionalCard({ ...imageCard, destination: 'javascript:alert(1)' })).toThrow(/destination/);
    expect(() => normalizePromotionalCard({ ...imageCard, imageUrl: '//evil.example/x.png' })).toThrow(/imageUrl/);
    expect(() => normalizePromotionalCard({ ...imageCard, destination: 'https://user:pass@example.com/x' })).toThrow(/destination/);
  });

  it('forces muted autoplay cards to stay silent, inline-playable and controllable', () => {
    const card = normalizePromotionalCard({
      ...videoCard,
      type: 'muted_autoplay',
      autoplay: false,
      muted: false,
      showControls: false,
      loop: true,
    });
    expect(card).toMatchObject({ autoplay: true, muted: true, showControls: true, loop: true });
    const manual = normalizePromotionalCard({ ...videoCard, autoplay: true, muted: true });
    expect(manual.autoplay).toBe(false);
    expect(manual.muted).toBe(true);
  });

  it('normalizes colors and keeps headline text readable', () => {
    const card = normalizePromotionalCard({ ...imageCard, backgroundColor: '#ABC' });
    expect(card.backgroundColor).toBe('#aabbcc');
    expect(readableTextColor('#ffffff')).toBe('#111827');
    expect(readableTextColor('#101820')).toBe('#ffffff');
  });

  it('validates campaign windows and filters inactive/scheduled cards from public output', () => {
    const now = new Date('2026-10-27T12:00:00.000Z');
    const cards = normalizePromotionalCards([
      { ...imageCard, startAt: '2026-10-01T00:00:00Z', endAt: '2026-10-31T00:00:00Z' },
      { ...videoCard, isActive: false },
      { ...imageCard, id: 'future', headline: 'Future campaign', startAt: '2026-11-01T00:00:00Z' },
      { ...imageCard, id: 'expired', headline: 'Expired campaign', endAt: '2026-10-01T00:00:00Z' },
    ]);
    expect(isPromotionalCardLive(cards[0], now)).toBe(true);
    expect(isPromotionalCardLive(cards[1], now)).toBe(false);
    expect(isPromotionalCardLive(cards[2], now)).toBe(false);
    expect(isPromotionalCardLive(cards[3], now)).toBe(false);
    const publicConfig = publicPromotionalCarouselConfig({ sectionTitle: 'Offers', sectionSubtitle: 'Now', cards }, now);
    expect(publicConfig.cards.map((card) => card.id)).toEqual(['image-1']);
    expect(publicConfig.cards[0]).not.toHaveProperty('isActive');
    expect(publicConfig.cards[0]).not.toHaveProperty('startAt');
    expect(() => normalizePromotionalCard({ ...imageCard, startAt: '2026-11-02T00:00:00Z', endAt: '2026-11-01T00:00:00Z' })).toThrow(/ends before/);
  });

  it('validates carousel config without modifying unrelated homepage template config', () => {
    const config = {
      hero: { heading: 'Existing hero' },
      sections: [{ key: 'promoCarousel', enabled: true, order: 46 }],
      promotionalCarousel: { sectionTitle: 'Campaigns', sectionSubtitle: 'Now', cards: [imageCard] },
    };
    const result = validateHomepagePromotionalCarousel(config);
    expect(result.hero).toEqual(config.hero);
    expect(result.sections).toEqual(config.sections);
    expect((result.promotionalCarousel as { cards: unknown[] }).cards).toHaveLength(1);
  });

  it('keeps only public carousel fields on the active homepage response', () => {
    const homepage = {
      id: 4,
      template: 'MARKETPLACE',
      config: {
        hero: { heading: 'Keep me' },
        promotionalCarousel: {
          sectionTitle: 'Our offers',
          sectionSubtitle: 'Only live',
          cards: [
            { ...imageCard, isActive: true },
            { ...videoCard, isActive: false, id: 'hidden-video' },
          ],
        },
      },
    };
    const result = withPublicPromotionalCarousel(homepage, new Date('2026-10-27T12:00:00.000Z'));
    expect(result.config.hero).toEqual({ heading: 'Keep me' });
    expect(result.config.promotionalCarousel).toMatchObject({ sectionTitle: 'Our offers' });
    expect((result.config.promotionalCarousel as { cards: unknown[] }).cards).toHaveLength(1);
    expect(result.config.promotionalCarousel).not.toHaveProperty('cards.0.isActive');
  });

  it('upgrades the previous default subtitle on public homepage responses', () => {
    const homepage = {
      id: 5,
      config: {
        promotionalCarousel: {
          sectionSubtitle: 'Image offers, live stories and silent video previews.',
          cards: [],
        },
      },
    };
    const result = withPublicPromotionalCarousel(homepage, new Date('2026-10-27T12:00:00.000Z'));
    expect(result.config.promotionalCarousel).toMatchObject({
      sectionSubtitle: DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle,
    });
  });

  it('falls back to active starter cards if public carousel config is invalid', () => {
    const homepage = { id: 1, config: { promotionalCarousel: { cards: [{ nope: true }] } } };
    const result = withPublicPromotionalCarousel(homepage, new Date('2026-10-27T12:00:00.000Z'));
    const carousel = result.config.promotionalCarousel as { cards: unknown[] };
    expect(carousel.cards.length).toBe(DEFAULT_PROMOTIONAL_CAROUSEL.cards.length);
  });
});

describe('mixed-media promotional carousel — uploads and range delivery', () => {
  it('accepts only matching media MIME, extension and size', () => {
    expect(validatePromotionalMediaUpload({ originalname: 'clip.MP4', mimetype: 'video/mp4', size: 2048 }).kind).toBe('video');
    expect(validatePromotionalMediaUpload({ originalname: 'poster.webp', mimetype: 'image/webp', size: 2048 }).kind).toBe('image');
    expect(validatePromotionalMediaUpload({ originalname: 'captions.vtt', mimetype: 'text/vtt', size: 64 }).kind).toBe('captions');
    expect(() => validatePromotionalMediaUpload({ originalname: 'clip.mp4.exe', mimetype: 'video/mp4', size: 2048 })).toThrow(/must be/);
    expect(() => validatePromotionalMediaUpload({ originalname: 'poster.svg', mimetype: 'image/svg+xml', size: 2048 })).toThrow(/must be/);
    expect(() => validatePromotionalMediaUpload({ originalname: 'clip.mp4', mimetype: 'video/mp4', size: MAX_PROMOTIONAL_MEDIA_BYTES + 1 })).toThrow(/MB/);
  });

  it('parses open, closed and suffix byte ranges safely', () => {
    expect(parseByteRange('bytes=0-', 1000)).toEqual({ start: 0, end: 999 });
    expect(parseByteRange('bytes=100-199', 1000)).toEqual({ start: 100, end: 199 });
    expect(parseByteRange('bytes=900-9999', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseByteRange('bytes=-200', 1000)).toEqual({ start: 800, end: 999 });
    expect(parseByteRange('bytes=abc-def')).toBeNull();
    expect(parseByteRange('bytes=200-100')).toBeNull();
    expect(parseByteRange('bytes=2000-3000', 1000)).toBeNull();
  });

  it('wires validation into the existing storefront config and builder upload paths', () => {
    const storefrontService = fs.readFileSync(path.resolve('src/services/storefront.service.ts'), 'utf8');
    const storefrontController = fs.readFileSync(path.resolve('src/controllers/storefront.controller.ts'), 'utf8');
    const builderStudio = fs.readFileSync(path.resolve('src/services/builderStudio.service.ts'), 'utf8');
    const uploadMiddleware = fs.readFileSync(path.resolve('src/middleware/upload.middleware.ts'), 'utf8');
    expect(storefrontService).toContain('validateHomepagePromotionalCarousel');
    expect(storefrontController).toContain('withPublicPromotionalCarousel');
    expect(builderStudio).toContain('PROMOTIONAL_MEDIA_FOLDER');
    expect(uploadMiddleware).toContain('Accept-Ranges');
    expect(uploadMiddleware).toContain('Range: rawRange');
  });
});
