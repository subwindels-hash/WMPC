import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import authReducer, { fetchProfile, sessionCleared } from '@/store/authSlice';
import { GlobalFooter } from '@/components/layout/GlobalFooter';
import { SITE_PAGES } from '@/lib/siteCatalog';
import { FOOTER_HIDDEN_HREFS } from '@/lib/siteFooter';
import type { User } from '@/types/auth.types';
import { EN_UI_COPY } from '@/lib/uiCopy/en';
import { MarketplaceFooter } from '@/components/marketplace/MarketplaceFooter';
import { saveLanguage, saveCurrency } from '@/components/sourcing-home/preferences';
import { loadManualSelection } from '@/lib/displayCurrency/preferences';
import { expectNoAxeViolations } from '../a11y/harness';

const demoUser: User = {
  id: 41,
  firstName: 'Ada',
  lastName: 'Okafor',
  email: 'ada@example.test',
  roleName: 'CUSTOMER',
  accountStatus: 'ACTIVE',
};

function renderFooter(signedIn = false, categories?: Array<{ id: number; name: string; slug: string }>) {
  const store = configureStore({
    reducer: { auth: authReducer },
  });
  if (signedIn) {
    store.dispatch(fetchProfile.pending('req', undefined));
    store.dispatch(fetchProfile.fulfilled(demoUser, 'req', undefined));
  } else {
    store.dispatch(sessionCleared());
  }
  return render(
    <Provider store={store}>
      <GlobalFooter categories={categories} />
    </Provider>,
  );
}

describe('GlobalFooter', () => {
  beforeEach(() => {
    window.localStorage.clear();
    saveLanguage('en');
    saveCurrency('NGN');
  });

  it('renders the Amazon multi-band color palette (#37475A / #232F3E / #131A22) and scrolls smoothly to top', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { container } = renderFooter();

    const footer = container.querySelector('footer[aria-label="WMPC footer"]');
    expect(footer).not.toBeNull();
    expect(footer?.className).toContain('bg-[#232F3E]');

    const backToTop = screen.getByRole('button', { name: 'Back to top' });
    expect(backToTop.className).toContain('bg-[#37475A]');
    fireEvent.click(backToTop);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    const deepBand = footer?.querySelector('.bg-\\[\\#131A22\\]');
    expect(deepBand).not.toBeNull();
    expect(footer?.textContent).toContain('WINDELS GROUP & COMPANY®');
    expect(footer?.textContent).not.toContain('WINDELS GROUP & COMPANY.');
    scrollTo.mockRestore();
  });

  it('organizes links into Amazon’s 4 primary columns, department strip, and deduplicated More on WMPC directory', () => {
    const { container } = renderFooter(false);

    const primaryNav = screen.getByRole('navigation', { name: 'Footer' });
    for (const heading of [
      'Get to Know Us',
      'Make Money with Us',
      'Shop by Category',
      'Let Us Help You',
    ]) {
      expect(within(primaryNav).getByRole('heading', { name: heading })).toBeInTheDocument();
    }

    const ecosystemNav = screen.getByRole('navigation', { name: 'More on WMPC' });
    expect(ecosystemNav).toBeInTheDocument();

    const allHrefs = Array.from(container.querySelectorAll('a[href]')).map((el) => el.getAttribute('href'));
    const guestPages = SITE_PAGES.filter((page) => !page.authOnly && !FOOTER_HIDDEN_HREFS.has(page.href));
    for (const page of guestPages) {
      expect(allHrefs.filter((href) => href === page.href)).toHaveLength(1);
    }
    expect(allHrefs.filter((href) => href === '/all-pages')).toHaveLength(1);
    expect(allHrefs).not.toContain('/wallet');
    expect(container.textContent?.toLowerCase() ?? '').not.toContain('wallet');
  });

  it('includes account and wallet destinations without duplicate routes when signed in', () => {
    const { container } = renderFooter(true, [
      { id: 0, name: 'Solar & Power', slug: 'solar-power' },
      { id: 12, name: 'Smartphones', slug: 'smartphones' },
    ]);

    expect(screen.getByRole('link', { name: 'Solar & Power' })).toHaveAttribute(
      'href',
      '/products?categoryId=solar-power',
    );
    expect(screen.getByRole('link', { name: 'Smartphones' })).toHaveAttribute(
      'href',
      '/products?categoryId=12',
    );

    const allHrefs = Array.from(container.querySelectorAll('a[href]')).map((el) => el.getAttribute('href'));
    for (const page of SITE_PAGES) {
      if (FOOTER_HIDDEN_HREFS.has(page.href)) continue;
      expect(allHrefs.filter((href) => href === page.href), page.href).toHaveLength(1);
    }
  });

  it('broadcasts wmpc:prefs-changed when the footer country selection changes', () => {
    const listener = vi.fn();
    window.addEventListener('wmpc:prefs-changed', listener);
    renderFooter(false);

    fireEvent.click(screen.getByTestId('country-currency-trigger'));
    fireEvent.change(screen.getByTestId('country-select'), { target: { value: 'NG' } });

    expect(loadManualSelection()).toEqual({ country: 'NG', currency: 'NGN' });
    expect(listener).toHaveBeenCalled();
    window.removeEventListener('wmpc:prefs-changed', listener);
  });

  it('registers every visible footer label and subtitle in EN_UI_COPY for 33-language translation', () => {
    const { container: globalContainer } = renderFooter(true);
    const { container: wholesaleContainer } = render(<MarketplaceFooter />);
    const copySet = new Set<string>(EN_UI_COPY);

    const collectMissing = (root: HTMLElement): string[] => {
      const missing: string[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const parentTag = node.parentElement?.tagName;
        const text = (node.nodeValue ?? '').replace(/\s+/g, ' ').trim();
        if (
          text &&
          /[A-Za-z]/.test(text) &&
          parentTag !== 'OPTION' &&
          parentTag !== 'STYLE' &&
          parentTag !== 'SCRIPT' &&
          !text.startsWith('©') &&
          // The country pill is personalized from the visitor's detected
          // country ("<Country> · Global"); only the base-country rendering
          // ("Nigeria · Global") is a fixed catalog string — the walker skips
          // the dynamic variants rather than demanding 57 catalog entries.
          !text.endsWith('· Global') &&
          // Country/currency codes in the selector are resolved dynamically.
          !node.parentElement?.closest('[data-testid="country-currency-trigger"]') &&
          !node.parentElement?.closest('[data-testid="footer-shopping-country"]') &&
          !copySet.has(text)
        ) {
          missing.push(text);
        }
        node = walker.nextNode();
      }
      return Array.from(new Set(missing));
    };

    expect(collectMissing(globalContainer)).toEqual([]);
    expect(collectMissing(wholesaleContainer)).toEqual([]);
  });

  it('has zero WCAG 2.1 A/AA axe violations', async () => {
    const store = configureStore({ reducer: { auth: authReducer } });
    store.dispatch(fetchProfile.pending('req', undefined));
    store.dispatch(fetchProfile.fulfilled(demoUser, 'req', undefined));
    await expectNoAxeViolations(
      <Provider store={store}>
        <GlobalFooter />
      </Provider>,
    );
  });
});
