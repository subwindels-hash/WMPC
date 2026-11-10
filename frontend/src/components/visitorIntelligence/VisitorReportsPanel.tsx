'use client';

import { useCallback, useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Loading from '@/components/ui/Loading';
import { downloadReportCsv, fetchReports } from './visitorApi';
import type { RangeLabel, VisitorReportPayload } from './types';
import { RangeFilter } from './VisitorAnalyticsDashboard';

// Visitor Reports — daily aggregate table + CSV export (role-gated server
// side; the export itself is audit-logged by the backend before bytes leave).

interface VisitorReportsPanelProps {
  range: RangeLabel;
  from: string;
  to: string;
  onRangeChange: (next: { range: RangeLabel; from?: string; to?: string }) => void;
}

const COLUMNS: Array<{ key: keyof Omit<VisitorReportPayload['rows'][number], 'day'>; label: string }> = [
  { key: 'visitors', label: 'Visitors' },
  { key: 'sessions', label: 'Sessions' },
  { key: 'newVisitors', label: 'New' },
  { key: 'returningVisitors', label: 'Returning' },
  { key: 'guests', label: 'Guests' },
  { key: 'registered', label: 'Registered' },
  { key: 'pageViews', label: 'Page views' },
  { key: 'checkoutSessions', label: 'Checkout sessions' },
];

export default function VisitorReportsPanel({ range, from, to, onRangeChange }: VisitorReportsPanelProps) {
  const [data, setData] = useState<VisitorReportPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchReports(range, from, to));
    } catch {
      setError('Visitor reports could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const exportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      await downloadReportCsv(range, from, to);
    } catch {
      setError('CSV export failed. Admin exports are permission-checked — confirm your role can export.');
    } finally {
      setExporting(false);
    }
  };

  if (loading && !data) return <Loading text="Loading visitor reports…" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <RangeFilter range={range} from={from} to={to} onChange={onRangeChange} />
        <div className="flex gap-2">
          <button
            onClick={() => void load()}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
            disabled={loading}
          >
            {loading ? 'Refreshing…' : '↻ Refresh'}
          </button>
          <button
            onClick={() => void exportCsv()}
            disabled={exporting}
            className="rounded bg-gray-900 px-3 py-1.5 text-sm text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {exporting ? 'Exporting…' : '⤓ Export CSV'}
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{error}</p>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            {COLUMNS.map((column) => (
              <div key={column.key} className="rounded-lg border border-neutral-200 bg-white px-3 py-2">
                <p className="text-xs uppercase text-gray-500">{column.label}</p>
                <p className="mt-1 text-xl font-semibold text-gray-900">{data.totals[column.key]}</p>
              </div>
            ))}
          </div>

          <Card title="Daily breakdown" subtitle={`${data.range.label} · ${data.rows.length} days`}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
                    <th className="py-2 pr-3">Day</th>
                    {COLUMNS.map((column) => (
                      <th key={column.key} className="py-2 pr-3">
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.day} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-2 pr-3 font-medium text-gray-800">{row.day}</td>
                      {COLUMNS.map((column) => (
                        <td key={column.key} className="py-2 pr-3 text-gray-600">
                          {row[column.key]}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {data.rows.length === 0 && (
                    <tr>
                      <td colSpan={COLUMNS.length + 1} className="py-6 text-center text-gray-500">
                        No recorded activity in this range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
