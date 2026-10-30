import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const mock = vi.hoisted(() => ({ cachedGet: vi.fn(), get: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => false }));
vi.mock('@/components/brand/BrandLogo', () => ({ BrandLockup: () => <span>logo</span> }));
vi.mock('@/lib/api', () => ({ default: { get: mock.get } }));
vi.mock('@/lib/publicDataCache', () => ({ cachedGet: mock.cachedGet, PUBLIC_CACHE_TTL_MS: { categories: 60000 } }));

import GlobalMenu from '@/components/layout/GlobalMenu';

beforeEach(() => {
  mock.cachedGet.mockReset();
  mock.get.mockResolvedValue({ data: { data: [] } });
});

describe('mega menu categories', () => {
  it('shows every live department with its colored icon and expandable subcategory links', async () => {
    const departments: Array<{ id: number; name: string; slug: string; parent_id: number | null; icon: string; children: Array<{ id: number; name: string; slug: string; parent_id: number; icon: string; children: never[] }> }> = Array.from({ length: 31 }, (_, i) => ({ id: i + 1, name: `Department ${i + 1}`, slug: `department-${i + 1}`, parent_id: null, icon: '🎁', children: [] }));
    departments[0].children = [{ id: 100, name: 'Subcategory', slug: 'subcategory', parent_id: 1, icon: '📦', children: [] }];
    mock.cachedGet.mockResolvedValue({ data: { data: [...departments, departments[0].children[0]] } });
    render(<GlobalMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const list = await screen.findByRole('list', { name: 'Marketplace departments' });
    expect(within(list).getAllByRole('link')).toHaveLength(31);
    expect(within(list).getAllByText('🎁')).toHaveLength(31);
    expect(within(list).getByRole('link', { name: 'Department 31' })).toHaveAttribute('href', '/products?categoryId=31');
    const toggle = within(list).getByRole('button', { name: 'Show subcategories for Department 1' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const child = within(list).getByRole('link', { name: 'Subcategory' });
    expect(child).toHaveAttribute('href', '/products?categoryId=100');
    expect(within(child).getByText('📦')).toBeInTheDocument();
    fireEvent.click(child);
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).not.toBeInTheDocument();
  });

  it('offers a retry if category loading fails', async () => {
    mock.cachedGet.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { data: [] } });
    render(<GlobalMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Categories are unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No categories available yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all categories' })).toHaveAttribute('href', '/categories');
  });
});
