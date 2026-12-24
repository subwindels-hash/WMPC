import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PageSections from '@/components/homepage-builder/PageSections';
import WebsitePages from '@/components/homepage-builder/WebsitePages';
import { usePageLayout } from '@/components/homepage-builder/usePageLayout';
import type { PublishedLayout, Section } from '@/components/homepage-builder/types';
import { canReplaceContent, websitePageFor, WEBSITE_PAGES } from '@/lib/websitePages';

const get = vi.fn();
vi.mock('@/lib/api', () => ({ default: { get: (...args: unknown[]) => get(...args) } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const section = (id: string, placement?: 'before' | 'after'): Section => ({
  id, type: 'text', hidden: false, placement, startsAt: '', endsAt: '',
  hideOn: { desktop: false, tablet: false, mobile: false }, columns: { desktop: 4, tablet: 3, mobile: 2 },
  style: { theme: 'white', background: '', backgroundImage: '', padding: 'md', align: 'left', border: false, animate: false },
  settings: { title: `Title ${id}` },
});
const layout = { sections: [section('above', 'before'), section('below')], data: {} } as unknown as PublishedLayout;

describe('website builder pages', () => {
  beforeEach(() => { get.mockReset(); });

  it('lists public pages only and maps addresses to them', () => {
    expect(WEBSITE_PAGES).toEqual(expect.arrayContaining(['/', '/about', '/checkout', '/products/[id]']));
    expect(WEBSITE_PAGES.some((page) => /^\/(dashboard|admin|vendor)(\/|$)/.test(page))).toBe(false);
    expect(websitePageFor('/products/42')).toBe('/products/[id]');
    expect(websitePageFor('/products/top-selling')).toBe('/products/top-selling');
    expect(websitePageFor('/pages/summer-sale')).toBe('/pages/summer-sale');
    expect(websitePageFor('/dashboard/admin')).toBeNull();
    expect(websitePageFor('/')).toBeNull();
    expect(canReplaceContent('/about')).toBe(true);
    expect(canReplaceContent('/checkout')).toBe(false);
  });

  it('puts sections above or below the page', () => {
    const { rerender } = render(<PageSections layout={layout} placement="before" preview={false} />);
    expect(screen.getByText('Title above')).toBeInTheDocument();
    expect(screen.queryByText('Title below')).toBeNull();
    rerender(<PageSections layout={layout} placement="after" preview={false} />);
    expect(screen.getByText('Title below')).toBeInTheDocument();
  });

  it('asks only for the layout of the page being viewed', async () => {
    get.mockResolvedValue({ data: { data: { layout } } });
    const Probe = ({ path }: { path: string }) => <p>{usePageLayout(path).layout ? 'has layout' : 'plain'}</p>;
    const { unmount } = render(<Probe path="/products/7" />);
    await screen.findByText('has layout');
    expect(get).toHaveBeenCalledWith('/storefront/homepage', { params: { page: '/products/[id]' } });
    unmount();
    get.mockClear();
    render(<Probe path="/dashboard" />);
    expect(screen.getByText('plain')).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('shows every page with its status in the dashboard', async () => {
    get.mockResolvedValue({ data: { data: [{ page: '/about', published: true, scheduledAt: null }, { page: '/pages/summer', published: false, scheduledAt: null }] } });
    render(<WebsitePages />);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Edit Pages · summer' })).toHaveAttribute('href', '/dashboard/admin/homepage-builder?page=%2Fpages%2Fsummer'));
    expect(screen.getByRole('link', { name: 'Edit About' }).closest('li')).toHaveTextContent('Published');
    expect(screen.getByRole('link', { name: 'Edit Terms' }).closest('li')).toHaveTextContent('Not customised');
  });
});
