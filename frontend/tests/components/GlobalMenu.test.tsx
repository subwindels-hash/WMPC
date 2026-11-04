import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GlobalMenu from '@/components/layout/GlobalMenu';
import { analyze } from '../a11y/harness';

const state = vi.hoisted(() => ({ pathname: '/products', authenticated: false }));
vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => state.authenticated }));

beforeEach(() => { state.pathname = '/products'; state.authenticated = false; });

describe('global site navigation disclosure', () => {
  it('marks the current page and identifies the expanded navigation from its trigger', async () => {
    render(<GlobalMenu />);
    const button = screen.getByRole('button', { name: 'Open menu' });
    expect(within(screen.getByRole('navigation', { name: 'Global menu' })).getByRole('link', { name: 'Shop all products' })).toHaveAttribute('aria-current', 'page');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    const navigation = screen.getByRole('navigation', { name: 'All marketplace pages' });
    expect(button).toHaveAttribute('aria-controls', navigation.id);
    expect(button).not.toHaveAttribute('aria-haspopup');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('lets Enter open, Tab reach the links, and Escape restore focus to the trigger', async () => {
    render(<GlobalMenu />);
    const user = userEvent.setup();
    const button = screen.getByRole('button', { name: 'Open menu' });
    button.focus();
    await user.keyboard('{Enter}');
    const navigation = screen.getByRole('navigation', { name: 'All marketplace pages' });
    await user.tab();
    // The ✕ close button is the first focusable control inside the panel.
    expect(within(navigation).getByRole('button', { name: 'Close menu panel' })).toHaveFocus();
    await user.tab();
    expect(within(navigation).getAllByRole('link')[0]).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(navigation).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes when keyboard focus leaves the disclosure without trapping or stealing focus', async () => {
    render(<><GlobalMenu /><button>Continue shopping</button></>);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const links = within(screen.getByRole('navigation', { name: 'All marketplace pages' })).getAllByRole('link');
    links.at(-1)!.focus();
    await userEvent.tab();
    // The menu now sits before the logo, so Tab moves through the nav first; the
    // requirement is only that focus leaves the disclosure, which then closes.
    expect(document.activeElement).not.toBe(links.at(-1));
    expect(document.activeElement).not.toBe(document.body);
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).not.toBeInTheDocument();
  });

  it('keeps the menu open when clicking non-focusable panel content', async () => {
    render(<GlobalMenu />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const panel = screen.getByRole('navigation', { name: 'All marketplace pages' });
    await user.click(within(panel).getByText('Site menu', { exact: true }));
    expect(panel).toBeInTheDocument();
  });

  it('closes on an outside pointer interaction or route change', async () => {
    const { rerender } = render(<GlobalMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    state.pathname = '/services';
    rerender(<GlobalMenu />);
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).not.toBeInTheDocument();
  });

  it('removes private links from an open disclosure when the session clears', async () => {
    state.authenticated = true;
    const { container, rerender } = render(<GlobalMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(container.querySelector('a[href="/wallet"]')).not.toBeNull();
    state.authenticated = false;
    rerender(<GlobalMenu />);
    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
  });

  it('renders the menu and mega-menu disclosure on the opaque Amazon footer palette so every link stays readable', async () => {
    const { container } = render(<GlobalMenu />);
    expect(container.firstElementChild).toHaveClass('bg-[#232F3E]');
    expect(container.querySelector('.bg-\\[\\#131A22\\]')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const navigation = screen.getByRole('navigation', { name: 'All marketplace pages' });
    // `bg-slate-950/98` is not in Tailwind's opacity scale, so it emitted no
    // CSS at all and the panel was transparent over light page sections.
    expect(navigation).toHaveClass('bg-[#232F3E]');
    expect(navigation.className).not.toMatch(/\/98\b/);
    expect(navigation.querySelector('.bg-\\[\\#37475A\\]')).not.toBeNull();
    expect(navigation.querySelector('.bg-\\[\\#131A22\\]')).not.toBeNull();
  });

  it('has valid WCAG A/AA structure when the full navigation is open', async () => {
    const { container } = render(<GlobalMenu />);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(await analyze(container)).toEqual([]);
  });
});
