'use client';

// Isolated recharts surface.
//
// recharts is the single largest client dependency on the admin/vendor
// dashboards (~330 kB uncompressed in one chunk). Importing it directly from a
// route module made every visitor of /dashboard/admin, /dashboard/admin/reports
// and /vendor/analytics download and parse it even when no chart was on
// screen. This module is loaded through next/dynamic by those routes, so the
// charting library only arrives when a chart is actually rendered.
//
// Rendering is identical to the previous inline chart: same gradient, axes,
// tooltip formatting and geometry.
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export interface RevenuePoint {
  day: string;
  value: number;
}

export default function RevenueAreaChart({
  series,
  formatValue,
}: {
  series: RevenuePoint[];
  formatValue: (value: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={series}>
        <defs>
          <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#e67817" stopOpacity={0.4} />
            <stop offset="95%" stopColor="#e67817" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis dataKey="day" tick={{ fontSize: 10 }} tickFormatter={(d) => String(d).slice(5)} />
        <YAxis tick={{ fontSize: 10 }} width={60} tickFormatter={(v) => `${Number(v) / 1000}k`} />
        <Tooltip
          formatter={(value) => formatValue(Number(value))}
          labelFormatter={(l) => String(l)}
        />
        <Area type="monotone" dataKey="value" stroke="#e67817" fill="url(#rev)" strokeWidth={2} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
