import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import HeroAdBanners, { DEFAULT_HERO_ADS } from '@/components/marketplace-home/HeroAdBanners';

describe('HeroAdBanners', () => {
  it('renders two stacked sponsored banners, top then bottom', () => {
    render(<HeroAdBanners />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0].textContent).toContain(DEFAULT_HERO_ADS[0].heading);
    expect(links[1].textContent).toContain(DEFAULT_HERO_ADS[1].heading);
    expect(screen.getAllByText('Sponsored')).toHaveLength(2);
    expect(screen.getByRole('complementary', { name: 'Advertisements' })).toBeTruthy();
  });
});
