import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { HeroCarousel } from '@/components/marketplace-home/MarketplaceHero';
import { B2BHero } from '@/components/b2b-home/B2BHero';
import { CommerceHero } from '@/components/commerce-home/CommerceHero';
import { SourcingCarousel } from '@/components/sourcing-home/SourcingHero';
import { ChristmasHero } from '@/components/christmas-home/ChristmasHero';
import { EnterpriseHero } from '@/components/enterprise-home/EnterpriseHero';

/**
 * Regression test for the homepage slider "Shop Now overlaps the description"
 * bug. Root cause on the default MARKETPLACE slider: below `sm` the copy
 * column was a plain block and the CTA was an inline <a>, so its `mt-*`
 * vertical margin was ignored and its padded background painted over the
 * last line of the description on narrow screens.
 *
 * jsdom has no layout engine, so these tests pin the structural contract
 * that guarantees the spacing in a real browser:
 *  - the CTA is a real box (inline-flex/flex, or a flex item) whose top
 *    margin actually takes effect, in normal flow after the description;
 *  - the CTA is never absolutely positioned at any breakpoint;
 *  - the pagination dots are in normal flow after the CTA, never an
 *    absolutely-positioned overlay that copy can slide underneath.
 * Rendered geometry (bounding-box gaps at 320–1440px) is verified with
 * Playwright screenshots — see the PR description.
 */

const LONG_HEADING = 'Extraordinarily long campaign headline that must wrap instead of being clipped on a narrow phone screen';
const LONG_DESCRIPTION = 'A deliberately long description so the layout has to wrap it across several lines on the smallest phones without hiding any of the words.';

type HeroCase = {
  name: string;
  render: () => void;
  cta: RegExp;
};

const HEROES: HeroCase[] = [
  { name: 'marketplace', render: () => render(<HeroCarousel config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />), cta: /shop now/i },
  { name: 'b2b', render: () => render(<B2BHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />), cta: /shop now/i },
  { name: 'commerce', render: () => render(<CommerceHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />), cta: /shop now/i },
  { name: 'sourcing', render: () => render(<SourcingCarousel config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />), cta: /shop now/i },
  { name: 'christmas', render: () => render(<ChristmasHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />), cta: /shop christmas deals/i },
  { name: 'enterprise', render: () => render(<EnterpriseHero config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />), cta: /shop now/i },
];

function tokens(el: Element) {
  return el.className.split(/\s+/).filter(Boolean);
}

/** `absolute` at any breakpoint takes the element out of the flow. */
function isOutOfFlow(el: Element) {
  return tokens(el).some(token => /^(sm|md|lg|xl|2xl)?:?absolute$/.test(token));
}

describe('hero slider CTA never overlaps the copy', () => {
  for (const hero of HEROES) {
    it(`${hero.name}: CTA is an in-flow box below the description with an effective top margin`, () => {
      hero.render();
      const description = screen.getByText(LONG_DESCRIPTION);
      const cta = screen.getByRole('link', { name: hero.cta });

      // Follows the description in document order.
      expect(description.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      // Never taken out of flow.
      expect(isOutOfFlow(cta)).toBe(false);
      // Its vertical margin must be able to take effect: either the CTA is
      // itself a flex-formatted box, or it is a flex item (blockified) of a
      // flex-column stack. A bare inline box would ignore mt-* — the bug.
      const parent = cta.parentElement!;
      const parentTokens = tokens(parent);
      const ctaTokens = tokens(cta);
      const isFlexBox = ctaTokens.some(token => /^(sm|md|lg|xl|2xl)?:?(inline-flex|flex)$/.test(token));
      const isFlexItem = parentTokens.includes('flex') || parentTokens.includes('inline-flex');
      expect(isFlexBox || isFlexItem).toBe(true);
      expect(ctaTokens.some(token => /^(sm|md|lg|xl|2xl)?:?mt-[1-9]/.test(token)) || parentTokens.some(token => /^(sm|md|lg|xl|2xl)?:?mt-[1-9]/.test(token)) || parentTokens.includes('flex-col')).toBe(true);
      // Long CTA labels must be allowed to wrap/shrink inside the banner.
      expect(ctaTokens).toContain('max-w-full');
    });

    it(`${hero.name}: pagination dots are in flow after the CTA, not an overlay`, () => {
      hero.render();
      const cta = screen.getByRole('link', { name: hero.cta });
      const dots = screen.getAllByRole('button').filter(button => /^show (campaign|promotion) \d+$/i.test(button.getAttribute('aria-label') ?? ''));
      expect(dots.length).toBeGreaterThanOrEqual(1);
      for (const dot of dots) {
        expect(isOutOfFlow(dot.parentElement!)).toBe(false);
        expect(cta.compareDocumentPosition(dot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
    });
  }

  it('marketplace: copy column is a flex stack with a gap at every width', () => {
    render(<HeroCarousel config={{ heading: LONG_HEADING, description: LONG_DESCRIPTION }} />);
    const cta = screen.getByRole('link', { name: /shop now/i });
    const stack = cta.parentElement!;
    const stackTokens = tokens(stack);
    // Unprefixed flex-col + gap: applies on narrow phones too, not just sm+.
    expect(stackTokens).toContain('flex');
    expect(stackTokens).toContain('flex-col');
    expect(stackTokens.some(token => /^gap-[1-9]/.test(token))).toBe(true);
    // The heading/description may wrap freely; nothing is truncated.
    expect(tokens(screen.getByRole('heading', { level: 1 }))).toContain('break-words');
    expect(tokens(screen.getByText(LONG_DESCRIPTION))).toContain('break-words');
  });
});
