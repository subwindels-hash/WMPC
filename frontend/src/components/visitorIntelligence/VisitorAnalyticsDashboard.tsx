'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import Card from '@/components/ui/Card';
import Loading from '@/components/ui/Loading';
import { fetchAnalytics } from './visitorApi';
import type { AnalyticsBreakdownItem, RangeLabel, VisitorAnalyticsPayload } from './types';

// ============================================================
// Visitor Analytics dashboard — totals, trends and breakdowns.
// Every number is rendered from the server response; nothing is
// estimated or filled in client-side.
// ============================================================

export const RANGE_OPTIONS: Array<{ id: RangeLabel; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'last_7', label: 'Last 7 days' },
  { id: 'last_30', label: 'Last 30 days' },
  { id: 'last_90', label: 'Last 90 days' },
  { id: 'this_year', label: 'This year' },
  { id: 'custom', label: 'Custom' },
];

interface StatProps {
  label: string;
  value: string | number;
  hint?: string;
}

function Stat({ label, value, hint }: StatProps) {
  return (
    <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

export function RangeFilter({
  range,
  from,
  to,
  onChange,
}: {
  range: RangeLabel;
  from: string;
  to: string;
  onChange: (next: { range: RangeLabel; from?: string; to?: string }) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Date range">
        {RANGE_OPTIONS.map((option) => (
          <button
            key={option.id}
            onClick={() => onChange({ range: option.id, from, to })}
            className={`rounded px-3 py-1.5 text-sm ${
              range === option.id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {range === 'custom' && (
        <div className="flex items-end gap-2">
          <label className="text-xs text-gray-500">
            From
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => onChange({ range, from: event.target.value, to })}
              className="ml-1 block rounded border border-gray-300 px-2 py-1 text-sm"
            />
          </label>
          <label className="text-xs text-gray-500">
            To
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => onChange({ range, from, to: event.target.value })}
              className="ml-1 block rounded border border-gray-300 px-2 py-1 text-sm"
            />
          </label>
        </div>
      )}
    </div>
  );
}

function breakdownData(items: AnalyticsBreakdownItem[]) {
  return items.slice(0, 10).map((item) => ({ name: item.label, count: item.count }));
}

const PIE_COLORS = ['#2563eb', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0891b2', '#db2777', '#65a30d'];

function BreakdownBar({ title, items }: { title: string; items: AnalyticsBreakdownItem[] }) {
  const data = breakdownData(items);
  const total = items.reduce((sum, item) => sum + item.count, 0);
  return (
    <Card title={title} subtitle={total ? `${total} total` : undefined}>
      {data.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">No recorded activity in this range.</p>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(value) => [String(value), 'Count']} />
              <Bar dataKey="count" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

interface VisitorAnalyticsDashboardProps {
  range: RangeLabel;
  from: string;
  to: string;
  onRangeChange: (next: { range: RangeLabel; from?: string; to?: string }) => void;
}

export default function VisitorAnalyticsDashboard({ range, from, to, onRangeChange }: VisitorAnalyticsDashboardProps) {
  const [data, setData] = useState<VisitorAnalyticsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchAnalytics(range, from, to));
    } catch {
      setError('Visitor analytics could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const trendData = useMemo(
    () =>
      (data?.timeseries ?? []).map((point) => ({
        day: point.day,
        visitors: point.visitors,
        sessions: point.sessions,
        pageViews: point.pageViews,
      })),
    [data],
  );

  const deviceData = useMemo(
    () => (data?.devices ?? []).map((item) => ({ name: item.label, value: item.count })),
    [data],
  );

  const formatDuration = (seconds: number | null) => {
    if (seconds === null || Number.isNaN(seconds)) return '—';
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  if (loading && !data) return <Loading text="Loading visitor analytics…" />;
  if (error && !data) {
    return (
      <Card title="Visitor Analytics">
        <div className="space-y-3">
          <p className="text-sm text-red-600">{error}</p>
          <button onClick={() => void load()} className="rounded bg-gray-900 px-3 py-1.5 text-sm text-white">
            Retry
          </button>
        </div>
      </Card>
    );
  }
  if (!data) return null;

  const { summary, windowSummary } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RangeFilter range={range} from={from} to={to} onChange={onRangeChange} />
        <div className="flex items-center gap-2">
          {error && <span className="text-xs text-amber-600">Stale — refresh failed</span>}
          <button
            onClick={() => void load()}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            disabled={loading}
          >
            {loading ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {/* Headline totals — today / week / month / year */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Visitors today" value={windowSummary.today} hint="Unique visitors, last 24 h" />
        <Stat label="Last 7 days" value={windowSummary.week} />
        <Stat label="Last 30 days" value={windowSummary.month} />
        <Stat label="This year" value={windowSummary.year} />
      </div>

      {/* Range summary */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Unique visitors" value={summary.uniqueVisitors} hint={`in ${data.range.label}`} />
        <Stat label="Page views" value={summary.pageViews} />
        <Stat label="New visitors" value={summary.newVisitors} />
        <Stat label="Returning visitors" value={summary.returningVisitors} />
        <Stat label="Avg session" value={formatDuration(summary.avgSessionDurationSeconds)} />
        <Stat
          label="Bounce rate"
          value={summary.bounceRate === null ? '—' : `${(summary.bounceRate * 100).toFixed(0)}%`}
          hint="Single-page sessions"
        />
      </div>

      {/* Trend chart */}
      <Card title="Daily trend" subtitle={`Visitors, sessions and page views · ${data.range.label}`}>
        {trendData.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">No data points in this range.</p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} minTickGap={24} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="visitors" stroke="#2563eb" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="sessions" stroke="#16a34a" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="pageViews" stroke="#f59e0b" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {/* Devices + countries */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Mobile vs desktop" subtitle="Sessions by device class">
          {deviceData.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">No sessions in this range.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={deviceData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} label>
                    {deviceData.map((_, index) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
        <Card title="Country distribution" subtitle="Top countries by sessions in range">
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                  <th className="py-2 pr-3">Country</th>
                  <th className="py-2 pr-3">Sessions</th>
                  <th className="py-2">Share</th>
                </tr>
              </thead>
              <tbody>
                {data.countries.map((country) => {
                  const max = data.countries[0]?.count || 1;
                  return (
                    <tr key={country.key} className="border-b border-gray-100">
                      <td className="py-2 pr-3">{country.label || country.key || 'Unknown'}</td>
                      <td className="py-2 pr-3">{country.count}</td>
                      <td className="py-2">
                        <div className="h-2 w-full rounded bg-gray-100">
                          <div
                            className="h-2 rounded bg-blue-500"
                            style={{ width: `${Math.max(4, Math.round((country.count / max) * 100))}%` }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {data.countries.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-4 text-center text-gray-500">
                      No country data recorded in this range.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Top pages / products / stores / sources */}
      <div className="grid gap-6 xl:grid-cols-2">
        <BreakdownBar title="Top pages" items={data.topPages} />
        <BreakdownBar title="Top products" items={data.topProducts} />
        <BreakdownBar title="Top stores" items={data.topStores} />
        <BreakdownBar title="Top traffic sources" items={data.trafficSources} />
      </div>
    </div>
  );
}
