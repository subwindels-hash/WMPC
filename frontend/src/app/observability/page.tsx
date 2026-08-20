'use client';
import ObservabilityDashboard from '@/components/observability/ObservabilityDashboard';

export default function Page() { return <main className="mx-auto max-w-7xl space-y-6 p-6"><div><h1 className="text-2xl font-bold">WMPC Production Observability</h1><p className="mt-1 text-sm text-gray-600">Private metrics, dashboards, alerting, dependency exporters and incident response.</p></div><ObservabilityDashboard/></main>; }
