'use client';

import { useCallback, useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Loading from '@/components/ui/Loading';
import { fetchTrafficSources } from './visitorApi';
import type { RangeLabel, TrafficSourcesPayload } from './types';
import { RangeFilter } from './VisitorAnalyticsDashboard';

// Traffic Sources — where visitors came from (referral/campaign/device split).
// Referrers were reduced to their host on ingestion, so nothing here can leak
// full URLs with tokens or paths.

interface TrafficSourcesPanelProps {
  range: RangeLabel;
  from: string;
  to: string;
  onRangeChange: (next: { range: RangeLabel; from?: string; to?: string }) => void;
}

function SourceTable({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: Array<{ key: string; visits: number; percent: number }>;
  empty: string;
}) {
  return (
    <Card title={title}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">{empty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
              <th className="py-2 pr-3">Source</th>
              <th className="py-2 pr-3">Visits</th>
              <th className="py-2 pr-3">Share</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-gray-100">
                <td className="max-w-[18rem] truncate py-2 pr-3 font-medium text-gray-800" title={row.key}>
                  {row.key}
                </td>
                <td className="py-2 pr-3">{row.visits}</td>
                <td className="py-2 pr-3">{row.percent.toFixed(1)}%</td>
                <td className="py-2">
                  <div className="h-2 w-full min-w-[6rem] rounded bg-gray-100">
                    <div className="h-2 rounded bg-emerald-500" style={{ width: `${Math.max(3, row.percent)}%` }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export default function TrafficSourcesPanel({ range, from, to, onRangeChange }: TrafficSourcesPanelProps) {
  const [data, setData] = useState<TrafficSourcesPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchTrafficSources(range, from, to));
    } catch {
      setError('Traffic sources could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) return <Loading text="Loading traffic sources…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RangeFilter range={range} from={from} to={to} onChange={onRangeChange} />
        <button
          onClick={() => void load()}
          className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
          disabled={loading}
        >
          {loading ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {error && !data && (
        <Card title="Traffic Sources">
          <p className="text-sm text-red-600">{error}</p>
        </Card>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
              <p className="text-xs uppercase text-gray-500">Page views</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{data.totalPageViews}</p>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
              <p className="text-xs uppercase text-gray-500">Sources</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{data.sources.length}</p>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
              <p className="text-xs uppercase text-gray-500">Campaigns</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{data.campaigns.length}</p>
            </div>
            <div className="rounded-lg border border-neutral-200 bg-white px-4 py-3">
              <p className="text-xs uppercase text-gray-500">Range</p>
              <p className="mt-1 text-lg font-semibold text-gray-900">{data.range.label}</p>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <SourceTable
              title="Referrers & sources"
              rows={data.sources.map((row) => ({ key: row.source, visits: row.visits, percent: row.percent }))}
              empty="No referrer data recorded in this range."
            />
            <SourceTable
              title="Campaign tags"
              rows={data.campaigns.map((row) => ({ key: row.source, visits: row.visits, percent: row.percent }))}
              empty="No campaign-tagged visits in this range."
            />
            <Card title="Devices">
              <div className="flex flex-wrap gap-3">
                {data.devices.map((device) => (
                  <div key={device.key} className="rounded border border-gray-200 px-4 py-2 text-sm">
                    <span className="text-gray-500">{device.label || device.key}</span>
                    <span className="ml-3 font-semibold text-gray-900">{device.count}</span>
                  </div>
                ))}
                {data.devices.length === 0 && <p className="text-sm text-gray-500">No device data in range.</p>}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
