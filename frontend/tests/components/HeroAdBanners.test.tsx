import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import HeroAdBanners, { DEFAULT_HERO_ADS } from '@/components/marketplace-home/HeroAdBanners';
import { HeroCarousel } from '@/components/marketplace-home/MarketplaceHero';

/** Stacked phone banners: two 150px cards + the 12px (gap-3) between them. */
const STACKED_BANNER_HEIGHT = 150 * 2 + 12;

function tokens(className: string) {
  return className.split(/\s+/).filter(Boolean);
}

describe('HeroAdBanners', () => {
  it('renders two stacked sponsored image banners fitted beside the slider, top then bottom', () => {
    render(<HeroAdBanners />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    expect(links[0].textContent).toContain(DEFAULT_HERO_ADS[0].heading);
    expect(links[1].textContent).toContain(DEFAULT_HERO_ADS[1].heading);
    expect(screen.getAllByText('Sponsored')).toHaveLength(2);
    const images = screen.getAllByRole('img');
    expect(images).toHaveLength(2);
    expect(images[0].getAttribute('src')).toContain('commerce-hero-deals.jpg');
    expect(images[1].getAttribute('src')).toContain('commerce-hero-fashion.jpg');
    expect(screen.getByRole('complementary', { name: 'Advertisements' })).toBeTruthy();
  });

  it('lets the banners fill the slide height instead of owning a fixed height', () => {
    render(<HeroAdBanners />);
    const aside = screen.getByRole('complementary', { name: 'Advertisements' });
    const asideTokens = tokens(aside.className);
    // The column stretches to the shared grid row from md up...
    expect(asideTokens).toContain('md:h-full');
    expect(asideTokens).toContain('md:flex-col');
    // ...so it must not pin its own height, which used to leave dead space
    // under the banners whenever the slider was taller.
    expect(asideTokens.some(token => /^md:h-\[/.test(token))).toBe(false);

    for (const link of screen.getAllByRole('link')) {
      const linkTokens = tokens(link.className);
      expect(linkTokens).toContain('h-full');
      expect(linkTokens).toContain('md:flex-1');
      expect(linkTokens).toContain('md:min-h-0');
      expect(linkTokens.some(token => /^md:h-\[/.test(token))).toBe(false);
    }
  });

  it('matches the slider on phones: two stacked banners are 312px tall', () => {
    render(
      <div>
        <HeroCarousel config={{ heading: 'Big Deals. Bigger Savings.', description: 'Shop top products.' }} />
        <HeroAdBanners />
      </div>,
    );
    const slider = screen.getByRole('region', { name: 'Marketplace promotions', hidden: false });
    const sliderTokens = tokens(slider.className);
    // Same footprint as the stacked banner pair on a phone...
    expect(sliderTokens).toContain(`min-h-[${STACKED_BANNER_HEIGHT}px]`);
    // ...and the shared row height from md up.
    expect(sliderTokens).toContain('md:h-full');
    expect(sliderTokens.some(token => /^md:h-\[/.test(token))).toBe(false);
  });
});
