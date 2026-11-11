// Shared types for the WMPC Visitor Intelligence dashboard surfaces.
// Mirrors the response shapes of /api/v1/visitor-intelligence/* (see
// backend/src/services/visitorAnalytics.service.ts).

export interface OnlineSessionDto {
  id: number;
  user: string;
  accountId: number | null;
  role: string;
  country: string | null;
  device: string | null;
  browser: string | null;
  currentPage: string | null;
  pageKind: string;
  referrer: string | null;
  lastActivity: string;
  startedAt: string;
  status: 'online' | 'inactive';
}

export interface OnlineSnapshot {
  enabled: boolean;
  generatedAt: string;
  counts: {
    total: number;
    guests: number;
    customers: number;
    vendors: number;
    admins: number;
    byPageKind: Record<string, number>;
  };
  sessions: OnlineSessionDto[];
  adminSessionsVisible: boolean;
}

export interface MapCountry {
  iso2: string;
  name: string | null;
  active: number;
  todaySessions: number;
  todayVisitors: number;
  newVisitors: number;
  returningVisitors: number;
  registered: number;
  guests: number;
}

export interface LiveMapData {
  enabled: boolean;
  generatedAt: string;
  totals: {
    online: number;
    todaySessions: number;
    todayVisitors: number;
    newVisitors: number;
    returningVisitors: number;
    registered: number;
    guests: number;
  };
  countries: MapCountry[];
}

export interface AnalyticsSummary {
  visitorsToday: number;
  visitorsWeek: number;
  visitorsMonth: number;
  visitorsYear: number;
  pageViews: number;
  uniqueVisitors: number;
  newVisitors: number;
  returningVisitors: number;
  sessions: number;
  guests: number;
  registered: number;
  checkoutSessions: number;
  avgSessionDurationSeconds: number | null;
  bounceRate: number | null;
}

export interface AnalyticsTimeseriesPoint {
  day: string;
  visitors: number;
  sessions: number;
  pageViews: number;
  newVisitors: number;
  returningVisitors: number;
}

export interface AnalyticsBreakdownItem {
  key: string;
  label: string;
  count: number;
}

export interface VisitorAnalyticsPayload {
  range: { label: string; from: string; to: string };
  summary: AnalyticsSummary;
  windowSummary: { today: number; week: number; month: number; year: number };
  timeseries: AnalyticsTimeseriesPoint[];
  devices: AnalyticsBreakdownItem[];
  countries: AnalyticsBreakdownItem[];
  topPages: AnalyticsBreakdownItem[];
  topProducts: AnalyticsBreakdownItem[];
  topStores: AnalyticsBreakdownItem[];
  trafficSources: AnalyticsBreakdownItem[];
}

export interface TrafficSourcesPayload {
  range: { label: string; from: string; to: string };
  sources: Array<{ source: string; visits: number; percent: number }>;
  campaigns: Array<{ source: string; visits: number; percent: number }>;
  devices: AnalyticsBreakdownItem[];
  totalPageViews: number;
}

export interface VisitorReportRow {
  day: string;
  sessions: number;
  visitors: number;
  newVisitors: number;
  returningVisitors: number;
  guests: number;
  registered: number;
  pageViews: number;
  checkoutSessions: number;
}

export interface VisitorReportPayload {
  range: { label: string; from: string; to: string };
  rows: VisitorReportRow[];
  totals: Omit<VisitorReportRow, 'day'>;
}

export interface TrackingConfigPayload {
  tracking_enabled: boolean;
  live_map_enabled: boolean;
  online_monitoring_enabled: boolean;
  session_timeout_seconds: number;
  heartbeat_interval_seconds: number;
  retention_days: number;
  excluded_ip_hashes: string[];
  exclude_admin_traffic: boolean;
  consent_required: boolean;
  privacy_notice: string | null;
  export_role: 'ADMIN' | 'SUPER_ADMIN';
  scope: 'platform';
  updatedAt: string | null;
  updatedBy: number | null;
}

export interface RealtimePayload {
  generatedAt: string;
  onlineEnabled: boolean;
  mapEnabled: boolean;
  counts: OnlineSnapshot['counts'] | null;
  sessions: OnlineSessionDto[];
  countries: Array<{ iso2: string; active: number; todaySessions: number }>;
  todayVisitors: number;
}

export type RangeLabel =
  | 'today'
  | 'yesterday'
  | 'last_7'
  | 'last_30'
  | 'last_90'
  | 'this_year'
  | 'custom';

export interface RangeOption {
  id: RangeLabel;
  label: string;
}
