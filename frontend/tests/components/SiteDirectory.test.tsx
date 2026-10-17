import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import SiteDirectory from '@/components/layout/SiteDirectory';

const state = vi.hoisted(() => ({ authenticated: false }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => state.authenticated }));
beforeEach(() => { state.authenticated = false; });

describe('full site directory visibility', () => {
  it('never includes a private wallet link or description in guest HTML', () => {
    const html = renderToString(<SiteDirectory />);
    expect(html).not.toContain('href="/wallet"');
    expect(html).not.toMatch(/My wallet|private WMPC wallet|wallet activity/);
    expect(html).toContain('href="/cart"');
  });

  it('shows public shopping and service destinations without advertising private account pages', () => {
    const { container } = render(<SiteDirectory />);
    expect(screen.getByRole('link', { name: /Shopping cart/ })).toHaveAttribute('href', '/cart');
    for (const href of ['/wallet', '/orders', '/messages', '/vendor/products']) {
      expect(container.querySelector(`a[href="${href}"]`)).toBeNull();
    }
    for (const href of ['/products', '/services', '/creator', '/affiliate', '/library']) {
      expect(container.querySelector(`a[href="${href}"]`)).not.toBeNull();
    }
  });

  it('shows a wallet only after verification and removes it immediately when verification clears', () => {
    state.authenticated = true;
    const { container, rerender } = render(<SiteDirectory />);
    expect(screen.getByRole('link', { name: /My wallet/ })).toHaveAttribute('href', '/wallet');
    state.authenticated = false;
    rerender(<SiteDirectory />);
    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
    expect(screen.queryByText(/My Account/)).not.toBeInTheDocument();
  });

  it('uses valid, resolvable heading IDs for every section, including names with spaces', () => {
    const { container } = render(<SiteDirectory />);
    for (const section of container.querySelectorAll('section[aria-labelledby]')) {
      const id = section.getAttribute('aria-labelledby')!;
      expect(id).not.toMatch(/\s/);
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});
