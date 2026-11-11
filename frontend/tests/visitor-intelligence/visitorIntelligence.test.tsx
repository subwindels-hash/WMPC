import fs from 'node:fs';
import path from 'node:path';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  nextStreamRetryDelay,
  STREAM_RETRY_BASE_MS,
  STREAM_RETRY_MAX_MS,
} from '@/components/visitorIntelligence/useVisitorRealtime';

// ============================================================
// Visitor Intelligence — frontend integration surface.
//
// Covers: the browser tracker's contract with the server (keys, refusal
// handling), the Who's Online privacy presentation, the approximate-only
// map, the analytics range filter, and the nav/page RBAC wiring. Network
// calls are mocked; nothing here fabricates visitor data — fixtures are
// explicit inputs, never inferred counts.
// ============================================================

const apiMocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  default: { get: apiMocks.get, put: apiMocks.put, post: apiMocks.post },
  getAccessToken: () => 'test-token',
  AUTH_SESSION_CLEARED_EVENT: 'wmpc:session-cleared',
}));

// The workspace reads the signed-in role to decide whether the Configuration
// tab exists. Mock useSelector with a fixed fixture per describe block below
// instead of booting the whole Redux store.
const session = vi.hoisted(() => ({ roleName: 'SUPER_ADMIN' as string }));
vi.mock('react-redux', async () => {
  const actual = await vi.importActual<typeof import('react-redux')>('react-redux');
  return {
    ...actual,
    useSelector: (selector: (state: unknown) => unknown) => selector({ auth: { user: { roleName: session.roleName } } }),
  };
});

const capture: { allowedRoles?: string[] } = {};
vi.mock('@/components/auth/ProtectedRoute', () => ({
  default: ({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: string[] }) => {
    capture.allowedRoles = allowedRoles;
    return <>{children}</>;
  },
}));
vi.mock('@/components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const CONFIG = {
  tracking_enabled: true,
  live_map_enabled: true,
  online_monitoring_enabled: true,
  session_timeout_seconds: 300,
  heartbeat_interval_seconds: 60,
  retention_days: 90,
  excluded_ip_hashes: [],
  exclude_admin_traffic: false,
  consent_required: false,
  privacy_notice: null,
  export_role: 'ADMIN',
  scope: 'platform',
  updatedAt: null,
  updatedBy: null,
};

