import {
  DEMO_PRODUCTS,
  fetchAdminFeatures,
  fetchAffiliatePrograms,
  fetchDigitalLibrary,
  fetchEvents,
  fetchFaqItems,
  fetchLiveStreamChat,
  fetchLiveStreamDetail,
  fetchNotifications,
  fetchProductInventory,
  fetchProductMedia,
  fetchSecurityDevices,
  fetchSubscriptionPlans,
  fetchTwoFactorStatus,
  fetchUpcomingAppointments,
  fetchVendorAnalyticsDashboard,
  fetchVendorCommissionSummary,
  fetchVendorLiveStreams,
  fetchVendorProducts,
  fetchVendorSettlements,
  fetchWishlist,
  vendorsFromProducts,
} from '../src/services/wmpc.service';

describe('wmpc service helpers', () => {
  it('derives unique vendors from product feed', () => {
    const vendors = vendorsFromProducts(DEMO_PRODUCTS);
    expect(vendors.length).toBeGreaterThan(0);
    const ids = new Set(vendors.map((v) => v.id));
    expect(ids.size).toBe(vendors.length);
    expect(vendors[0].name).toBeTruthy();
    expect(vendors[0].initials.length).toBeGreaterThan(0);
  });

  it('demo catalog is non-empty for offline preview', () => {
    expect(DEMO_PRODUCTS.length).toBeGreaterThanOrEqual(4);
    expect(Number(DEMO_PRODUCTS[0].price)).toBeGreaterThan(0);
  });

  it('exposes full customer, vendor and livestream API helpers for all 24 stack routes', () => {
    expect(typeof fetchNotifications).toBe('function');
    expect(typeof fetchWishlist).toBe('function');
    expect(typeof fetchSubscriptionPlans).toBe('function');
    expect(typeof fetchDigitalLibrary).toBe('function');
    expect(typeof fetchEvents).toBe('function');
    expect(typeof fetchUpcomingAppointments).toBe('function');
    expect(typeof fetchAffiliatePrograms).toBe('function');
    expect(typeof fetchFaqItems).toBe('function');
    expect(typeof fetchSecurityDevices).toBe('function');
    expect(typeof fetchTwoFactorStatus).toBe('function');
    expect(typeof fetchAdminFeatures).toBe('function');
    expect(typeof fetchVendorProducts).toBe('function');
    expect(typeof fetchProductInventory).toBe('function');
    expect(typeof fetchVendorSettlements).toBe('function');
    expect(typeof fetchVendorLiveStreams).toBe('function');
    expect(typeof fetchLiveStreamDetail).toBe('function');
    expect(typeof fetchLiveStreamChat).toBe('function');
    expect(typeof fetchProductMedia).toBe('function');
    expect(typeof fetchVendorCommissionSummary).toBe('function');
    expect(typeof fetchVendorAnalyticsDashboard).toBe('function');
  });
});
