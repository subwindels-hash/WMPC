'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';

// ============================================================
// Admin suspicious-applause review — Marketplace Applause.
//
// Surfaces the viewers who tripped the server-side burst heuristic
// (GET /applause/admin/suspicious, ADMIN+ only).
//
// Deliberately NOT a second moderation system. The one action offered here is
// the per-content applause kill switch the vendor already has
// (PUT /applause/:type/:id/enabled, which accepts ADMIN+ as well as the
// owning vendor). Account-level restrictions stay where they already live —
// this app has no admin user-management page to link to, so inventing a
// "review account" button would have produced a dead link and the illusion of
// a control that does not exist.
// ============================================================

interface SuspiciousApplause {
  id: number;
  target_type: 'LIVE_STREAM' | 'STREAM_SESSION' | 'PRODUCT';
  target_id: number;
  user_id: number;
  clap_count: number;
  burst_peak: number;
  window_count: number;
  flag_reason: string | null;
  last_clap_at: string;
}

const TYPE_LABEL: Record<SuspiciousApplause['target_type'], string> = {
  LIVE_STREAM: 'Live stream',
  STREAM_SESSION: 'Showcase session',
  PRODUCT: 'Product',
};

export default function SuspiciousApplausePanel() {
  const [items, setItems] = useState<SuspiciousApplause[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // Content this operator has already switched off in this session, so the
  // button does not offer to disable something twice.
  const [disabledHere, setDisabledHere] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const res = await api.get('/applause/admin/suspicious', { params: { limit: 50 } });
      setItems(res.data?.data ?? []);
      setTotal(res.data?.meta?.pagination?.total ?? 0);
      setError(null);
    } catch (err) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      setError(e.response?.data?.error?.message ?? 'Could not load suspicious engagement');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function disableApplause(row: SuspiciousApplause) {
    const key = `${row.target_type}:${row.target_id}`;
    setBusy(key);
    try {
      await api.put(`/applause/${row.target_type}/${row.target_id}/enabled`, { enabled: false });
      setDisabledHere((prev) => new Set(prev).add(key));
      toast.success('Applause turned off for that content');
    } catch (err) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e.response?.data?.error?.message ?? 'Could not disable applause');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card title="Suspicious applause">
      <p className="text-xs text-gray-500 mb-3">
        Viewers whose sustained clap rate reached the configured ceiling — a human cannot hold it, a script can.
        {total > 0 && <span className="ml-1 font-medium text-gray-700">{total} flagged.</span>}
      </p>

      {error ? (
        <p className="text-sm text-gray-500">{error}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-gray-500">None. No applause has tripped the burst heuristic.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-400 border-b border-gray-100">
                <th className="py-2 pr-3 font-medium">Viewer</th>
                <th className="py-2 pr-3 font-medium">Content</th>
                <th className="py-2 pr-3 font-medium text-right">Claps</th>
                <th className="py-2 pr-3 font-medium text-right">Peak/min</th>
                <th className="py-2 pr-3 font-medium">Reason</th>
                <th className="py-2 font-medium text-right">Applause on content</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const key = `${row.target_type}:${row.target_id}`;
                const off = disabledHere.has(key);
                return (
                  <tr key={row.id} className="border-b border-gray-50 last:border-0">
                    <td className="py-2 pr-3 text-gray-900 tabular-nums">#{row.user_id}</td>
                    <td className="py-2 pr-3 text-gray-600">
                      {TYPE_LABEL[row.target_type]} #{row.target_id}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-gray-900">{row.clap_count.toLocaleString()}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-amber-600">{row.burst_peak}</td>
                    <td className="py-2 pr-3 text-xs text-gray-500">
                      {(row.flag_reason ?? 'budget saturated').replace(/_/g, ' ')}
                    </td>
                    <td className="py-2 text-right">
                      <Button
                        size="sm"
                        variant={off ? 'secondary' : 'danger'}
                        disabled={off || busy === key}
                        onClick={() => void disableApplause(row)}
                      >
                        {off ? 'Disabled' : busy === key ? 'Working…' : 'Turn off'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={() => void load()}>
          Refresh
        </Button>
        <span className="text-xs text-gray-400">
          Account-level restrictions stay in the existing access controls; this panel only reports engagement.
        </span>
      </div>
    </Card>
  );
}
