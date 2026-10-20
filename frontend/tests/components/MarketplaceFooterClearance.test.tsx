import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MarketplaceFooter } from '@/components/marketplace/MarketplaceFooter';
import styles from '@/components/marketplace/marketplace.module.css';
import { expectNoAxeViolations } from '../a11y/harness';

describe('MarketplaceFooter floating launcher clearance and Amazon tier structure', () => {
  it('renders the Amazon 3-band palette (#37475A / #232F3E / #131A22), clears the floating AI launcher, and preserves exact wholesale routes', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { container } = render(<MarketplaceFooter />);
    const footer = container.querySelector('footer[aria-label="WMPC wholesale footer"]');
    const clearanceContainer = footer?.querySelector(`.${styles.container}`);

    expect(footer).not.toBeNull();
    expect(footer?.className).toContain('bg-[#232F3E]');
    expect(clearanceContainer).not.toBeNull();
    expect(clearanceContainer).toHaveClass(styles.footerClearance);
    expect(footer?.querySelector('.bg-\\[\\#131A22\\]')).not.toBeNull();

    const backToTop = screen.getByRole('button', { name: 'Back to top' });
    expect(backToTop.className).toContain('bg-[#37475A]');
    fireEvent.click(backToTop);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    const allHrefs = Array.from(container.querySelectorAll('a[href]')).map((el) => el.getAttribute('href'));
    for (const href of [
      '/products',
      '/store',
      '/b2b',
      '/live',
      '/returns',
      '/vendor/onboarding',
      '/privacy',
      '/terms',
      '/all-pages',
    ]) {
      expect(allHrefs.filter((item) => item === href)).toHaveLength(1);
    }
    expect(allHrefs).not.toContain('/wallet');
    expect(container.textContent?.toLowerCase() ?? '').not.toContain('wallet');
    scrollTo.mockRestore();
  });

  it('has zero WCAG 2.1 A/AA axe violations', async () => {
    await expectNoAxeViolations(<MarketplaceFooter />);
  });
});