beforeEach(() => {
  apiMocks.get.mockReset();
  apiMocks.put.mockReset();
  apiMocks.post.mockReset();
  capture.allowedRoles = undefined;
  session.roleName = 'SUPER_ADMIN';
  localStorage.clear();
  sessionStorage.clear();
  // Default: every visitor-intelligence read succeeds with an empty-but-real
  // payload shape (the API envelope). Individual tests override as needed.
  apiMocks.get.mockImplementation((url: string) => {
    if (url.startsWith('/visitor-intelligence/online')) {
      return Promise.resolve({
        data: {
          data: {
            enabled: true,
            generatedAt: new Date().toISOString(),
            counts: { total: 0, guests: 0, customers: 0, vendors: 0, admins: 0, byPageKind: {} },
            sessions: [],
            adminSessionsVisible: true,
          },
        },
      });
    }
    if (url.startsWith('/visitor-intelligence/map')) {
      return Promise.resolve({
        data: {
          data: {
            enabled: true,
            generatedAt: new Date().toISOString(),
            totals: { online: 0, todaySessions: 0, todayVisitors: 0, newVisitors: 0, returningVisitors: 0, registered: 0, guests: 0 },
            countries: [],
          },
        },
      });
    }
    if (url.startsWith('/visitor-intelligence/config')) {
      return Promise.resolve({ data: { data: CONFIG } });
    }
    if (url.startsWith('/visitor-intelligence/analytics')) {
      return Promise.resolve({
        data: {
          data: {
            range: { label: 'last_7', from: '2026-11-03', to: '2026-11-09' },
            summary: {
              visitorsToday: 0,
              visitorsWeek: 0,
              visitorsMonth: 0,
              visitorsYear: 0,
              pageViews: 0,
              uniqueVisitors: 0,
              newVisitors: 0,
              returningVisitors: 0,
              sessions: 0,
              guests: 0,
              registered: 0,
              checkoutSessions: 0,
              avgSessionDurationSeconds: null,
              bounceRate: null,
            },
            windowSummary: { today: 0, week: 0, month: 0, year: 0 },
            timeseries: [],
            devices: [],
            countries: [],
            topPages: [],
            topProducts: [],
            topStores: [],
            trafficSources: [],
          },
        },
      });
    }
    return Promise.resolve({ data: { data: [] } });
  });
  // SSE must never open a real socket in jsdom: fail the stream fast so the
  // hook settles into its (inert between ticks) polling fallback.
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: false, status: 503, body: null }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('browser tracker contract', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
  });

  async function initTracker(fetchMock: ReturnType<typeof vi.fn>) {
    vi.stubGlobal('fetch', fetchMock);
    const trackerMod = await import('@/lib/visitorTracker');
    trackerMod.initVisitorTracker();
    return trackerMod;
  }

  it('posts random session/visitor keys and the current path — nothing fingerprint-like', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: () => Promise.resolve({ data: { stored: true, heartbeatIntervalSeconds: 45 } }),
    });
    await initTracker(fetchMock);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/visitor-intelligence/track');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(String(body.sessionKey)).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(String(body.visitorKey)).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(body.path).toBe(window.location.pathname);
    expect(Object.keys(body)).not.toContain('screen');
    expect(Object.keys(body)).not.toContain('fingerprint');
    expect(Object.keys(body)).not.toContain('ip');
  });

  // Review finding VI-1: query strings and fragments — including
  // token-like values — never leave the browser, so they can never be
  // persisted by the backend.
  it('sends pathname only: query strings and fragments never leave the browser', async () => {
    window.history.pushState({}, '', '/search?q=Ada+Lovelace&token=sekrit-123#access_token=frag-secret');
    try {
      const fetchMock = vi.fn().mockResolvedValue({
        json: () => Promise.resolve({ data: { stored: true, heartbeatIntervalSeconds: 45 } }),
      });
      await initTracker(fetchMock);

      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      expect(body.path).toBe('/search');
      expect(String(body.path)).not.toContain('?');
      expect(String(body.path)).not.toContain('#');
      expect(String(body.path)).not.toContain('sekrit-123');
      expect(String(body.path)).not.toContain('frag-secret');
      expect(String(body.path)).not.toContain('Ada');
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  it('honours a server refusal (disabled) and stops heartbeating', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: () =>
        Promise.resolve({
          data: { stored: false, reason: 'disabled', trackingEnabled: false, heartbeatIntervalSeconds: 60 },
        }),
    });
    const trackerMod = await initTracker(fetchMock);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(trackerMod.getTrackerStopReason()).toBe('disabled'));
    trackerMod.trackLandmarkActivity('product', 9);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('adopts the server-advertised heartbeat interval', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: () => Promise.resolve({ data: { stored: true, heartbeatIntervalSeconds: 90 } }),
    });
    const trackerMod = await initTracker(fetchMock);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    // 90 s interval: no natural second heartbeat within the test window.
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(trackerMod.getVisitorSessionInfo()?.sessionKey).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });
});

