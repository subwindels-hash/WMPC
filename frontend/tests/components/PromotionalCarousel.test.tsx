import fs from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PromotionalCarousel from '@/components/marketplace-home/PromotionalCarousel';
import {
  DEFAULT_PROMOTIONAL_CAROUSEL,
  LEGACY_PROMOTIONAL_CAROUSEL_SUBTITLE,
  normalizePromotionalCarousel,
  type PromotionalCard,
} from '@/components/marketplace-home/promotionalCarousel.types';
import { analyze } from '../a11y/harness';

const [imageCard, videoCard, autoplayCard] = DEFAULT_PROMOTIONAL_CAROUSEL.cards;

type ObserverCallback = ConstructorParameters<typeof IntersectionObserver>[0];

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: ObserverCallback;
  options?: IntersectionObserverInit;
  targets: Element[] = [];

  constructor(callback: ObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback;
    this.options = options;
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element) {
    this.targets.push(target);
    this.callback([{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry], this as never);
  }

  unobserve() {}
  disconnect() {}

  emit(target: Element, isIntersecting: boolean, intersectionRatio: number) {
    this.callback([{ target, isIntersecting, intersectionRatio } as IntersectionObserverEntry], this as never);
  }
}

class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const mediaQuery = {
  matches: false,
  media: '(prefers-reduced-motion: reduce)',
  onchange: null,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  dispatchEvent: vi.fn(),
};

let playMock: ReturnType<typeof vi.spyOn>;
let pauseMock: ReturnType<typeof vi.spyOn>;
let loadMock: ReturnType<typeof vi.spyOn>;
let fullscreenMock: ReturnType<typeof vi.fn>;
let scrollByMock: ReturnType<typeof vi.fn>;
let scrollToMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  MockIntersectionObserver.instances = [];
  mediaQuery.matches = false;
  Object.defineProperty(window, 'matchMedia', { writable: true, configurable: true, value: vi.fn(() => mediaQuery) });
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver as never);
  vi.stubGlobal('ResizeObserver', MockResizeObserver as never);

  playMock = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  pauseMock = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  loadMock = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  fullscreenMock = vi.fn().mockResolvedValue(undefined);
  scrollByMock = vi.fn();
  scrollToMock = vi.fn();

  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, writable: true, value: fullscreenMock });
  Object.defineProperty(HTMLElement.prototype, 'scrollBy', { configurable: true, writable: true, value: scrollByMock });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, writable: true, value: scrollToMock });
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { configurable: true, writable: true, value: vi.fn() });
  Object.defineProperty(HTMLElement.prototype, 'hasPointerCapture', { configurable: true, writable: true, value: () => false });
  Object.defineProperty(HTMLElement.prototype, 'releasePointerCapture', { configurable: true, writable: true, value: vi.fn() });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 });
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 3000 });
  Object.defineProperty(HTMLElement.prototype, 'scrollLeft', { configurable: true, writable: true, value: 0 });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 260 });
  Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
  Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLVideoElement.prototype, 'textTracks', { configurable: true, get: () => [] });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function config(cards: PromotionalCard[], title = 'Promotions in motion') {
  return { sectionTitle: title, sectionSubtitle: 'Fresh finds, live moments, and quick video previews to inspire your next buy.', cards };
}

