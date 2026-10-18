import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => false }));
vi.mock('@/components/brand/BrandLogo', () => ({ BrandLockup: () => <span>logo</span> }));

import GlobalMenu from '@/components/layout/GlobalMenu';

describe('GlobalMenu three-line mega menu', () => {
  it('places the menu button before the logo and opens the mega menu', () => {
    render(<GlobalMenu />);
    const button = screen.getByRole('button', { name: 'Open menu' });
    const logo = screen.getByRole('link', { name: 'Windels Marketplace Community home' });
    expect(button.compareDocumentPosition(logo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Close menu' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('navigation', { name: 'All marketplace pages' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).toBeNull();
  });

  it('no longer renders an "All pages" button beside Join free', () => {
    render(<GlobalMenu />);
    expect(screen.queryByRole('button', { name: /All pages/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Join free' })).toBeTruthy();
  });
});
