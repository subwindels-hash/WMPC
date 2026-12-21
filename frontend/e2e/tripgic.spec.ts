import { expect, test } from '@playwright/test';
import { authenticate, customer, goto, json } from './fixtures';

const superAdmin = {
  id: 1,
  email: 'superadmin.e2e@example.test',
  firstName: 'Chidi',
  lastName: 'Nwosu',
  first_name: 'Chidi',
  last_name: 'Nwosu',
  roleName: 'SUPER_ADMIN',
};

function buildOverview(flightEnabled = false, activeEnvironment: 'sandbox' | 'live' = 'sandbox') {
  return {
    activeEnvironment,
    environments: [
      {
        environment: 'sandbox' as const,
        configured: true,
        readable: true,
        baseUrl: 'https://sandbox.tripgic.example.test',
        fields: [
          { name: 'baseUrl', configured: true, secret: false },
          { name: 'partnerId', configured: true, secret: false },
          { name: 'apikey', configured: true, secret: true },
          { name: 'secretecode', configured: true, secret: true },
        ],
        rotatedAt: '2026-11-20T10:00:00.000Z',
      },
      {
        environment: 'live' as const,
        configured: false,
        readable: false,
        baseUrl: null,
        fields: [
          { name: 'baseUrl', configured: false, secret: false },
          { name: 'partnerId', configured: false, secret: false },
          { name: 'apikey', configured: false, secret: true },
          { name: 'secretecode', configured: false, secret: true },
        ],
        rotatedAt: null,
      },
    ],
    services: [
      {
        key: 'FLIGHT_AGGREGATION',
        label: 'Flight Aggregation',
        primary: true,
        enabled: flightEnabled,
        available: false,
        state: flightEnabled ? 'PENDING_CERTIFICATION' : 'DISABLED',
        reason: 'Search verification available; booking certification pending supplier transaction schemas.',
        blockers: ['Booking transaction schema certification pending'],
        documentedPaths: ['/fms/v1/air-search-all'],
        connectionTestSupported: true,
      },
      {
        key: 'HOTEL_AGGREGATION',
        label: 'Hotel Aggregation',
        primary: false,
        enabled: false,
        available: false,
        state: 'DISABLED',
        reason: 'Optional travel vertical disabled by default.',
        blockers: ['Supplier specification required'],
        documentedPaths: [],
        connectionTestSupported: false,
      },
    ],
    connection: {
      status: flightEnabled ? 'OK' : null,
      checkedAt: flightEnabled ? '2026-11-27T08:00:00.000Z' : null,
      latencyMs: flightEnabled ? 142 : null,
    },
    bookingCertified: false,
    policy: 'Fail-closed policy: unverified travel services never expose simulated inventory.',
  };
}

test('Super Admin TripGic control plane manages services, connection checks, redacted logs and monitoring', async ({ page }) => {
  let flightEnabled = false;
  let activeEnv: 'sandbox' | 'live' = 'sandbox';
  const logs = [
    {
      id: 501,
      service_key: 'FLIGHT_AGGREGATION',
      environment: 'sandbox',
      operation: 'CONNECTION_CHECK',
      endpoint: '/fms/v1/air-search-all',
      method: 'POST',
      status: 'SUCCESS',
      http_status: 200,
      latency_ms: 142,
      request_hash: 'sha256:req_9b71c4',
      response_hash: 'sha256:res_3a10f8',
      request_summary: { cabin: 'ECONOMY', routeCount: 1 },
      response_summary: { offersReturned: 4 },
      error_code: null,
      retryable: false,
      retry_count: 0,
      retry_of: null,
      created_at: '2026-11-27T08:00:00.000Z',
      completed_at: '2026-11-27T08:00:00.142Z',
    },
  ];

  await authenticate(page);
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api\/v1/, '');

    if (path === '/users/profile') return json(route, { data: superAdmin });
    if (path === '/super-admin/tripgic' && req.method() === 'GET') {
      return json(route, { data: buildOverview(flightEnabled, activeEnv) });
    }
    if (path === '/super-admin/tripgic/logs' && req.method() === 'GET') {
      return json(route, { data: logs });
    }
    if (path === '/super-admin/tripgic/monitoring' && req.method() === 'GET') {
      return json(route, {
        data: {
          bookingCount: 0,
          failedRequests: 0,
          bookings: [],
          payments: [],
          transactions: [],
          refunds: [],
        },
      });
    }
    if (path === '/super-admin/tripgic/services/FLIGHT_AGGREGATION' && req.method() === 'PATCH') {
      const body = req.postDataJSON();
      flightEnabled = Boolean(body.enabled);
      return json(route, { data: buildOverview(flightEnabled, activeEnv) });
    }
    if (path === '/super-admin/tripgic/services/FLIGHT_AGGREGATION/test' && req.method() === 'POST') {
      return json(route, { data: { ok: true, latencyMs: 138, bookingCertified: false } });
    }
    if (path === '/super-admin/tripgic/environment' && req.method() === 'PATCH') {
      const body = req.postDataJSON();
      activeEnv = body.environment;
      return json(route, { data: buildOverview(flightEnabled, activeEnv) });
    }

    return json(route, { data: [] });
  });

  await goto(page, '/dashboard/super-admin/tripgic');
  await expect(page.getByRole('heading', { name: 'TripGic API', exact: true })).toBeVisible();
  await expect(page.getByText('Booking certification is pending.')).toBeVisible();
  await expect(page.getByText('Active: Sandbox')).toBeVisible();

  // Enable Flight Aggregation and run a real-contract connection check
  const flightSwitch = page.getByRole('switch', { name: 'Enable Flight Aggregation' });
  await expect(flightSwitch).not.toBeChecked();
  await flightSwitch.click();
  await expect(flightSwitch).toBeChecked();

  const testBtn = page.getByRole('button', { name: 'Test connection' }).first();
  await expect(testBtn).toBeEnabled();
  await testBtn.click();
  await expect(page.getByText(/Connection check recorded|Real search endpoint connected/)).toBeVisible();

  // Inspect redacted API logs & retries
  await page.getByRole('button', { name: 'API logs & retries', exact: true }).click();
  await expect(page.getByText('CONNECTION_CHECK')).toBeVisible();
  await page.getByRole('button', { name: 'Show redacted details' }).click();
  await expect(page.getByText(/sha256:req_9b71c4/)).toBeVisible();

  // Inspect Bookings & transactions tab
  await page.getByRole('button', { name: 'Bookings & transactions', exact: true }).click();
  await expect(page.getByText('0 TripGic bookings')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open flight operations console' })).toHaveAttribute('href', '/admin/flights');
});

test('Customer accounts cannot access Super Admin TripGic control plane', async ({ page }) => {
  await authenticate(page);
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
    if (path === '/users/profile') return json(route, { data: customer });
    return json(route, { data: [] });
  });

  await goto(page, '/dashboard/super-admin/tripgic');
  await expect(page.getByRole('heading', { name: 'TripGic API', exact: true })).toHaveCount(0);
});
