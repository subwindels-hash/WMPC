'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';
import { isGoogleAnalyticsDebugEnabled, setGoogleAnalyticsDebugEnabled } from '@/lib/analytics/gtag';
import { describeAllPages } from '@/lib/analytics/routes';

// ---------------------------------------------------------------------------
// Google Analytics — the reporting dashboard for admins.
//
// It shows what Google Analytics has recorded for the configured property,
// read by the server with a read-only service account. The browser never
// talks to Google's reporting API and never sees the key.
//
// This page itself is in a staff area: it is never measured, and it never
// loads or drives Google's tag.
// ---------------------------------------------------------------------------

/**
 * The page's name. Kept as the first title in this file: the site's page index
 * (backend/scripts/generate-assistant-public-sources.mjs) names a page after
 * the first title field it finds in the page's source.
 */
const PAGE = { title: 'Google Analytics' } as const;

type Range = 7 | 28 | 90;
const RANGES: readonly Range[] = [7, 28, 90];

interface Column { name: string; kind: 'dimension' | 'metric' }
type Section = { ok: true; columns: Column[]; rows: string[][] } | { ok: false; message: string };

type Report =
  | { available: false; message: string }
  | {
      available: true;
      propertyId: string;
      days: number;
      generatedAt: string;
      cached: boolean;
      standIn: boolean;
      currencyCode: string | null;
      timeZone: string | null;
      sections: Record<string, Section>;
      realtime: { ok: true; activeUsers: number } | { ok: false; message: string };
    };

const LABELS: Record<string, string> = {
  activeUsers: 'Active users',
  newUsers: 'New users',
  totalUsers: 'Users',
  sessions: 'Sessions',
  screenPageViews: 'Page views',
  eventCount: 'Events',
  engagementRate: 'Engagement rate',
  ecommercePurchases: 'Purchases',
  purchaseRevenue: 'Revenue',
  addToCarts: 'Add-to-carts',
  checkouts: 'Checkouts',
  date: 'Date',
  pagePath: 'Page',
  sessionDefaultChannelGroup: 'Channel',
  country: 'Country',
  deviceCategory: 'Device',
  eventName: 'Event',
};

const TABLES: ReadonlyArray<{ key: string; heading: string; note: string }> = [
  { key: 'pages', heading: 'Pages', note: 'Most viewed. Account and order pages appear as a kind of page, never with a number.' },
  { key: 'events', heading: 'Events', note: 'What visitors did, by event name.' },
  { key: 'channels', heading: 'Where visits came from', note: 'By channel.' },
  { key: 'countries', heading: 'Countries', note: 'By active users.' },
  { key: 'devices', heading: 'Devices', note: 'By active users.' },
  { key: 'timeline', heading: 'Day by day', note: 'In the property\'s own time zone.' },
];

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});
const text = (value: unknown): string => (typeof value === 'string' ? value : '');

function toSection(raw: unknown): Section {
  const data = record(raw);
  if (data.ok !== true) return { ok: false, message: text(data.message) || 'This report is not available.' };
  const columns = (Array.isArray(data.columns) ? data.columns : [])
    .map((column) => record(column))
    .map((column): Column => ({ name: text(column.name), kind: column.kind === 'metric' ? 'metric' : 'dimension' }));
  const rows = (Array.isArray(data.rows) ? data.rows : [])
    .filter((row): row is unknown[] => Array.isArray(row))
    .map((row) => columns.map((_column, index) => text(row[index])));
  return { ok: true, columns, rows };
}

/** Read the server's answer defensively: anything unexpected shows as "not available". */
function toReport(raw: unknown): Report {
  const data = record(raw);
  if (data.available !== true) return { available: false, message: text(data.message) || 'Reports are not available.' };
  const sections: Record<string, Section> = {};
  for (const [key, value] of Object.entries(record(data.sections))) sections[key] = toSection(value);
  const realtime = record(data.realtime);
  return {
    available: true,
    propertyId: text(data.propertyId),
    days: typeof data.days === 'number' ? data.days : 0,
    generatedAt: text(data.generatedAt),
    cached: data.cached === true,
    standIn: data.standIn === true,
    currencyCode: text(data.currencyCode) || null,
    timeZone: text(data.timeZone) || null,
    sections,
    realtime: realtime.ok === true && typeof realtime.activeUsers === 'number'
      ? { ok: true, activeUsers: realtime.activeUsers }
      : { ok: false, message: text(realtime.message) || 'Not available.' },
  };
}

