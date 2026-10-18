import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => false }));
vi.mock('@/components/brand/BrandLogo', () => ({ BrandLockup: () => <span>logo</span> }));

import GlobalMenu from '@/components/layout/GlobalMenu';
import { MAIN_MENU, visibleLinks } from '@/lib/navigation';

describe('GlobalMenu Menu dropdown beside the logo', () => {
  it('opens a menu of main-menu links and closes on Escape', () => {
    render(<GlobalMenu />);
    const trigger = screen.getByRole('button', { name: /^Menu/ });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const items = screen.getAllByRole('menuitem');
    expect(items.length).toBe(visibleLinks(MAIN_MENU, false).length);
    expect(items[0].getAttribute('href')).toBe(visibleLinks(MAIN_MENU, false)[0].href);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByRole('menuitem').length).toBe(0);
  });
});
