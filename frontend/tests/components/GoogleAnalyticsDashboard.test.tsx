import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { analyze } from '../a11y/harness';
import { googleScripts } from '../lib/googleAnalyticsHarness';

// ---------------------------------------------------------------------------
// Admin → Google Analytics: the reporting dashboard.
//
// What it must guarantee:
//   · it asks our own server for the reports — the browser never talks to
//     Google's reporting API, and this page never loads Google's tag;
//   · a report Google refused is shown as unavailable without hiding the rest;
//   · figures from a local stand-in are never passed off as real;
//   · it says which pages are measured and which never are;
//   · an unreadable answer shows "not available" rather than a broken table.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/api', () => ({ default: { get: mocks.get } }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock('@/components/auth/ProtectedRoute', () => ({
  default: ({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: string[] }) => <div data-testid="protected" data-roles={(allowedRoles ?? []).join(',')}>{children}</div>,
}));
vi.mock('@/components/layout/DashboardLayout', () => ({ default: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

const { default: GoogleAnalyticsPage } = await import('@/app/dashboard/admin/google-analytics/page');

const DEBUG_KEY = 'wmpc:google-analytics:debug';
const table = (columns: Array<[string, 'dimension' | 'metric']>, rows: string[][]) => ({ ok: true, columns: columns.map(([name, kind]) => ({ name, kind })), rows });

function report(overrides: Record<string, unknown> = {}) {
  return {
    available: true,
    propertyId: '123456789',
    days: 28,
    generatedAt: '2026-11-10T09:00:00.000Z',
    cached: false,
    standIn: false,
    currencyCode: 'NGN',
    timeZone: 'Africa/Lagos',
    sections: {
      totals: table([['activeUsers', 'metric'], ['newUsers', 'metric'], ['sessions', 'metric'], ['screenPageViews', 'metric'], ['eventCount', 'metric'], ['engagementRate', 'metric']], [['1234', '800', '2100', '9876', '15000', '0.6123']]),
      timeline: table([['date', 'dimension'], ['activeUsers', 'metric'], ['sessions', 'metric'], ['screenPageViews', 'metric']], [['20261109', '40', '55', '300'], ['20261110', '42', '60', '320']]),
      pages: table([['pagePath', 'dimension'], ['screenPageViews', 'metric'], ['activeUsers', 'metric']], [['/products', '4000', '900'], ['/dashboard/invoices/[id]', '120', '60']]),
      channels: table([['sessionDefaultChannelGroup', 'dimension'], ['sessions', 'metric'], ['activeUsers', 'metric']], [['Organic Search', '1200', '700']]),
      countries: table([['country', 'dimension'], ['activeUsers', 'metric'], ['sessions', 'metric']], [['Nigeria', '1000', '1800']]),
      devices: table([['deviceCategory', 'dimension'], ['activeUsers', 'metric'], ['sessions', 'metric']], [['mobile', '900', '1500']]),
      events: table([['eventName', 'dimension'], ['eventCount', 'metric'], ['totalUsers', 'metric']], [['page_view', '9876', '1234'], ['purchase', '31', '28']]),
      ecommerce: table([['ecommercePurchases', 'metric'], ['purchaseRevenue', 'metric'], ['addToCarts', 'metric'], ['checkouts', 'metric']], [['31', '455000.5', '210', '64']]),
    },
    realtime: { ok: true, activeUsers: 7 },
    ...overrides,
  };
}
const ok = (data: unknown) => ({ data: { success: true, data } });

async function renderLoaded(data: unknown = report()) {
  mocks.get.mockResolvedValue(ok(data));
  const view = render(<GoogleAnalyticsPage />);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
  return view;
}
const card = (title: string) => screen.getByRole('heading', { name: title }).closest('div')!.parentElement as HTMLElement;

beforeEach(() => {
  mocks.get.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('<GoogleAnalyticsPage /> asking for the reports', () => {
  it('is for admins and super admins, asks our own server, and loads nothing from Google', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await renderLoaded();
    expect(screen.getByTestId('protected')).toHaveAttribute('data-roles', 'ADMIN,SUPER_ADMIN');
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(mocks.get).toHaveBeenCalledWith('/admin/google-analytics/report', { params: { days: 28 } });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(googleScripts()).toEqual([]);
    expect(window.dataLayer).toBeUndefined();
  });

  it('asks again for another period, and on "Refresh"', async () => {
    await renderLoaded();
    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(mocks.get).toHaveBeenLastCalledWith('/admin/google-analytics/report', { params: { days: 7 } }));
    expect(screen.getByRole('button', { name: '7 days' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '28 days' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(3));
    expect(mocks.get).toHaveBeenLastCalledWith('/admin/google-analytics/report', { params: { days: 7 } });
    expect(screen.getAllByRole('button', { name: /days$/ }).map((button) => button.textContent)).toEqual(['7 days', '28 days', '90 days']);
  });

  it('reports a failed request in the server\'s words, and retries on request', async () => {
    mocks.get.mockRejectedValueOnce({ response: { data: { error: { message: 'Google did not answer in time.' } } } });
    render(<GoogleAnalyticsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Google did not answer in time.');
    mocks.get.mockResolvedValue(ok(report()));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByTestId('google-analytics-report-meta')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('falls back to a plain message when the failure carries no reason', async () => {
    mocks.get.mockRejectedValueOnce(new Error('network'));
    render(<GoogleAnalyticsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('The reports could not be loaded.');
  });
});

describe('<GoogleAnalyticsPage /> when reports are not available', () => {
  it('says why, in the server\'s words, and points to the settings — without any table', async () => {
    await renderLoaded({ available: false, reason: 'credentials_missing', message: 'No service-account key is stored.' });
    expect(screen.getByTestId('google-analytics-unavailable')).toHaveTextContent('No service-account key is stored.');
    expect(screen.getByText(/Measuring\s+itself needs neither/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Settings' })[0]).toHaveAttribute('href', '/dashboard/admin/settings');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('google-analytics-report-meta')).not.toBeInTheDocument();
  });

  it.each([null, 'ok', [], { available: 'yes' }, { sections: {} }])('treats the answer %j as "not available" rather than drawing a broken report', async (payload) => {
    await renderLoaded(payload);
    expect(screen.getByTestId('google-analytics-unavailable')).toHaveTextContent('Reports are not available.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('<GoogleAnalyticsPage /> the reports', () => {
  it('says which property, period, time zone and currency the figures are for, and when they were read', async () => {
    await renderLoaded(report({ cached: true }));
    const meta = screen.getByTestId('google-analytics-report-meta');
    expect(meta).toHaveTextContent('Property 123456789');
    expect(meta).toHaveTextContent('last 28 days');
    expect(meta).toHaveTextContent('(reused from a recent read)');
    expect(meta).toHaveTextContent('time zone Africa/Lagos');
    expect(meta).toHaveTextContent('currency NGN');
  });

  it('shows the totals with readable numbers: a rate as a percentage, revenue in the property\'s currency', async () => {
    await renderLoaded();
    const overview = within(card('Overview'));
    const tiles = Object.fromEntries(overview.getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling?.textContent]));
    expect(tiles).toEqual({ 'Active users': '1,234', 'New users': '800', Sessions: '2,100', 'Page views': '9,876', Events: '15,000', 'Engagement rate': '61.2%' });
    expect(screen.getByTestId('google-analytics-realtime')).toHaveTextContent('Active in the last 30 minutes: 7');

    const shopping = within(card('Shopping'));
    const shop = Object.fromEntries(shopping.getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling?.textContent]));
    expect(shop.Purchases).toBe('31');
    expect(shop['Add-to-carts']).toBe('210');
    expect(shop.Checkouts).toBe('64');
    expect(shop.Revenue).toMatch(/455,000\.50/);
    expect(shop.Revenue).toMatch(/NGN|₦/);
  });

  it('shows each table with named columns, and dates as dates', async () => {
    await renderLoaded();
    const pages = within(screen.getByRole('table', { name: 'Pages' }));
    expect(pages.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Page', 'Page views', 'Active users']);
    expect(pages.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['/products', '/dashboard/invoices/[id]']);
    expect(pages.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['4,000', '900', '120', '60']);

    const days = within(screen.getByRole('table', { name: 'Day by day' }));
    expect(days.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['2026-11-09', '2026-11-10']);
    expect(screen.getAllByRole('table').map((element) => element.querySelector('caption')?.textContent)).toEqual(['Pages', 'Events', 'Where visits came from', 'Countries', 'Devices', 'Day by day']);
  });

  it('shows a report Google refused as unavailable, with the reason, and still shows the others', async () => {
    const base = report();
    await renderLoaded(report({
      sections: { ...(base.sections as Record<string, unknown>), ecommerce: { ok: false, code: 'incompatible', message: 'Google rejected this combination of metrics.' }, countries: undefined },
      realtime: { ok: false, code: 'quota', message: 'Quota used up for now.' },
    }));
    expect(within(card('Shopping')).getByTestId('google-analytics-section-unavailable')).toHaveTextContent('Not available: Google rejected this combination of metrics.');
    expect(within(card('Countries')).getByTestId('google-analytics-section-unavailable')).toHaveTextContent('Not available');
    expect(screen.getByTestId('google-analytics-realtime')).toHaveTextContent('not available (Quota used up for now.)');
    expect(screen.getByRole('table', { name: 'Pages' })).toBeInTheDocument();
    expect(within(card('Overview')).getAllByRole('term')).toHaveLength(6);
  });

  it('says "no data yet" for an empty report instead of an empty table', async () => {
    const base = report();
    await renderLoaded(report({ sections: { ...(base.sections as Record<string, unknown>), pages: table([['pagePath', 'dimension'], ['screenPageViews', 'metric']], []), totals: table([['activeUsers', 'metric']], []) } }));
    expect(within(card('Pages')).getByText('No data for this period yet.')).toBeInTheDocument();
    expect(within(card('Overview')).getByText('No data for this period yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Pages' })).not.toBeInTheDocument();
  });

  it('never passes off figures from a local stand-in as real', async () => {
    await renderLoaded(report({ standIn: true }));
    expect(screen.getByRole('alert')).toHaveTextContent('These figures come from a local stand-in, not from Google. They are not real.');
  });

  it('shows no stand-in warning for figures from Google, and says the figures undercount', async () => {
    await renderLoaded();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/Only visitors who allowed Google Analytics are\s+counted, so these figures are lower than the site.s real traffic, and they will not match Visitor\s+Analytics, the site.s own statistics, which counts by its own rules/)).toBeInTheDocument();
  });

  it('shows text from Google as text', async () => {
    const base = report();
    await renderLoaded(report({ sections: { ...(base.sections as Record<string, unknown>), pages: table([['pagePath', 'dimension'], ['screenPageViews', 'metric']], [['<img src=x onerror=alert(1)>', '5']]) } }));
    expect(within(screen.getByRole('table', { name: 'Pages' })).getByRole('rowheader')).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('<GoogleAnalyticsPage /> what is measured', () => {
  it('counts every page of the site by how it is treated', async () => {
    await renderLoaded();
    const lines = within(screen.getByTestId('google-analytics-coverage')).getAllByRole('listitem').map((item) => (item.textContent ?? '').replace(/\s+/g, ' '));
    expect(lines.map((line) => [Number(line.match(/^\d+/)?.[0]), line.replace(/^\d+ ?/, '').split('.')[0]])).toEqual([
      [34, 'Measured with their address'],
      // 155 since 2026-12-16 (was 150): /email-verification-required,
      // /developer/licensing/v1, /software-licensing, /license/verify, /software.
      // 157 since 2026-12-22: /services/government and
      // /services/government/[id] (Government Services Slice 1).
      // 164 and 80 since 2026-12-23: the automotive marketplace pages.
      // 83 staff pages: includes the Homepage Builder and its preview.
      [165, 'Measured as a kind of page'],
      [83, 'Never measured — staff areas'],
      [57, 'Never measured — operator consoles'],
      [18, 'Never measured — pharmacy and health'],
      [14, 'Never measured — pages opened from a personal link'],
      [2, 'Never measured — identity checks'],
    ]);
    expect(screen.getByText(/All 373 pages of this site are classified/)).toBeInTheDocument();
    expect(screen.getByText(/they cannot be switched off here/)).toBeInTheDocument();
  });

  it('is shown whether or not reports are available', async () => {
    await renderLoaded({ available: false, message: 'Not configured.' });
    expect(screen.getByTestId('google-analytics-coverage')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Send this browser\'s events to DebugView' })).toBeInTheDocument();
    // By name: the site's own statistics are called analytics too, and ask with "Allow analytics".
    const whole = (document.body.textContent ?? '').replace(/\s+/g, ' ');
    expect(whole).toMatch(/open the public site in this browser, allow Google Analytics there, and watch Google Analytics → Admin → DebugView/);
    expect(whole.match(/(?<!Google |Visitor )\banalytics\b/gi)).toBeNull();
  });
});

describe('<GoogleAnalyticsPage /> the DebugView switch', () => {
  const debugSwitch = () => screen.getByRole('switch', { name: 'Send this browser\'s events to DebugView' });

  it('is off unless it was switched on in this browser, and marks this browser only', async () => {
    await renderLoaded();
    expect(debugSwitch()).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(debugSwitch());
    expect(debugSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(window.localStorage.getItem(DEBUG_KEY)).toBe('1');
    fireEvent.click(debugSwitch());
    expect(debugSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(window.localStorage.getItem(DEBUG_KEY)).toBeNull();
    // It is a local mark: nothing is sent anywhere, and nothing is loaded.
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(googleScripts()).toEqual([]);
  });

  it('shows what is stored, and says so when the browser will not store it', async () => {
    window.localStorage.setItem(DEBUG_KEY, '1');
    await renderLoaded();
    expect(debugSwitch()).toHaveAttribute('aria-checked', 'true');

    const setItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('SecurityError'); });
    fireEvent.click(debugSwitch());
    expect(screen.getByRole('alert')).toHaveTextContent('This browser does not allow the setting to be stored.');
    expect(debugSwitch()).toHaveAttribute('aria-checked', 'true');
    setItem.mockRestore();
  });
});

describe('<GoogleAnalyticsPage /> accessibility', () => {
  it('has no WCAG A/AA violations, with reports and without', async () => {
    const first = await renderLoaded();
    expect((await analyze(first.container)).map((violation) => violation.id)).toEqual([]);
    first.unmount();
    const second = await renderLoaded({ available: false, message: 'Not configured.' });
    expect((await analyze(second.container)).map((violation) => violation.id)).toEqual([]);
    for (const button of screen.getAllByRole('button')) expect(button).toHaveAttribute('type', 'button');
  });
});
