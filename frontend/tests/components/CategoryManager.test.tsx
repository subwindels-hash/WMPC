import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CategoryManager from '@/components/super-admin/CategoryManager';
import api from '@/lib/api';

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/components/auth/ProtectedRoute', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
const records = [
  { id: 1, name: 'Electronics', slug: 'electronics', parent_id: null, icon: null, is_active: true, _count: { children: 1, products: 2 } },
  { id: 2, name: 'Drones', slug: 'electronics--drones', parent_id: 1, icon: '📦', is_active: true, _count: { children: 0, products: 3 } },
];

describe('super admin category management', () => {
  beforeEach(() => { vi.mocked(api.get).mockResolvedValue({ data: { data: records } }); window.scrollTo = vi.fn(); });
  it('filters categories and saves a new subcategory with its selected icon', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { data: {} } });
    render(<CategoryManager />);
    await screen.findByRole('button', { name: 'Edit Drones' });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'drones' } });
    expect(screen.getByText('1 category found')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Category name'), { target: { value: 'Tablets' } });
    fireEvent.change(screen.getByLabelText('Parent department'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Category icon'), { target: { value: '💻' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/products/categories', { name: 'Tablets', parentId: 1, icon: '💻' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Category saved');
  });
  it('requires confirmation before hiding a department', async () => {
    vi.mocked(api.patch).mockResolvedValue({ data: { data: {} } });
    render(<CategoryManager />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hide Electronics' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('subcategories will also be hidden');
    expect(api.patch).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm hide' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/products/categories/1', { isActive: false }));
    expect(await screen.findByRole('status')).toHaveTextContent('Category hidden');
  });
  it('reports loading failures and offers a retry', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('unavailable'));
    render(<CategoryManager />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load categories');
    fireEvent.click(screen.getByRole('button', { name: 'Retry list' }));
    expect(await screen.findByRole('button', { name: 'Edit Drones' })).toBeInTheDocument();
  });
});
