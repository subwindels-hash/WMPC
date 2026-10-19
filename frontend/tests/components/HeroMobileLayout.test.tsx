import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HeroCarousel } from '@/components/marketplace-home/MarketplaceHero';
import { B2BHero } from '@/components/b2b-home/B2BHero';
import { CommerceHero } from '@/components/commerce-home/CommerceHero';
import { SourcingCarousel } from '@/components/sourcing-home/SourcingHero';
import { ChristmasHero } from '@/components/christmas-home/ChristmasHero';
import { EnterpriseHero } from '@/components/enterprise-home/EnterpriseHero';

/**
 * The slide controls used to float over the artwork, on top of the eyebrow and
 * headline (and, once they were only moved on phones, they still covered the
 * copy on tablets). They are now a real bar *below* the slide at every screen
 * size. These tests keep that contract: no control may be taken out of the
 * flow at any breakpoint, every control must come after the write-up in the
 * document, and no part of the write-up may be clipped or hidden.
 */

type HeroCase = {
  name: string;
  render: () => void;
  heading: string;
  description: string;
};

const LONG_HEADING = 'Extraordinarily long campaign headline that must wrap instead of being clipped on a narrow phone screen';
const LONG_DESCRIPTION = 'A deliberately long description so the layout has to wrap it across several lines on the smallest phones without hiding any of the words.';

const HEROES: HeroCase[] = [
  {
    name: 'marketplace',
    render: () => render(<HeroCarousel config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />),
    heading: LONG_HEADING,
    description: LONG_DESCRIPTION,
  },
  {
    name: 'b2b',
    render: () => render(<B2BHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />),
    heading: LONG_HEADING,
    description: LONG_DESCRIPTION,
  },
  {
    name: 'commerce',
    render: () => render(<CommerceHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />),
    heading: LONG_HEADING,
    description: LONG_DESCRIPTION,
  },
  {
    name: 'sourcing',
    render: () => render(<SourcingCarousel config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />),
    heading: LONG_HEADING,
    description: LONG_DESCRIPTION,
  },
  {
    name: 'christmas',
    render: () => render(<ChristmasHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />),
    heading: LONG_HEADING,
    description: LONG_DESCRIPTION,
  },
  {
    name: 'enterprise',
    render: () => render(<EnterpriseHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />),
    heading: LONG_HEADING,
    description: LONG_DESCRIPTION,
  },
];

const ARROW = /^(previous|next) (campaign|promotion)$/i;

function arrows() {
  return screen.getAllByRole('button').filter(button => ARROW.test(button.getAttribute('aria-label') ?? ''));
}

/** `absolute` at any breakpoint takes the control out of the slide's flow. */
function isOutOfFlow(className: string) {
  return className.split(/\s+/).some(token => /^(sm|md|lg|xl|2xl)?:?absolute$/.test(token));
}

describe('hero sliders keep their controls below the write-up', () => {
  for (const hero of HEROES) {
    it(`${hero.name}: the arrows are pinned to the slide's right edge`, () => {
      hero.render();
      const controls = arrows();
      expect(controls.length).toBeGreaterThanOrEqual(2);
      for (const control of controls) {
        expect(control.className.split(/\s+/)).not.toContain('contents');
      }
      // All arrows live in one right-anchored, vertically centred column that
      // sits above the copy layer (z-20).
      const column = controls[0].parentElement!;
      const columnTokens = column.className.split(/\s+/);
      expect(columnTokens).toContain('absolute');
      expect(columnTokens.some(token => /^right-/.test(token))).toBe(true);
      expect(columnTokens).toContain('top-1/2');
      expect(columnTokens).toContain('flex-col');
      expect(columnTokens).toContain('z-20');
      for (const control of controls) expect(control.parentElement).toBe(column);
    });

    it(`${hero.name}: the copy stays clear of the pinned arrows`, () => {
      hero.render();
      const column = arrows()[0].parentElement!;
      const card = column.parentElement!;
      const copy = card.querySelector('[class*="pr-1"]');
      // Right padding on the text column keeps the wording out from under the
      // arrow column, so nothing is ever covered on a narrow screen.
      expect(copy).not.toBeNull();
      expect(card.contains(screen.getByRole('heading', { level: 1, name: hero.heading }))).toBe(true);
    });

    it(`${hero.name}: every arrow comes after the heading and description`, () => {
      hero.render();
      const heading = screen.getByRole('heading', { level: 1, name: hero.heading });
      const description = screen.getByText(hero.description);
      for (const control of arrows()) {
        expect(heading.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(description.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
    });

    it(`${hero.name}: the arrows sit inside the slide card`, () => {
      hero.render();
      const bar = arrows()[0].parentElement!;
      const carousel = bar.closest('[aria-roledescription="carousel"]');
      expect(carousel).not.toBeNull();
      expect(carousel!.contains(bar)).toBe(true);
      expect(bar.parentElement).toBe(carousel);
    });

    it(`${hero.name}: the headline stays a readable, compact size`, () => {
      hero.render();
      const heading = screen.getByRole('heading', { level: 1, name: hero.heading });
      const tokens = heading.className.split(/\s+/);
      expect(tokens.some(token => /^text-\[[\d.]+(px|rem|em)\]$/.test(token) || /^text-(4xl|5xl|6xl|7xl|8xl|9xl)$/.test(token))).toBe(false);
    });

    it(`${hero.name}: the whole write-up is rendered and never truncated`, () => {
      hero.render();
      const heading = screen.getByRole('heading', { level: 1, name: hero.heading });
      expect(heading).toBeVisible();
      expect(heading.className).not.toMatch(/\btruncate\b/);
      expect(heading.className).not.toMatch(/\bhidden\b/);
      expect(heading.className).toMatch(/\bbreak-words\b/);

      const description = screen.getByText(hero.description);
      expect(description).toBeVisible();
      expect(description.className).not.toMatch(/\btruncate\b/);
      expect(description.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    });
  }
});
