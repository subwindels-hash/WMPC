'use client';

import api from '@/lib/api';
import type {
  LiveMapData,
  OnlineSnapshot,
  RangeLabel,
  TrackingConfigPayload,
  TrafficSourcesPayload,
  VisitorAnalyticsPayload,
  VisitorReportPayload,
} from './types';

// Typed client for the WMPC Visitor Intelligence endpoints. Every call goes
// through the shared axios instance (Bearer token + tenant header attached by
// the interceptor), and every response is unwrapped from the API envelope.

function unwrap<T>(payload: { data?: { data?: T } }): T {
  const data = payload?.data?.data;
  if (data === undefined) throw new Error('Malformed Visitor Intelligence response');
  return data;
}

function rangeParams(range: RangeLabel, from?: string, to?: string): Record<string, string> {
  const params: Record<string, string> = { range };
  if (range === 'custom') {
    if (from) params.from = from;
    if (to) params.to = to;
  }
  return params;
}

export async function fetchOnline(): Promise<OnlineSnapshot> {
  return unwrap<OnlineSnapshot>(await api.get('/visitor-intelligence/online'));
}

export async function fetchLiveMap(): Promise<LiveMapData> {
  return unwrap<LiveMapData>(await api.get('/visitor-intelligence/map'));
}

export async function fetchAnalytics(range: RangeLabel, from?: string, to?: string): Promise<VisitorAnalyticsPayload> {
  return unwrap<VisitorAnalyticsPayload>(
    await api.get('/visitor-intelligence/analytics', { params: rangeParams(range, from, to) }),
  );
}

export async function fetchTrafficSources(range: RangeLabel, from?: string, to?: string): Promise<TrafficSourcesPayload> {
  return unwrap<TrafficSourcesPayload>(
    await api.get('/visitor-intelligence/traffic-sources', { params: rangeParams(range, from, to) }),
  );
}

export async function fetchReports(range: RangeLabel, from?: string, to?: string): Promise<VisitorReportPayload> {
  return unwrap<VisitorReportPayload>(
    await api.get('/visitor-intelligence/reports', { params: rangeParams(range, from, to) }),
  );
}

export async function fetchTrackingConfig(): Promise<TrackingConfigPayload> {
  return unwrap<TrackingConfigPayload>(await api.get('/visitor-intelligence/config'));
}

export async function saveTrackingConfig(
  patch: Partial<TrackingConfigPayload>,
): Promise<TrackingConfigPayload> {
  return unwrap<TrackingConfigPayload>(await api.put('/visitor-intelligence/config', patch));
}

/** Signed download URL for the CSV export (axios sets the Bearer header). */
export function reportsExportUrl(range: RangeLabel, from?: string, to?: string): string {
  const params = new URLSearchParams({ ...rangeParams(range, from, to), format: 'csv' });
  const base = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');
  return `${base}/visitor-intelligence/reports?${params.toString()}`;
}

export async function downloadReportCsv(range: RangeLabel, from?: string, to?: string): Promise<void> {
  const response = await api.get('/visitor-intelligence/reports', {
    params: { ...rangeParams(range, from, to), format: 'csv' },
    responseType: 'blob',
    headers: { Accept: 'text/csv' },
  });
  const blob = new Blob([response.data as BlobPart], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `wmpc-visitor-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