describe('PromotionalCarousel — layout and coexistence', () => {
  it('refreshes the previous shipped subtitle while preserving administrator-written copy', () => {
    expect(normalizePromotionalCarousel({
      sectionSubtitle: LEGACY_PROMOTIONAL_CAROUSEL_SUBTITLE,
      cards: [],
    }).sectionSubtitle).toBe(DEFAULT_PROMOTIONAL_CAROUSEL.sectionSubtitle);
    expect(normalizePromotionalCarousel({
      sectionSubtitle: 'A custom campaign introduction.',
      cards: [],
    }).sectionSubtitle).toBe('A custom campaign introduction.');
  });

  it('renders image and video cards together with destinations, arrows and keyboard scrolling', () => {
    mediaQuery.matches = true; // suppress autoplay in this layout-only test
    render(<PromotionalCarousel config={config([imageCard, videoCard])} />);

    expect(screen.getByRole('heading', { name: 'Promotions in motion' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Fresh finds for every day promotion' })).toHaveAttribute('href', '/products?sort=newest');
    expect(screen.getByRole('link', { name: 'Open See it live before you buy promotion' })).toHaveAttribute('href', '/live');
    expect(document.querySelector('[data-promo-card-type="image"]')).toBeTruthy();
    expect(document.querySelector('[data-promo-card-type="video"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Scroll promotions left' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Scroll promotions right' })).toBeEnabled();

    const nav = screen.getByRole('button', { name: 'Scroll promotions right' });
    nav.focus();
    fireEvent.keyDown(nav, { key: 'ArrowRight' });
    expect(scrollByMock).toHaveBeenCalled();
  });

  it('is placed directly below Popular Categories and remains web-only', () => {
    const home = fs.readFileSync(path.resolve('src/components/marketplace-home/MarketplaceHome.tsx'), 'utf8');
    const popular = home.indexOf('<PopularCategories');
    const carousel = home.indexOf('<PromotionalCarousel');
    const topSelling = home.indexOf('<TopSellingProducts');
    const discover = home.indexOf('<DiscoverBestSellers');
    expect(popular).toBeGreaterThan(-1);
    expect(carousel).toBeGreaterThan(popular);
    expect(topSelling).toBeGreaterThan(carousel);
    expect(discover).toBeGreaterThan(topSelling);

    const mobileHome = fs.readFileSync(path.resolve('../mobile/src/screens/home/HomeScreen.tsx'), 'utf8');
    expect(mobileHome).not.toContain('PromotionalCarousel');
  });

  it('has no WCAG A/AA violations with mixed media cards', async () => {
    mediaQuery.matches = true;
    const { container } = render(<PromotionalCarousel config={config([imageCard, videoCard])} />);
    expect(await analyze(container)).toEqual([]);
  });
});

describe('PromotionalCarousel — playback controls', () => {
  it('lazy-loads video, then supports play, pause, mute, volume, captions and fullscreen', async () => {
    mediaQuery.matches = true;
    render(<PromotionalCarousel config={config([imageCard, videoCard])} />);

    expect(screen.queryByTestId('promo-video-live-studio')).toBeNull();
    expect(screen.getByTestId('promo-poster-live-studio')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Play See it live before you buy promotional video' }));
    const video = await screen.findByTestId('promo-video-live-studio') as HTMLVideoElement;
    expect(video).toHaveAttribute('src', videoCard.videoUrl);
    expect(video).toHaveAttribute('preload', 'none');
    await waitFor(() => expect(playMock).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pause See it live before you buy video' })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Mute See it live before you buy video' }));
    expect(video.muted).toBe(true);
    expect(screen.getByRole('button', { name: 'Unmute See it live before you buy video' })).toHaveAttribute('aria-pressed', 'true');

    const volume = screen.getByRole('slider', { name: 'Volume for See it live before you buy video' });
    fireEvent.change(volume, { target: { value: '0.5' } });
    expect(video.volume).toBeCloseTo(0.5);

    fireEvent.click(screen.getByRole('button', { name: 'Turn on captions for See it live before you buy video' }));
    expect(screen.getByRole('button', { name: 'Turn off captions for See it live before you buy video' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'View See it live before you buy video in full screen' }));
    expect(fullscreenMock).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Pause See it live before you buy video' }));
    expect(pauseMock).toHaveBeenCalled();
  });

  it('falls back to the poster and explanatory status when playback fails', async () => {
    mediaQuery.matches = true;
    render(<PromotionalCarousel config={config([videoCard])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play See it live before you buy promotional video' }));
    const video = await screen.findByTestId('promo-video-live-studio');
    fireEvent.error(video);

    expect(screen.getByText('Video unavailable — campaign preview shown')).toBeVisible();
    expect(screen.getByAltText(videoCard.imageAlt)).toBeVisible();
    expect(screen.queryByTestId('promo-video-live-studio')).toBeNull();
  });

  it('allows only one carousel video to own playback', async () => {
    mediaQuery.matches = true;
    const secondVideo: PromotionalCard = { ...videoCard, id: 'second-video', headline: 'Second live story' };
    render(<PromotionalCarousel config={config([videoCard, secondVideo])} />);

    fireEvent.click(screen.getByRole('button', { name: 'Play See it live before you buy promotional video' }));
    await screen.findByTestId('promo-video-live-studio');
    await waitFor(() => expect(playMock).toHaveBeenCalled());
    pauseMock.mockClear();

    fireEvent.click(screen.getByRole('button', { name: 'Play Second live story promotional video' }));
    await screen.findByTestId('promo-video-second-video');
    await waitFor(() => expect(pauseMock).toHaveBeenCalled());
  });
});

describe('PromotionalCarousel — silent autoplay and visibility', () => {
  it('starts a visible autoplay card muted and pauses/releases it when it leaves the rail', async () => {
    render(<PromotionalCarousel config={config([autoplayCard])} />);
    const video = await screen.findByTestId('promo-video-style-motion') as HTMLVideoElement;
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('loop');
    await waitFor(() => expect(playMock).toHaveBeenCalled());

    const railObserver = MockIntersectionObserver.instances.find((instance) => instance.options?.root);
    expect(railObserver?.targets[0]).toBeTruthy();
    act(() => railObserver?.emit(railObserver.targets[0], false, 0));
    await waitFor(() => expect(pauseMock).toHaveBeenCalled());
    expect(screen.queryByTestId('promo-video-style-motion')).toBeNull();
  });

  it('does not autoplay or load video when reduced motion is requested', async () => {
    mediaQuery.matches = true;
    render(<PromotionalCarousel config={config([autoplayCard])} />);
    await waitFor(() => expect(MockIntersectionObserver.instances.length).toBeGreaterThan(0));
    expect(playMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('promo-video-style-motion')).toBeNull();
    expect(screen.getByRole('button', { name: 'Play Style that moves you promotional video' })).toBeVisible();
  });

  it('pauses playback when the whole section leaves the viewport', async () => {
    render(<PromotionalCarousel config={config([autoplayCard])} />);
    await screen.findByTestId('promo-video-style-motion');
    await waitFor(() => expect(playMock).toHaveBeenCalled());
    pauseMock.mockClear();

    const sectionObserver = MockIntersectionObserver.instances.find((instance) => !instance.options?.root);
    expect(sectionObserver?.targets[0]).toBeTruthy();
    act(() => sectionObserver?.emit(sectionObserver.targets[0], false, 0));
    await waitFor(() => expect(pauseMock).toHaveBeenCalled());
  });

  it('uses the local starter set when no server config is supplied, and hides an explicitly empty server config', () => {
    const { rerender } = render(<PromotionalCarousel />);
    expect(screen.getAllByRole('link', { name: /promotion$/ }).length).toBeGreaterThan(4);
    rerender(<PromotionalCarousel config={config([])} />);
    expect(screen.queryByTestId('promotional-carousel')).toBeNull();
  });

  it('reserves the same vertical space while homepage config is loading', () => {
    const { container } = render(<PromotionalCarousel loading />);
    expect(screen.getByRole('status', { name: 'Loading promotional campaigns' })).toBeInTheDocument();
    expect(container.querySelector('section')).toHaveClass('min-h-[420px]');
    expect(loadMock).not.toHaveBeenCalled();
  });
});
