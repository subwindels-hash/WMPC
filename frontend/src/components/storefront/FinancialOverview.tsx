'use client';

import { useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';

interface FinancialOverviewData {
  grossVolume: number;
  escrowHeld: number;
  escrowReleased: number;
  refunds: number;
  commissionsAccrued: number;
  commissionsPaid: number;
  netRevenue: number;
  orderCount: number;
  paidOrderCount: number;
  averageOrderValue: number;
  refundRate: number;
}

/**
 * Session 4 — Financial overview widget (Steps 34–35).
 * Loads from GET /admin/financial-overview (aggregates existing Order/Escrow/
 * Wallet/Commission models). Reused on the Admin and Super Admin dashboards.
 */
export default function FinancialOverview() {
  const [data, setData] = useState<FinancialOverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/financial-overview')
      .then((res) => setData(res.data?.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <Card title="Financial overview" subtitle="Last 30 days · point-in-time escrow & commission">
        <div className="h-32 rounded-lg bg-gray-100 animate-pulse" />
      </Card>
    );
  }

  if (!data) {
    return (
      <Card title="Financial overview" subtitle="Last 30 days">
        <p className="text-sm text-gray-500">Financial data unavailable.</p>
      </Card>
    );
  }

  const stats = [
    { label: 'Gross volume', value: formatNaira(data.grossVolume), icon: '💵' },
    { label: 'Net revenue', value: formatNaira(data.netRevenue), icon: '📈', hint: 'platform commission' },
    { label: 'Escrow held', value: formatNaira(data.escrowHeld), icon: '🔒' },
    { label: 'Escrow released', value: formatNaira(data.escrowReleased), icon: '✅' },
    { label: 'Commissions accrued', value: formatNaira(data.commissionsAccrued), icon: '🧾' },
    { label: 'Refunds', value: formatNaira(data.refunds), icon: '↩️', hint: `${(data.refundRate * 100).toFixed(1)}% rate` },
    { label: 'Avg order value', value: formatNaira(data.averageOrderValue), icon: '🧮' },
    { label: 'Paid orders', value: String(data.paidOrderCount), icon: '📦' },
  ];

  return (
    <Card title="Financial overview" subtitle="Last 30 days · point-in-time escrow & commission">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg border border-gray-100 p-3">
            <div className="flex items-center justify-between">
              <span className="text-lg">{s.icon}</span>
            </div>
            <p className="mt-1 text-lg font-bold text-gray-900">{s.value}</p>
            <p className="text-xs text-gray-500">{s.label}</p>
            {s.hint && <p className="text-[10px] text-gray-400">{s.hint}</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}
