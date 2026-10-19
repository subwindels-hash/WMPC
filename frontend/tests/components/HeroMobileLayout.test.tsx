import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HeroCarousel } from '@/components/marketplace-home/MarketplaceHero';
import { B2BHero } from '@/components/b2b-home/B2BHero';
import { CommerceHero } from '@/components/commerce-home/CommerceHero';
import { SourcingCarousel } from '@/components/sourcing-home/SourcingHero';
import { ChristmasHero } from '@/components/christmas-home/ChristmasHero';
import { EnterpriseHero } from '@/components/enterprise-home/EnterpriseHero';

/**
 * On a phone the slide arrows used to be `absolute` in the top corner of the
 * artwork, directly on top of the eyebrow and headline. These tests keep the
 * layout honest: every control must be in the normal flow until a breakpoint
 * that has room for it, and no piece of the write-up may be clipped or hidden
 * at the smallest viewport.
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

/** Base-breakpoint (`absolute`) means "out of the flow on phones". */
function isOutOfFlow(className: string) {
  return className.split(/\s+/).includes('absolute');
}

describe('hero sliders keep their controls out of the write-up', () => {
  for (const hero of HEROES) {
    it(`${hero.name}: arrows are in the flow at the phone breakpoint`, () => {
      hero.render();
      const controls = [
        ...screen.queryAllByRole('button', { name: /previous (campaign|promotion)/i }),
        ...screen.queryAllByRole('button', { name: /next (campaign|promotion)/i }),
      ];
      expect(controls.length).toBeGreaterThanOrEqual(2);
      for (const control of controls) {
        expect(isOutOfFlow(control.className)).toBe(false);
      }
    });

    it(`${hero.name}: every arrow is only pinned from a wider breakpoint`, () => {
      hero.render();
      const controls = screen.getAllByRole('button').filter(button => /previous (campaign|promotion)|next (campaign|promotion)/i.test(button.getAttribute('aria-label') ?? ''));
      for (const control of controls) {
        const tokens = control.className.split(/\s+/);
        expect(tokens.some(token => /^(sm|md|lg|xl):absolute$/.test(token))).toBe(true);
        // Pinned controls must also outrank the copy layer (z-10), otherwise the
        // arrows would be painted behind the very text they used to cover.
        expect(tokens).toContain('z-20');
      }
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
