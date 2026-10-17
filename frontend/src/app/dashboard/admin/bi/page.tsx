'use client';
import ExecutiveDashboard from '@/components/bi/ExecutiveDashboard';

export default function BiDashboardPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Business intelligence</h1>
      <p className="text-sm text-slate-600">Executive reporting, scheduled reports and commercial performance across the marketplace.</p>
      <ExecutiveDashboard />
    </div>
  );
}
