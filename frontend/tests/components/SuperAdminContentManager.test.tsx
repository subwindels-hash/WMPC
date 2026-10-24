import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import ContentManager from '@/components/storefront/ContentManager';
import Sidebar from '@/components/layout/Sidebar';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/lib/api', () => ({ default: mocks }));
vi.mock('react-hot-toast', () => ({ default: { success: mocks.toastSuccess, error: mocks.toastError } }));
vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/super-admin' }));

const response = (data: unknown) => ({ data: { success: true, data } });

const pageRow = { id: 7, slug: 'winter-sale', title: 'Winter Sale', status: 'DRAFT', updated_at: '2026-10-20T10:00:00.000Z' };
const postRow = { id: 3, slug: 'buyer-protection', title: 'Buyer Protection', status: 'DRAFT', updated_at: '2026-10-21T10:00:00.000Z' };

function mockLists() {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/pages') return Promise.resolve(response([pageRow]));
    // Live shape: data is a plain array of posts.
    if (url === '/blog/admin/posts') return Promise.resolve(response([postRow]));
    return Promise.resolve(response([]));
  });
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.put.mockReset();
  mocks.toastSuccess.mockReset();
  mocks.toastError.mockReset();
  mocks.post.mockResolvedValue(response({}));
  mocks.put.mockResolvedValue(response({}));
  mockLists();
});

describe('Super admin ContentManager — pages', () => {
  it('lists landing pages with status', async () => {
    render(<ContentManager />);
    expect(await screen.findByText('Winter Sale')).toBeTruthy();
    expect(screen.getByText('/winter-sale')).toBeTruthy();
    expect(screen.getByText('DRAFT')).toBeTruthy();
  });

  it('creates a page and reloads the list', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    fireEvent.change(screen.getByLabelText('New page title'), { target: { value: 'December promo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/pages', { title: 'December promo' }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    // initial load + reload after create
    await waitFor(() => expect(mocks.get.mock.calls.filter(([u]) => u === '/pages').length).toBeGreaterThanOrEqual(2));
  });

  it('refuses to create a page without a title', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    fireEvent.click(screen.getByRole('button', { name: 'Create page' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Page title is required'));
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('publishes a draft page', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/pages/7/publish'));
  });
});

describe('Super admin ContentManager — posts', () => {
  function openPostsTab() {
    fireEvent.click(screen.getByRole('tab', { name: /Posts/ }));
  }

  it('lists blog posts', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    openPostsTab();
    expect(screen.getByText('Buyer Protection')).toBeTruthy();
    expect(screen.getByText('/buyer-protection')).toBeTruthy();
  });

  it('saves a draft post', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    openPostsTab();
    fireEvent.change(screen.getByLabelText('New post title'), { target: { value: 'How WMPC protects buyers' } });
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: '<p>Escrow-backed orders.</p>' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft post' }));
    await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/blog/posts', {
      title: 'How WMPC protects buyers',
      body: '<p>Escrow-backed orders.</p>',
      status: 'DRAFT',
    }));
  });

  it('refuses to save a post without title or body', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    openPostsTab();
    fireEvent.click(screen.getByRole('button', { name: 'Save draft post' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Post title and body are required'));
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it('publishes a draft post by slug', async () => {
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    openPostsTab();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/blog/posts/buyer-protection', { status: 'PUBLISHED' }));
  });

  it('archives a published post', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/pages') return Promise.resolve(response([pageRow]));
      if (url === '/blog/admin/posts') return Promise.resolve(response([{ ...postRow, status: 'PUBLISHED' }]));
      return Promise.resolve(response([]));
    });
    render(<ContentManager />);
    await screen.findByText('Winter Sale');
    openPostsTab();
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(mocks.put).toHaveBeenCalledWith('/blog/posts/buyer-protection', { status: 'ARCHIVED' }));
  });
});

describe('Super admin ContentManager — failure handling', () => {
  it('shows a persistent alert with Retry when both feeds fail', async () => {
    mocks.get.mockRejectedValue({ response: { data: { error: { message: 'down' } } } });
    render(<ContentManager />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Content data could not be loaded');
    mocks.get.mockReset();
    mockLists();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(await screen.findByText('Winter Sale')).toBeTruthy();
  });

  it('also accepts the {items: [...]} list shape', async () => {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/pages') return Promise.resolve(response([]));
      if (url === '/blog/admin/posts') return Promise.resolve(response({ items: [postRow], meta: { total: 1 } }));
      return Promise.resolve(response([]));
    });
    render(<ContentManager />);
    fireEvent.click(await screen.findByRole('tab', { name: /Posts/ }));
    expect(await screen.findByText('Buyer Protection')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not crash on degraded payloads (empty data for every GET)', async () => {
    mocks.get.mockResolvedValue(response([]));
    render(<ContentManager />);
    // Both feeds legitimately returned empty arrays → honest empty states,
    // no fake error and no crash.
    expect(await screen.findByText('No pages yet — create the first landing page above.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /Posts/ }));
    expect(screen.getByText('No posts yet — save the first draft above.')).toBeTruthy();
  });
});

describe('SUPER_ADMIN sidebar navigation', () => {
  function renderSidebar(roleName: string) {
    const store = configureStore({
      reducer: {
        auth: () => ({
          user: { id: 1, firstName: 'Super', lastName: 'Admin', email: 'superadmin@windels.test', roleName },
          isAuthenticated: true,
          isLoading: false,
          hasInitialized: true,
        }),
      },
    });
    return render(<Provider store={store}><Sidebar /></Provider>);
  }

  it('links Blog and Page Builder for SUPER_ADMIN', () => {
    renderSidebar('SUPER_ADMIN');
    const blog = screen.getByRole('link', { name: /Blog/ }) as HTMLAnchorElement;
    expect(blog.getAttribute('href')).toBe('/dashboard/admin/blog');
    const builder = screen.getByRole('link', { name: /Page Builder/ }) as HTMLAnchorElement;
    expect(builder.getAttribute('href')).toBe('/dashboard/admin/page-builder');
  });

  it('keeps the ADMIN blog + page builder links intact', () => {
    renderSidebar('ADMIN');
    expect((screen.getByRole('link', { name: /Blog/ }) as HTMLAnchorElement).getAttribute('href')).toBe('/dashboard/admin/blog');
    expect((screen.getByRole('link', { name: /Page Builder/ }) as HTMLAnchorElement).getAttribute('href')).toBe('/dashboard/admin/page-builder');
  });
});
