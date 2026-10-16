'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// ============================================================
// Vendor applause panel — Marketplace Applause (Live Clap-to-Engage).
//
// Vendors get two things here and nothing more:
//   • the applause totals for their own eligible content, and
//   • the per-content kill switch.
//
// Both are scoped server-side to the caller's own content
// (GET /applause/vendor/stats, PUT /applause/:type/:id/enabled), so this panel
// cannot be pointed at another vendor's stream — the ownership check is in
// applause.service.ts, not here.
//
// Deliberately no trend chart: the applause tables aggregate per
// (content, viewer) and do not carry a per-day series, so a "last 30 days"
// curve would have to be invented. Totals and peak rate are what the data
// actually supports; see MARKETPLACE_APPLAUSE.md §Limitations.
// ============================================================

interface ApplauseStat {
  targetType: 'LIVE_STREAM' | 'STREAM_SESSION' | 'PRODUCT';
  targetId: number;
  title: string;
  applauseCount: number;
  uniqueUsers: number;
  peakPerMinute: number;
  enabled: boolean;
}

interface ApplauseStats {
  totals: { applauseCount: number; uniqueUsers: number; contents: number };
  items: ApplauseStat[];
}

const TYPE_LABEL: Record<ApplauseStat['targetType'], string> = {
  LIVE_STREAM: 'Live stream',
  STREAM_SESSION: 'Showcase session',
  PRODUCT: 'Product',
};

export default function VendorApplausePanel() {
  const [stats, setStats] = useState<ApplauseStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/applause/vendor/stats');
      setStats(res.data?.data ?? null);
      setError(null);
    } catch (err) {
      const e = err as { response?: { status?: number; data?: { error?: { message?: string } } } };
      // A 403 here means the signed-in account is not a vendor; that is not an
      // error worth a toast on a shared dashboard route.
      if (e.response?.status !== 403) {
        setError(e.response?.data?.error?.message ?? 'Could not load applause data');
      } else {
        setStats(null);
      }
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(item: ApplauseStat) {
    const key = `${item.targetType}:${item.targetId}`;
    setBusyId(key);
    try {
      await api.put(`/applause/${item.targetType}/${item.targetId}/enabled`, { enabled: !item.enabled });
      toast.success(item.enabled ? 'Applause turned off' : 'Applause turned on');
      await load();
    } catch (err) {
      const e = err as { response?: { data?: { error?: { message?: string } } } };
      toast.error(e.response?.data?.error?.message ?? 'Could not update applause');
    } finally {
      setBusyId(null);
    }
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm text-gray-600">
        <h3 className="font-semibold text-gray-900 mb-1">👏 Applause</h3>
        {error}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-4 text-sm text-gray-500">
        <h3 className="font-semibold text-gray-900 mb-1">👏 Applause</h3>
        No applause recorded on your content yet.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-900">👏 Applause</h3>
        <div className="text-xs text-gray-500">
          {stats.totals.applauseCount.toLocaleString()} claps · {stats.totals.uniqueUsers.toLocaleString()} viewers ·{' '}
          {stats.totals.contents} item{stats.totals.contents === 1 ? '' : 's'}
        </div>
      </div>

      {stats.items.length === 0 ? (
        <p className="text-sm text-gray-500">No applause recorded on your content yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-gray-400 border-b border-gray-100">
                <th className="py-2 pr-3 font-medium">Content</th>
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium text-right">Claps</th>
                <th className="py-2 pr-3 font-medium text-right">Viewers</th>
                <th className="py-2 pr-3 font-medium text-right">Peak/min</th>
                <th className="py-2 font-medium text-right">Applause</th>
              </tr>
            </thead>
            <tbody>
              {stats.items.map((item) => {
                const key = `${item.targetType}:${item.targetId}`;
                return (
                  <tr key={key} className="border-b border-gray-50 last:border-0">
                    <td className="py-2 pr-3 max-w-[16rem] truncate text-gray-900">{item.title}</td>
                    <td className="py-2 pr-3 text-gray-500">{TYPE_LABEL[item.targetType]}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-gray-900">
                      {item.applauseCount.toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-gray-600">{item.uniqueUsers.toLocaleString()}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-gray-600">{item.peakPerMinute}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void toggle(item)}
                        disabled={busyId === key}
                        aria-pressed={item.enabled}
                        className={`rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                          item.enabled
                            ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {busyId === key ? 'Saving…' : item.enabled ? 'On' : 'Off'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-gray-400">
        Applause is engagement only — it never affects wallet balances, payouts or settlement.
      </p>
    </div>
  );
}
