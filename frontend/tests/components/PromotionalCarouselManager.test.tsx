import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  clearPublicDataCache: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: mocks.post, put: mocks.put } }));
vi.mock('@/lib/publicDataCache', () => ({ clearPublicDataCache: mocks.clearPublicDataCache }));
vi.mock('react-hot-toast', () => ({ default: { success: mocks.toastSuccess, error: mocks.toastError } }));

import PromotionalCarouselManager from '@/components/admin/PromotionalCarouselManager';

const imageCard = {
  id: 'fresh-finds',
  type: 'image',
  intro: 'NEW SEASON PICKS',
  headline: 'Fresh finds for every day',
  offer: 'From ₦3,500',
  ctaLabel: 'Shop new arrivals',
  destination: '/products?sort=newest',
  backgroundColor: '#f8e8c8',
  imageUrl: '/images/marketplace-hero-purple.jpg',
  posterUrl: '',
  imageAlt: 'A curated collection of marketplace products',
  videoUrl: '',
  captionsUrl: '',
  captionsLabel: '',
  autoplay: false,
  loop: true,
  muted: false,
  showControls: false,
  isActive: true,
  startAt: null,
  endAt: null,
  sortOrder: 0,
};

const homepage = {
  id: 7,
  name: 'WMPC Premium Marketplace',
  template: 'MARKETPLACE',
  is_active: true,
  is_default: true,
  config: {
    hero: { heading: 'Preserve me' },
    sections: [{ key: 'promoCarousel', enabled: true, order: 46 }],
    promotionalCarousel: {
      sectionTitle: 'Promotions in motion',
      sectionSubtitle: 'Image offers and video stories.',
      cards: [imageCard],
    },
  },
};

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({ data: { data: [homepage] } });
  mocks.post.mockReset().mockResolvedValue({ data: { data: { url: '/uploads/poster.jpg' } } });
  mocks.put.mockReset().mockResolvedValue({ data: { success: true } });
  mocks.clearPublicDataCache.mockReset();
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
});

describe('PromotionalCarouselManager — existing homepage admin system', () => {
  it('loads marketplace homepage config and shows a live preview without publishing', async () => {
    render(<PromotionalCarouselManager />);
    expect(await screen.findByLabelText('Headline')).toHaveValue('Fresh finds for every day');
    expect(screen.getByRole('heading', { name: 'Fresh finds for every day', level: 3 })).toBeVisible();
    expect(screen.getByText('Unpublished')).toBeVisible();
    expect(mocks.get).toHaveBeenCalledWith('/storefront/homepages');
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('creates a card, validates media upload, previews edits and saves through the protected config endpoint', async () => {
    render(<PromotionalCarouselManager />);
    await screen.findByLabelText('Headline');

    fireEvent.click(screen.getByRole('button', { name: 'Add card' }));
    expect(screen.getByLabelText('Headline')).toHaveValue('Campaign 2');

    fireEvent.change(screen.getByLabelText('Headline'), { target: { value: 'Weekend spotlight' } });
    expect(screen.getByRole('heading', { name: 'Weekend spotlight', level: 3 })).toBeVisible();

    const file = new File(['image-bytes'], 'poster.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Upload image'), { target: { files: [file] } });
    await screen.findByDisplayValue('/uploads/poster.jpg');
    expect(mocks.post).toHaveBeenCalledWith('/builder/media', expect.any(FormData));
    const formData = mocks.post.mock.calls[0][1] as FormData;
    expect(formData.get('folder')).toBe('promotional-carousel');

    fireEvent.click(screen.getAllByRole('button', { name: /Save & publish/ })[0]);
    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    const [url, body] = mocks.put.mock.calls[0] as [string, { config: Record<string, any> }];
    expect(url).toBe('/storefront/homepages/7/config');
    expect(body.config.hero).toEqual({ heading: 'Preserve me' });
    expect(body.config.promotionalCarousel.cards).toHaveLength(2);
    expect(body.config.promotionalCarousel.cards[1]).toMatchObject({
      headline: 'Weekend spotlight',
      imageUrl: '/uploads/poster.jpg',
      isActive: false,
      sortOrder: 10,
    });
    expect(mocks.clearPublicDataCache).toHaveBeenCalledWith('/storefront/homepage');
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Promotional carousel published');
  });

  it('deactivates and reorders cards, and forces muted-autoplay playback settings', async () => {
    render(<PromotionalCarouselManager />);
    await screen.findByLabelText('Headline');

    fireEvent.click(screen.getByRole('button', { name: 'Deactivate Fresh finds for every day' }));
    fireEvent.change(screen.getByLabelText('Card format'), { target: { value: 'muted_autoplay' } });
    expect((screen.getByLabelText('Start muted') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Start muted') as HTMLInputElement).disabled).toBe(true);

    // Add a second card so the first can be moved down; the selected card
    // stays selected while its position changes.
    fireEvent.click(screen.getByRole('button', { name: 'Add card' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Fresh finds for every day/ })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Move Fresh finds for every day down' }));
    fireEvent.click(screen.getAllByRole('button', { name: /Save & publish/ })[0]);

    await waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1));
    const [, body] = mocks.put.mock.calls[0] as [string, { config: Record<string, any> }];
    const cards = body.config.promotionalCarousel.cards;
    expect(cards.map((card: { headline: string }) => card.headline)).toEqual(['Campaign 2', 'Fresh finds for every day']);
    const autoplayCard = cards.find((card: { type: string }) => card.type === 'muted_autoplay');
    expect(autoplayCard).toMatchObject({ autoplay: true, muted: true, showControls: true, isActive: false });
  });

  it('surfaces a retryable error when homepage config cannot be loaded', async () => {
    mocks.get.mockRejectedValue({ response: { data: { error: { message: 'Storefront unavailable' } } } });
    render(<PromotionalCarouselManager />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Storefront unavailable');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(screen.queryByLabelText('Headline')).toBeNull();
  });
});