function formatValue(column: string, value: string, currencyCode: string | null): string {
  if (column === 'date' && /^\d{8}$/.test(value)) return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  const number = Number(value);
  if (value === '' || !Number.isFinite(number)) return value || '—';
  if (column === 'engagementRate') return `${(number * 100).toFixed(1)}%`;
  if (column === 'purchaseRevenue') {
    try {
      if (currencyCode) return new Intl.NumberFormat(undefined, { style: 'currency', currency: currencyCode }).format(number);
    } catch { /* an unknown currency code: fall through to the plain number */ }
    return number.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  return number.toLocaleString();
}

function formatWhen(value: string): string {
  const when = new Date(value);
  return Number.isFinite(when.getTime()) ? when.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : value;
}

function Unavailable({ message }: { message: string }) {
  return <p className="text-sm text-amber-800" data-testid="google-analytics-section-unavailable">Not available: {message}</p>;
}

function Tiles({ section, currencyCode }: { section: Section | undefined; currencyCode: string | null }) {
  if (!section) return <Unavailable message="Google did not return this report." />;
  if (!section.ok) return <Unavailable message={section.message} />;
  const row = section.rows[0];
  if (!row) return <p className="text-sm text-gray-500">No data for this period yet.</p>;
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {section.columns.map((column, index) => (
        <div key={column.name} className="rounded-lg border border-gray-100 p-3">
          <dt className="text-xs text-gray-500">{LABELS[column.name] ?? column.name}</dt>
          <dd className="mt-1 text-lg font-semibold text-gray-900">{formatValue(column.name, row[index] ?? '', currencyCode)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Table({ title, section, currencyCode }: { title: string; section: Section | undefined; currencyCode: string | null }) {
  if (!section) return <Unavailable message="Google did not return this report." />;
  if (!section.ok) return <Unavailable message={section.message} />;
  if (section.rows.length === 0) return <p className="text-sm text-gray-500">No data for this period yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <caption className="sr-only">{title}</caption>
        <thead>
          <tr className="border-b border-gray-200 text-left text-xs text-gray-500">
            {section.columns.map((column) => (
              <th key={column.name} scope="col" className={`py-2 pr-4 font-medium ${column.kind === 'metric' ? 'text-right' : ''}`}>
                {LABELS[column.name] ?? column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-gray-100">
              {section.columns.map((column, index) => (
                column.kind === 'dimension'
                  ? <th key={column.name} scope="row" className="max-w-xs truncate py-2 pr-4 text-left font-normal text-gray-900">{formatValue(column.name, row[index] ?? '', currencyCode)}</th>
                  : <td key={column.name} className="py-2 pr-4 text-right tabular-nums text-gray-700">{formatValue(column.name, row[index] ?? '', currencyCode)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const AREA_COPY: Array<{ key: string; label: string; detail: string }> = [
  { key: 'catalogue', label: 'Measured with their address', detail: 'Public catalogue pages: home, products, stores, search, blog, help. Product lists, product views and searches are reported from these.' },
  { key: 'standard', label: 'Measured as a kind of page', detail: 'Account, cart, checkout, order and vendor pages. Only the page pattern is reported — never an order number or anything typed.' },
  { key: 'excluded:staff', label: 'Never measured — staff areas', detail: 'Admin, super-admin and control dashboards, staff sign-in pages, point of sale.' },
  { key: 'excluded:console', label: 'Never measured — operator consoles', detail: 'Platform workspaces such as secrets, tenants, CRM and financial crime.' },
  { key: 'excluded:health', label: 'Never measured — pharmacy and health', detail: 'Every pharmacy and health page. Pharmacy products are also left out of lists, searches, carts and purchases everywhere else.' },
  { key: 'excluded:credential', label: 'Never measured — pages opened from a personal link', detail: 'Password reset, invoices, gift-card claims, parcel tracking, shared wishlists, sign-in return pages: their address carries a code.' },
  { key: 'excluded:identity', label: 'Never measured — identity checks', detail: 'Identity verification and digital identity.' },
];

function Coverage() {
  const counts = useMemo(() => {
    const result: Record<string, number> = {};
    for (const page of describeAllPages()) {
      const key = page.area === 'excluded' ? `excluded:${page.excludedBecause}` : page.area;
      result[key] = (result[key] ?? 0) + 1;
    }
    return result;
  }, []);
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  return (
    <Card title="What is measured" subtitle={`All ${total} pages of this site are classified. An address that is not a page is reported as "Page not found".`}>
      <ul className="space-y-2 text-sm" data-testid="google-analytics-coverage">
        {AREA_COPY.map((area) => (
          <li key={area.key} className="flex gap-3">
            <span className="w-12 shrink-0 text-right font-semibold tabular-nums text-gray-900">{counts[area.key] ?? 0}</span>
            <span><span className="font-medium text-gray-900">{area.label}.</span> <span className="text-gray-600">{area.detail}</span></span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-gray-500">
        These rules are part of the site&apos;s code, not a setting: they cannot be switched off here. On a page that is
        never measured Google&apos;s script is not loaded, and is switched off if it was loaded earlier in the visit.
      </p>
    </Card>
  );
}

function DebugSwitch() {
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setEnabled(isGoogleAnalyticsDebugEnabled()); }, []);
  const toggle = () => {
    const next = !enabled;
    if (setGoogleAnalyticsDebugEnabled(next)) { setEnabled(next); setFailed(false); } else setFailed(true);
  };
  return (
    <Card title="Check that the tag works" subtitle="Google's DebugView shows the events one browser sends, as they arrive.">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-gray-700">
          Mark <strong>this browser</strong> for DebugView. Then open the public site in this browser, allow Google
          Analytics there, and watch Google Analytics → Admin → DebugView. It applies from the next page you load, to this
          browser only, and changes nothing for anyone else.
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Send this browser's events to DebugView"
          onClick={toggle}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${enabled ? 'bg-green-600' : 'bg-gray-300'}`}
        >
          <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </button>
      </div>
      {failed && <p role="alert" className="mt-2 text-sm text-red-600">This browser does not allow the setting to be stored.</p>}
    </Card>
  );
}

function GoogleAnalyticsDashboard() {
  const [days, setDays] = useState<Range>(28);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (range: Range) => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/admin/google-analytics/report', { params: { days: range } });
      setReport(toReport(response.data?.data));
    } catch (e: unknown) {
      const message = (e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      setError(typeof message === 'string' && message ? message : 'The reports could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(days); }, [load, days]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{PAGE.title}</h1>
          <p className="mt-1 text-sm text-gray-600">
            What Google Analytics has recorded for this site. Only visitors who allowed Google Analytics are
            counted, so these figures are lower than the site&apos;s real traffic, and they will not match Visitor
            Analytics, the site&apos;s own statistics, which counts by its own rules.{' '}
            <Link href="/dashboard/admin/settings" className="font-semibold underline">Settings</Link>
          </p>
        </div>
        <div className="flex items-center gap-2" role="group" aria-label="Period">
          {RANGES.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={days === range}
              onClick={() => setDays(range)}
              className={`min-h-9 rounded-lg border px-3 text-sm font-semibold ${days === range ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}
            >
              {range} days
            </button>
          ))}
          <button type="button" onClick={() => void load(days)} disabled={loading} className="min-h-9 rounded-lg border border-gray-300 px-3 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {error}{' '}
          <button type="button" onClick={() => void load(days)} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div aria-busy={loading} aria-live="polite" className="space-y-6">
        {!report && loading && <p className="text-sm text-gray-500">Loading reports…</p>}

        {report && !report.available && (
          <Card title="Reports are not available yet">
            <p className="text-sm text-gray-700" data-testid="google-analytics-unavailable">{report.message}</p>
            <p className="mt-2 text-sm text-gray-600">
              Reports need a property ID and a service-account key, both set on the{' '}
              <Link href="/dashboard/admin/settings" className="font-semibold underline">Settings</Link> page. Measuring
              itself needs neither.
            </p>
          </Card>
        )}

        {report && report.available && (
          <>
            {report.standIn && (
              <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                These figures come from a local stand-in, not from Google. They are not real.
              </p>
            )}
            <p className="text-xs text-gray-500" data-testid="google-analytics-report-meta">
              Property {report.propertyId} · last {report.days} days · read {formatWhen(report.generatedAt)}
              {report.cached ? ' (reused from a recent read)' : ''}
              {report.timeZone ? ` · time zone ${report.timeZone}` : ''}
              {report.currencyCode ? ` · currency ${report.currencyCode}` : ''}
            </p>

            <Card title="Overview" subtitle="Totals for the period.">
              <Tiles section={report.sections.totals} currencyCode={report.currencyCode} />
              <p className="mt-3 text-sm text-gray-700" data-testid="google-analytics-realtime">
                {report.realtime.ok
                  ? <>Active in the last 30 minutes: <strong>{report.realtime.activeUsers.toLocaleString()}</strong></>
                  : <>Active in the last 30 minutes: not available ({report.realtime.message})</>}
              </p>
            </Card>

            <Card title="Shopping" subtitle="Purchases are reported once the payment is confirmed, never from the browser alone. Orders with pharmacy or health items are not reported.">
              <Tiles section={report.sections.ecommerce} currencyCode={report.currencyCode} />
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              {TABLES.map((table) => (
                <Card key={table.key} title={table.heading} subtitle={table.note}>
                  <Table title={table.heading} section={report.sections[table.key]} currencyCode={report.currencyCode} />
                </Card>
              ))}
            </div>
          </>
        )}
      </div>

      <Coverage />
      <DebugSwitch />
    </div>
  );
}

export default function GoogleAnalyticsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <GoogleAnalyticsDashboard />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
