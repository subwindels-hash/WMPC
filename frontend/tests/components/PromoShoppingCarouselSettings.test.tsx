import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PromoShoppingCarouselSettings from '@/components/storefront/PromoShoppingCarouselSettings';
import type { Homepage } from '@/types/store.types';

const mocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('react-hot-toast', () => ({
  default: { success: mocks.success, error: mocks.error },
}));

const homepage: Homepage = {
  id: 42,
  name: 'WMPC Marketplace',
  template: 'MARKETPLACE',
  config: {
    hero: { heading: 'Marketplace hero' },
    sections: [{ key: 'promoShoppingCarousel', enabled: true, order: 50 }],
  },
  is_active: true,
  is_default: true,
};

describe('PromoShoppingCarouselSettings — admin controls', () => {
  beforeEach(() => {
    mocks.success.mockReset();
    mocks.error.mockReset();
  });

  it('saves editable section copy and image fit without replacing other homepage config', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<PromoShoppingCarouselSettings homepage={homepage} onSave={onSave} />);

    fireEvent.change(screen.getByLabelText('Section heading'), { target: { value: 'Weekend promotions' } });
    fireEvent.change(screen.getByLabelText('Section description'), { target: { value: 'Fresh deals from WMPC sellers.' } });
    fireEvent.change(screen.getByLabelText('Promotional image fit'), { target: { value: 'contain' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save promotions settings' }));

    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(onSave).toHaveBeenCalledWith({
      hero: { heading: 'Marketplace hero' },
      sections: [{ key: 'promoShoppingCarousel', enabled: true, order: 50 }],
      promoShoppingCarousel: {
        title: 'Weekend promotions',
        subtitle: 'Fresh deals from WMPC sellers.',
        imageFit: 'contain',
      },
    });
    expect(mocks.success).toHaveBeenCalledWith('Today’s promotions settings saved');
  });

  it('uses the defaults when no section copy has been saved yet', () => {
    render(<PromoShoppingCarouselSettings homepage={homepage} onSave={vi.fn()} />);
    expect(screen.getByLabelText('Section heading')).toHaveValue("Today's promotions");
    expect(screen.getByLabelText('Section description')).toHaveValue('Discover seasonal favourites, standout deals, and fresh finds from trusted WMPC sellers.');
    expect(screen.getByLabelText('Promotional image fit')).toHaveValue('cover');
  });

  it('is exposed in HomepageManager beside the mixed-media section editor', () => {
    const manager = fs.readFileSync(path.resolve('src/components/storefront/HomepageManager.tsx'), 'utf8');
    expect(manager).toContain('<PromoShoppingCarouselSettings');
    expect(manager).toContain('Edit Promotions in motion cards and section copy');
  });
});