describe("Who's Online panel", () => {
  it('shows role/device/browser/page/referrer/last activity — never an IP column', async () => {
    const { default: WhosOnlinePanel } = await import('@/components/visitorIntelligence/WhosOnlinePanel');
    render(
      <WhosOnlinePanel
        enabled
        adminSessionsVisible={false}
        lastUpdatedAt={new Date('2026-11-09T10:00:00Z')}
        modeLabel="live stream"
        counts={{ total: 1, guests: 1, customers: 0, vendors: 0, admins: 0, byPageKind: {} }}
        sessions={[
          {
            id: 1,
            user: 'Guest visitor',
            accountId: null,
            role: 'GUEST',
            country: 'NG',
            device: 'Mobile',
            browser: 'Chrome',
            currentPage: '/products/42',
            pageKind: 'product',
            referrer: 'google.com',
            lastActivity: '2026-11-09T09:59:30Z',
            startedAt: '2026-11-09T09:50:00Z',
            status: 'online',
          },
        ]}
      />,
    );

    expect(screen.getByText('GUEST')).toBeInTheDocument();
    expect(screen.getByText('Chrome')).toBeInTheDocument();
    expect(screen.getByText('/products/42')).toBeInTheDocument();
    expect(screen.getByText('google.com')).toBeInTheDocument();
    expect(screen.getByText(/Active/)).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /ip address/i })).not.toBeInTheDocument();
    expect(screen.getByText(/IP addresses, identifiers and credentials are never shown here/)).toBeInTheDocument();
  });

  it('explains when monitoring is switched off instead of rendering empty rows', async () => {
    const { default: WhosOnlinePanel } = await import('@/components/visitorIntelligence/WhosOnlinePanel');
    render(
      <WhosOnlinePanel
        enabled={false}
        adminSessionsVisible={false}
        lastUpdatedAt={null}
        modeLabel="idle"
        counts={null}
        sessions={[]}
      />,
    );
    expect(screen.getByText(/switched off in Analytics Configuration/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('live visitor map', () => {
  it('renders bubbles from country aggregates and states the approximation contract', async () => {
    const { default: WorldVisitorMap } = await import('@/components/visitorIntelligence/WorldVisitorMap');
    render(
      <WorldVisitorMap
        todayVisitors={3}
        countries={[
          {
            iso2: 'NG',
            name: 'Nigeria',
            active: 2,
            todaySessions: 5,
            todayVisitors: 3,
            newVisitors: 1,
            returningVisitors: 2,
            registered: 2,
            guests: 1,
          },
        ]}
      />,
    );

    expect(screen.getByText('Approximate country-level locations (never exact addresses or GPS)')).toBeInTheDocument();
    // Accessible table fallback carries the same numbers.
    expect(screen.getByText('Nigeria')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAccessibleName('Approximate live visitor distribution by country');
  });

  it('says "no active sessions" instead of inventing a count', async () => {
    const { default: WorldVisitorMap } = await import('@/components/visitorIntelligence/WorldVisitorMap');
    render(<WorldVisitorMap todayVisitors={0} countries={[]} />);
    expect(screen.getByText('No active sessions right now.')).toBeInTheDocument();
    expect(screen.getByText('No recorded activity in this window.')).toBeInTheDocument();
  });
});

describe('analytics range filter', () => {
  it('exposes every documented range and date inputs for custom', async () => {
    const { RangeFilter } = await import('@/components/visitorIntelligence/VisitorAnalyticsDashboard');
    const onChange = vi.fn();
    const { rerender } = render(<RangeFilter range="today" from="2026-11-01" to="2026-11-09" onChange={onChange} />);

    for (const label of ['Today', 'Yesterday', 'Last 7 days', 'Last 30 days', 'Last 90 days', 'This year', 'Custom']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByText('From')).not.toBeInTheDocument(); // not custom yet

    rerender(<RangeFilter range="custom" from="2026-11-01" to="2026-11-09" onChange={onChange} />);
    expect(screen.getByText('From')).toBeInTheDocument();
    expect(screen.getByText('To')).toBeInTheDocument();
  });
});

describe('nav + page wiring (RBAC)', () => {
  const sidebarSource = fs.readFileSync(
    path.join(__dirname, '../../src/components/layout/Sidebar.tsx'),
    'utf8',
  );

  it('Sidebar grants Super Admin six Visitor Intelligence entries and Admin five', () => {
    const superCount = (
      sidebarSource.match(
        /\/dashboard\/super-admin\/(visitor-analytics|visitor-map|who-online|traffic-sources|visitor-reports|analytics-configuration)/g,
      ) ?? []
    ).length;
    const adminCount = (
      sidebarSource.match(/\/dashboard\/admin\/(visitor-analytics|visitor-map|who-online|traffic-sources|visitor-reports)/g) ?? []
    ).length;
    expect(superCount).toBe(6);
    expect(adminCount).toBe(5);
    expect(sidebarSource).not.toContain('/dashboard/admin/analytics-configuration');
  });

  it('configuration page is Super Admin only', async () => {
    const { default: Page } = await import('@/app/dashboard/super-admin/analytics-configuration/page');
    render(<Page />);
    expect(capture.allowedRoles).toEqual(['SUPER_ADMIN']);
  });

  it("Who's Online pages admit Admin and Super Admin", async () => {
    session.roleName = 'ADMIN';
    const { default: AdminPage } = await import('@/app/dashboard/admin/who-online/page');
    render(<AdminPage />);
    expect(capture.allowedRoles).toEqual(['ADMIN', 'SUPER_ADMIN']);

    cleanup();
    const { default: SuperPage } = await import('@/app/dashboard/super-admin/who-online/page');
    render(<SuperPage />);
    expect(capture.allowedRoles).toEqual(['SUPER_ADMIN']);
  });
});

// Review finding L-3: SSE reconnection must back off from the 5 s base up to
// a 30 s cap instead of hammering a dead endpoint at a fixed interval.
describe('SSE reconnect backoff', () => {
  it('doubles the delay after each failed stream and caps at 30 s', () => {
    expect(STREAM_RETRY_BASE_MS).toBe(5_000);
    expect(nextStreamRetryDelay(STREAM_RETRY_BASE_MS)).toBe(10_000);
    expect(nextStreamRetryDelay(10_000)).toBe(20_000);
    expect(nextStreamRetryDelay(20_000)).toBe(STREAM_RETRY_MAX_MS);
    expect(nextStreamRetryDelay(STREAM_RETRY_MAX_MS)).toBe(STREAM_RETRY_MAX_MS);
  });
});
