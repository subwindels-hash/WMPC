import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import HeroAdBanners, { DEFAULT_HERO_ADS } from '@/components/marketplace-home/HeroAdBanners';
import { HeroCarousel } from '@/components/marketplace-home/MarketplaceHero';

/** Compact phone hero height; reduced again so the whole section is shorter. */
const COMPACT_PHONE_HERO_HEIGHT = 200;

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

  it('keeps the homepage slider and sponsored row compact on phones', () => {
    render(
      <div>
        <HeroCarousel config={{ heading: 'Big Deals. Bigger Savings.', description: 'Shop top products.' }} />
        <HeroAdBanners layout="row" />
      </div>,
    );
    const slider = screen.getByRole('region', { name: 'Marketplace promotions', hidden: false });
    const sliderTokens = tokens(slider.className);
    expect(sliderTokens).toContain(`min-h-[${COMPACT_PHONE_HERO_HEIGHT}px]`);
    expect(sliderTokens).toContain('md:h-full');
    expect(sliderTokens.some(token => /^md:h-\[/.test(token))).toBe(false);

    const aside = screen.getByRole('complementary', { name: 'Advertisements' });
    // Two cards across at EVERY width. Stacking them on phones made the band
    // (2 x 96px + gap) taller than the 200px hero, so the phone section ended
    // up taller than tablet — the opposite of compact.
    const asideTokens = tokens(aside.className);
    expect(asideTokens).toContain('grid-cols-2');
    expect(asideTokens).not.toContain('grid-cols-1');
    expect(asideTokens.some(token => /^sm:grid-cols-1$/.test(token))).toBe(false);
    for (const link of within(aside).getAllByRole('link')) {
      const linkTokens = tokens(link.className);
      expect(linkTokens).toContain('min-h-[96px]');
      expect(linkTokens).toContain('sm:min-h-[108px]');
      expect(linkTokens).not.toContain('min-h-[150px]');
    }
  });
});
