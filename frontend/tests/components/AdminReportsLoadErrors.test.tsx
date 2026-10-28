import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Financial reports loads five sections independently. A failed section used to be
// caught into `null`, so its figures silently showed as zero. The page must now name
// the section that failed and keep the sections that loaded.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: vi.fn() } }));
vi.mock('@/components/auth/ProtectedRoute', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));

import AdminReportsPage from '@/app/dashboard/admin/reports/page';

beforeEach(() => {
  mocks.get.mockReset();
  mocks.get.mockImplementation((url: string) => {
    if (url.startsWith('/admin/reports/revenue')) {
      return Promise.reject({ response: { data: { error: { message: 'Revenue ledger unavailable' } } } });
    }
    if (url.startsWith('/admin/audit-log')) {
      return Promise.resolve({ data: { data: [{ id: 1, action: 'LOGIN', createdAt: '2026-10-27T10:00:00.000Z' }] } });
    }
    return Promise.resolve({ data: { data: [] } });
  });
});

describe('admin financial reports load errors', () => {
  it('names the section that failed instead of showing it as zero', async () => {
    render(<AdminReportsPage />);

    const alert = await screen.findByText('Some report sections did not load');
    const region = alert.closest('div') as HTMLElement;
    expect(region).toHaveTextContent('Revenue: Revenue ledger unavailable');
    expect(region).not.toHaveTextContent('Payouts:');
    expect(region).not.toHaveTextContent('Audit log:');
  });

  it('does not show the alert when every section loads', async () => {
    mocks.get.mockImplementation(() => Promise.resolve({ data: { data: [] } }));
    render(<AdminReportsPage />);

    await screen.findByText('Financial reports');
    // allow the Promise.all to settle
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText('Some report sections did not load')).not.toBeInTheDocument();
  });
});
