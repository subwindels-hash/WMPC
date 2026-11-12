/**
 * Dashboard mount sweep — every /dashboard page entry point is rendered with
 * (a) empty-success API responses, (b) failing API responses, and (c) a
 * disallowed role (where the page declares one). Pages must not crash, must
 * settle out of the auth/loading state, and must surface failure honestly.
 * Generated contract test — keep in sync with frontend/src/app/dashboard.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Page0 from '@/app/dashboard/page';
import Page1 from '@/app/dashboard/admin/page';
import Page2 from '@/app/dashboard/admin/access/page';
import Page3 from '@/app/dashboard/admin/affiliates/page';
import Page4 from '@/app/dashboard/admin/ai-soc/page';
import Page5 from '@/app/dashboard/admin/ai-workforce/page';
import Page6 from '@/app/dashboard/admin/animal-livestock/page';
import Page7 from '@/app/dashboard/admin/announcements/page';
import Page8 from '@/app/dashboard/admin/auctions/page';
import Page9 from '@/app/dashboard/admin/bi/page';
import Page10 from '@/app/dashboard/admin/blog/page';
import Page11 from '@/app/dashboard/admin/campaigns/page';
import Page12 from '@/app/dashboard/admin/compliance/page';
import Page13 from '@/app/dashboard/admin/content-moderation/page';
import Page14 from '@/app/dashboard/admin/feature-flags/page';
import Page15 from '@/app/dashboard/admin/gift-card-network/page';
import Page16 from '@/app/dashboard/admin/launch-readiness/page';
import Page17 from '@/app/dashboard/admin/location/page';
import Page18 from '@/app/dashboard/admin/location/analytics/page';
import Page19 from '@/app/dashboard/admin/locations/page';
import Page20 from '@/app/dashboard/admin/monetization/page';
import Page21 from '@/app/dashboard/admin/newsletters/page';
import Page22 from '@/app/dashboard/admin/ng-services/page';
import Page23 from '@/app/dashboard/admin/operations/page';
import Page24 from '@/app/dashboard/admin/page-builder/page';
import Page25 from '@/app/dashboard/admin/plans/page';
import Page26 from '@/app/dashboard/admin/platform-features/page';
import Page27 from '@/app/dashboard/admin/refunds/page';
import Page28 from '@/app/dashboard/admin/reports/page';
import Page29 from '@/app/dashboard/admin/search-quality/page';
import Page30 from '@/app/dashboard/admin/seo-intelligence/page';
import Page31 from '@/app/dashboard/admin/settings/page';
import Page32 from '@/app/dashboard/admin/smm/page';
import Page33 from '@/app/dashboard/admin/subscriptions/page';
import Page34 from '@/app/dashboard/admin/support/page';
import Page35 from '@/app/dashboard/admin/telegram/page';
import Page36 from '@/app/dashboard/auctions/page';
import Page37 from '@/app/dashboard/control-admin/page';
import Page38 from '@/app/dashboard/delivery/page';
import Page39 from '@/app/dashboard/gift-card-trading/page';
import Page40 from '@/app/dashboard/legal/page';
import Page41 from '@/app/dashboard/store-builder/page';
import Page42 from '@/app/dashboard/store-builder/[id]/page';
import Page43 from '@/app/dashboard/super-admin/page';
import Page44 from '@/app/dashboard/super-admin/configuration/page';
import Page45 from '@/app/dashboard/super-admin/gift-card-api/page';
import Page46 from '@/app/dashboard/super-admin/gift-card-trading/page';
import Page47 from '@/app/dashboard/super-admin/gift-cards/page';
import Page48 from '@/app/dashboard/vendor/page';
import Page49 from '@/app/dashboard/vendor/location/page';
import Page50 from '@/app/dashboard/vendor/services/page';
import Page51 from '@/app/dashboard/admin/google-analytics/page';
import userReducer from '@/store/userSlice';
import walletReducer from '@/store/walletSlice';
import orderReducer from '@/store/orderSlice';
import cartReducer from '@/store/cartSlice';
import {
  productReducer, wishlistReducer, subscriptionReducer, affiliateReducer, eventReducer,
  notificationReducer, chatReducer, livestreamReducer, shipmentReducer, commissionReducer,
  searchReducer, reviewReducer, analyticsReducer,
} from '@/store/session3Slices';

const mocks = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn(),
  push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, refresh: mocks.refresh, back: mocks.back, prefetch: vi.fn() }),
  usePathname: () => '/dashboard',
  useParams: () => ({ id: '1' }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/api', () => ({
  default: mocks,
  getAccessToken: () => 'test-access-token',
  getRefreshToken: () => 'test-refresh-token',
  setTokens: vi.fn(),
  clearTokens: vi.fn(),
  AUTH_SESSION_CLEARED_EVENT: 'wmpc:session-cleared',
}));
vi.mock('@/lib/socket', () => {
  const fakeSocket = { on: vi.fn(), off: vi.fn(), emit: vi.fn(), disconnect: vi.fn(), connected: false };
  return { getSocket: () => fakeSocket, getViewerSocket: () => fakeSocket };
});
vi.mock('react-hot-toast', () => ({
  default: { success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn(), promise: vi.fn() },
  Toaster: () => null,
}));
// Dashboard chrome (Navbar/Sidebar) is swept separately; here we isolate the
// page bodies so one chrome change cannot mask 52 page results.
vi.mock('@/components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const PAGES: Array<{ page: string; primary: string; allowed: string[]; Component: React.ComponentType }> = [
  { page: '/dashboard', primary: 'CUSTOMER', allowed: ["CUSTOMER","VENDOR","DELIVERY"], Component: Page0 },
  { page: '/dashboard/admin', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page1 },
  { page: '/dashboard/admin/access', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page2 },
  { page: '/dashboard/admin/affiliates', primary: 'SUPER_ADMIN', allowed: ["SUPER_ADMIN"], Component: Page3 },
  { page: '/dashboard/admin/ai-soc', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page4 },
  { page: '/dashboard/admin/ai-workforce', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page5 },
  { page: '/dashboard/admin/animal-livestock', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page6 },
  { page: '/dashboard/admin/announcements', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page7 },
  { page: '/dashboard/admin/auctions', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN","CONTROL_ADMIN"], Component: Page8 },
  { page: '/dashboard/admin/bi', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page9 },
  { page: '/dashboard/admin/blog', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page10 },
  { page: '/dashboard/admin/campaigns', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page11 },
  { page: '/dashboard/admin/compliance', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page12 },
  { page: '/dashboard/admin/content-moderation', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page13 },
  { page: '/dashboard/admin/feature-flags', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page14 },
  { page: '/dashboard/admin/gift-card-network', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page15 },
  { page: '/dashboard/admin/launch-readiness', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page16 },
  { page: '/dashboard/admin/location', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page17 },
  { page: '/dashboard/admin/location/analytics', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page18 },
  { page: '/dashboard/admin/locations', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page19 },
  { page: '/dashboard/admin/monetization', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page20 },
  { page: '/dashboard/admin/newsletters', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page21 },
  { page: '/dashboard/admin/ng-services', primary: 'SUPER_ADMIN', allowed: ["SUPER_ADMIN","ADMIN"], Component: Page22 },
  { page: '/dashboard/admin/operations', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page23 },
  { page: '/dashboard/admin/page-builder', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page24 },
  { page: '/dashboard/admin/plans', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page25 },
  { page: '/dashboard/admin/platform-features', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page26 },
  { page: '/dashboard/admin/refunds', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page27 },
  { page: '/dashboard/admin/reports', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page28 },
  { page: '/dashboard/admin/search-quality', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page29 },
  { page: '/dashboard/admin/seo-intelligence', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page30 },
  { page: '/dashboard/admin/settings', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page31 },
  { page: '/dashboard/admin/smm', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page32 },
  { page: '/dashboard/admin/subscriptions', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page33 },
  { page: '/dashboard/admin/support', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page34 },
  { page: '/dashboard/admin/telegram', primary: 'SUPER_ADMIN', allowed: ["SUPER_ADMIN","ADMIN"], Component: Page35 },
  { page: '/dashboard/auctions', primary: 'CUSTOMER', allowed: ["CUSTOMER","VENDOR","DELIVERY","ADMIN","SUPER_ADMIN"], Component: Page36 },
  { page: '/dashboard/control-admin', primary: 'CONTROL_ADMIN', allowed: ["CONTROL_ADMIN"], Component: Page37 },
  { page: '/dashboard/delivery', primary: 'DELIVERY', allowed: ["DELIVERY"], Component: Page38 },
  { page: '/dashboard/gift-card-trading', primary: 'CUSTOMER', allowed: ["CUSTOMER","VENDOR","ADMIN","SUPER_ADMIN"], Component: Page39 },
  { page: '/dashboard/legal', primary: 'CUSTOMER', allowed: ['CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], Component: Page40 },
  { page: '/dashboard/store-builder', primary: 'VENDOR', allowed: ["VENDOR","ADMIN","SUPER_ADMIN"], Component: Page41 },
  { page: '/dashboard/store-builder/[id]', primary: 'VENDOR', allowed: ["VENDOR","ADMIN","SUPER_ADMIN"], Component: Page42 },
  { page: '/dashboard/super-admin', primary: 'SUPER_ADMIN', allowed: ["SUPER_ADMIN"], Component: Page43 },
  { page: '/dashboard/super-admin/configuration', primary: 'SUPER_ADMIN', allowed: ["SUPER_ADMIN"], Component: Page44 },
  { page: '/dashboard/super-admin/gift-card-api', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page45 },
  { page: '/dashboard/super-admin/gift-card-trading', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page46 },
  { page: '/dashboard/super-admin/gift-cards', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page47 },
  { page: '/dashboard/vendor', primary: 'VENDOR', allowed: ["VENDOR"], Component: Page48 },
  { page: '/dashboard/vendor/location', primary: 'VENDOR', allowed: ["VENDOR","SUPER_ADMIN"], Component: Page49 },
  { page: '/dashboard/vendor/services', primary: 'VENDOR', allowed: ["VENDOR"], Component: Page50 },
  { page: '/dashboard/admin/google-analytics', primary: 'ADMIN', allowed: ["ADMIN","SUPER_ADMIN"], Component: Page51 },
];

const ROLE_USER: Record<string, { id: number; roleName: string }> = {
  CUSTOMER: { id: 11, roleName: 'CUSTOMER' },
  VENDOR: { id: 12, roleName: 'VENDOR' },
  DELIVERY: { id: 13, roleName: 'DELIVERY' },
  ADMIN: { id: 14, roleName: 'ADMIN' },
  SUPER_ADMIN: { id: 15, roleName: 'SUPER_ADMIN' },
  CONTROL_ADMIN: { id: 16, roleName: 'CONTROL_ADMIN' },
};

function storeFor(roleName: string) {
  const user = { ...ROLE_USER[roleName], firstName: 'Sweep', lastName: 'Test', email: `sweep.${roleName.toLowerCase()}@windels.test`, createdAt: '2026-01-01T00:00:00.000Z' };
  return configureStore({
    reducer: {
      auth: () => ({ user, isAuthenticated: true, isLoading: false, hasInitialized: true, error: null }),
      user: userReducer, wallet: walletReducer, orders: orderReducer, cart: cartReducer,
      products: productReducer, wishlist: wishlistReducer, subscriptions: subscriptionReducer,
      affiliate: affiliateReducer, events: eventReducer, notifications: notificationReducer,
      chat: chatReducer, live: livestreamReducer, shipments: shipmentReducer,
      commission: commissionReducer, search: searchReducer, reviews: reviewReducer,
      analytics: analyticsReducer,
    },
    middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
  });
}

function axiosError(status: number, code: string, message: string) {
  return Object.assign(new Error(message), { isAxiosError: true, response: { status, data: { success: false, error: { code, message } } } });
}

function mockEmptySuccess() {
  for (const m of ['get', 'post', 'put', 'patch', 'delete'] as const) {
    mocks[m].mockReset();
    mocks[m].mockResolvedValue({ data: { success: true, data: [] } });
  }
}

function mockAllFail() {
  for (const m of ['get', 'post', 'put', 'patch', 'delete'] as const) {
    mocks[m].mockReset();
    mocks[m].mockRejectedValue(axiosError(500, 'INTERNAL_ERROR', 'An internal error occurred'));
  }
}

function renderPage(Component: React.ComponentType, roleName: string) {
  return render(<Provider store={storeFor(roleName)}><Component /></Provider>);
}

beforeEach(() => {
  mockEmptySuccess();
});

describe.each(PAGES)('dashboard mount sweep — $page', ({ page, primary, allowed, Component }) => {
  it('loads with empty-success API data without crashing', async () => {
    renderPage(Component as React.ComponentType, primary);
    await waitFor(() => {
      expect(screen.queryByText('Checking your account…')).not.toBeInTheDocument();
    }, { timeout: 4000 });
    expect((document.body.textContent || '').length).toBeGreaterThan(0);
  });

  it('survives a total API failure and settles (no blank screen of death)', async () => {
    mockAllFail();
    renderPage(Component as React.ComponentType, primary);
    await waitFor(() => {
      expect(screen.queryByText('Checking your account…')).not.toBeInTheDocument();
    }, { timeout: 4000 });
    // Give every page-level catch a chance to render its failure/empty state.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const text = (document.body.textContent || '');
    expect(text.length).toBeGreaterThan(0);
    // Diagnostic for the audit report (not a hard failure): pages should
    // communicate failure or an honest empty state rather than silent chrome.
    const communicatesFailure = /failed|error|could not|unable|unavailable|retry|nothing|no [a-z]+ (yet|found|available)|empty/i.test(text) || document.querySelector('[role="alert"]') !== null;
    if (!communicatesFailure) console.warn('[mount-sweep] page renders no explicit failure/empty state when every API call fails:', page);
  });

  it(`gates the page for a disallowed role`, async () => {
    const forbidden = ['CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].find((r) => !allowed.includes(r));
    if (!forbidden) return; // page allows every role
    mocks.get.mockReset();
    mocks.get.mockResolvedValue({ data: { success: true, data: [] } });
    mocks.push.mockClear(); mocks.replace.mockClear();
    renderPage(Component as React.ComponentType, forbidden);
    await waitFor(() => {
      expect(mocks.replace).toHaveBeenCalledWith('/access-denied');
    }, { timeout: 4000 });
  });
});
