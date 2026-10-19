import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeliveryDashboard from '@/app/dashboard/delivery/page';
import ControlAdminDashboard from '@/app/dashboard/control-admin/page';

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/dashboard/delivery',
}));
vi.mock('@/lib/api', () => ({ default: mocks }));
// Dashboard chrome (Navbar/Search/Cart) needs the full store; these tests
// target the page workflows, so the layout is a passthrough here.
vi.mock('@/components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

function renderWithRole(ui: React.ReactElement, roleName: string) {
  const store = configureStore({
    reducer: {
      auth: () => ({
        user: { id: 5, firstName: 'Test', lastName: 'User', email: 'test@wmpc.test', roleName },
        isAuthenticated: true,
        isLoading: false,
        hasInitialized: true,
      }),
    },
  });
  return render(<Provider store={store}>{ui}</Provider>);
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.put.mockReset();
  mocks.post.mockReset();
  mocks.put.mockResolvedValue({ data: { data: {} } });
  mocks.post.mockResolvedValue({ data: { data: {} } });
});

describe('Delivery dashboard (real shipment jobs)', () => {
  const job = {
    id: 11,
    order_id: 21,
    status: 'ASSIGNED',
    tracking_number: 'WMPC-TEST-1',
    pickup_address: 'Lagos warehouse',
    delivery_address: { city: 'Abuja', street: '1 Test Road' },
    delivered_at: null,
    created_at: new Date().toISOString(),
    order: {
      id: 21,
      order_number: 'WMPC-20260101-0001',
      items: [{ product_name: 'Ankara Fabric', quantity: 2 }],
      customer: { id: 9, first_name: 'Ada', last_name: 'Buyer', phone: '08030000000' },
    },
  };

  function mockDeliveryApis() {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/shipments/driver/jobs') return Promise.resolve({ data: { data: [job] } });
      if (url === '/wallet') {
        return Promise.resolve({
          data: { data: { balance: '5000', pendingBalance: '250', availableBalance: 4750, currency: 'NGN', isFrozen: false } },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });
  }

  it('loads assigned jobs and wallet instead of hardcoded placeholders', async () => {
    mockDeliveryApis();
    renderWithRole(<DeliveryDashboard />, 'DELIVERY');
    expect(await screen.findByText('WMPC-TEST-1')).toBeInTheDocument();
    expect(screen.getByText(/Ada Buyer/)).toBeInTheDocument();
    expect(screen.getByText(/Ankara Fabric/)).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/shipments/driver/jobs', expect.anything());
  });

  it('advances a shipment through the real status endpoint', async () => {
    mockDeliveryApis();
    renderWithRole(<DeliveryDashboard />, 'DELIVERY');
    const pickup = await screen.findByRole('button', { name: 'Confirm pickup' });
    fireEvent.click(pickup);
    await waitFor(() =>
      expect(mocks.put).toHaveBeenCalledWith('/shipments/11/status', { status: 'PICKED_UP' }),
    );
  });

  it('shows an honest error state when jobs cannot load', async () => {
    mocks.get.mockImplementation((url: string) =>
      url === '/wallet'
        ? Promise.resolve({ data: { data: null } })
        : Promise.reject(new Error('offline')),
    );
    renderWithRole(<DeliveryDashboard />, 'DELIVERY');
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/i);
  });
});

describe('Control Admin dashboard (read-only oversight)', () => {
  function mockControlApis() {
    mocks.get.mockImplementation((url: string) => {
      if (url === '/admin/stats') {
        return Promise.resolve({
          data: { data: { totalUsers: 120, totalCustomers: 90, totalVendors: 12, totalAdmins: 3, activeUsers: 110, suspendedUsers: 2 } },
        });
      }
      if (url === '/disputes') return Promise.resolve({ data: { data: [{ status: 'OPEN' }, { status: 'RESOLVED' }] } });
      if (url === '/orders') {
        return Promise.resolve({
          data: {
            data: [{
              id: 1, order_number: 'WMPC-1', status: 'PAID', total_amount: '15000',
              created_at: new Date().toISOString(),
              customer: { first_name: 'Ada', last_name: 'Buyer' },
              vendor: { first_name: 'Vee', last_name: 'Seller' },
            }],
          },
        });
      }
      if (url === '/users') {
        return Promise.resolve({
          data: {
            data: [{ id: 7, email: 'vendor@wmpc.test', firstName: 'Vee', lastName: 'Seller', accountStatus: 'ACTIVE', emailVerified: true, createdAt: new Date().toISOString() }],
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });
  }

  it('renders live platform stats instead of placeholder dashes', async () => {
    mockControlApis();
    renderWithRole(<ControlAdminDashboard />, 'CONTROL_ADMIN');
    expect(await screen.findByText('120')).toBeInTheDocument();
    expect(screen.getByText('Open Disputes')).toBeInTheDocument();
    expect(screen.getByText('Read-only access')).toBeInTheDocument();
  });

  it('loads the vendor list when the Vendors tab is opened', async () => {
    mockControlApis();
    renderWithRole(<ControlAdminDashboard />, 'CONTROL_ADMIN');
    await screen.findByText('120');
    fireEvent.click(screen.getByRole('tab', { name: /Vendors/ }));
    expect(await screen.findByText('vendor@wmpc.test')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/users', expect.objectContaining({ params: expect.objectContaining({ roleName: 'VENDOR' }) }));
  });
});
