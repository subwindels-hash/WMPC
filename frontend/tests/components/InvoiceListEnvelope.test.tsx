import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The invoice list endpoints answer `{ success, data: Invoice[], meta }`. The client
// used to return that envelope as-is, so the vendor and customer invoice pages read
// `result.items` (undefined) and crashed with "Cannot read properties of undefined
// (reading 'length')". These tests pin the unwrapping and the rendered list.
const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get, post: vi.fn(), put: vi.fn() } }));
vi.mock('@/components/auth/ProtectedRoute', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/dashboard/vendor/invoices', useSearchParams: () => new URLSearchParams() }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => <a href={href} {...rest}>{children}</a> }));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

import { listVendorInvoices, listCustomerInvoices } from '@/lib/invoices';
import VendorInvoicesPage from '@/app/dashboard/vendor/invoices/page';

const envelope = {
  success: true,
  data: [
    { id: 7, invoice_number: 'INV-0007', customer_name: 'Ada Customer', status: 'SENT', total_amount: '10000', currency: 'NGN', created_at: '2026-10-27T10:00:00.000Z' },
  ],
  meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
};

beforeEach(() => {
  mocks.get.mockReset();
  mocks.get.mockResolvedValue({ data: envelope });
});

describe('invoice list envelope', () => {
  it('unwraps the vendor list into items and meta', async () => {
    const result = await listVendorInvoices({ limit: 50 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe(7);
    expect(result.meta.total).toBe(1);
  });

  it('unwraps the customer list the same way', async () => {
    const result = await listCustomerInvoices({ limit: 50 });
    expect(Array.isArray(result.items)).toBe(true);
    expect(result.items).toHaveLength(1);
  });

  it('renders the vendor invoice list instead of crashing', async () => {
    render(<VendorInvoicesPage />);
    expect(await screen.findByText('INV-0007')).toBeInTheDocument();
  });
});
