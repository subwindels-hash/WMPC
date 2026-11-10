import { Prisma } from '@prisma/client';
import { withFreshTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import {
  classifyPath,
  expireStaleVisitorSessions,
  invalidateTrackingConfigCache,
  resolveTrackingConfig,
  rollupVisitorDaily,
  startOfDay,
  visitorPlatformContext,
  type TrackingConfig,
} from './visitorTracking.service.js';

// ============================================================
// WMPC — Visitor Intelligence · admin read surface.
//
// Who's Online, live visitor map, visitor analytics, traffic
// sources, visitor reports, tracking configuration and the
// Server-Sent-Events stream that keeps dashboards current
// without a refresh.
//
// Every read runs under an explicit SUPER_ADMIN platform
// context (module 17 analytics posture): the dashboards are a
// platform-wide surface, RBAC decides WHO gets here
// (requireRoles on the route), and the GUC decides WHAT is
// visible (all tenants, never another service's rows). No
// client-supplied tenant header can widen or narrow that.
//
// What these DTOs deliberately DO NOT contain: ip_hash,
// session_key, visitor_key, raw referrer URLs, emails, or any
// credential field. Detailed session access is audit-logged.
// ============================================================

export type CallerRole = 'ADMIN' | 'SUPER_ADMIN' | string;

const ADMIN_ROLES = new Set(['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']);

export function isSuperAdmin(role: CallerRole | undefined): boolean {
  return (role ?? '').toUpperCase() === 'SUPER_ADMIN';
}

export function isAdminRole(role: CallerRole | undefined): boolean {
  return ADMIN_ROLES.has((role ?? '').toUpperCase());
}

// ------------------------------------------------------------------
// Date ranges (UTC day boundaries — matches visitor_analytics_daily.day)
// ------------------------------------------------------------------

export type RangeLabel =
  | 'today'
  | 'yesterday'
  | 'last_7'
  | 'last_30'
  | 'last_90'
  | 'this_year'
  | 'custom';

export interface DateRange {
  label: RangeLabel | string;
  from: Date;
  to: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(value: string | undefined, fallback: Date): Date | null {
  if (!value) return null;
  const parsed = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

/** Resolve a dashboard date filter into an inclusive UTC range. */
export function resolveRange(
  label: RangeLabel | string = 'last_7',
  fromParam?: string,
  toParam?: string,
): DateRange {
  const now = new Date();
  const today = startOfDay(now);
  switch (label) {
    case 'today':
      return { label, from: today, to: now };
    case 'yesterday':
      return { label, from: new Date(today.getTime() - DAY_MS), to: new Date(today.getTime() - 1) };
    case 'last_7':
      return { label, from: new Date(today.getTime() - 6 * DAY_MS), to: now };
    case 'last_30':
      return { label, from: new Date(today.getTime() - 29 * DAY_MS), to: now };
    case 'last_90':
      return { label, from: new Date(today.getTime() - 89 * DAY_MS), to: now };
    case 'this_year':
      return { label, from: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)), to: now };
    case 'custom': {
      const from = parseDay(fromParam, today) ?? new Date(today.getTime() - 6 * DAY_MS);
      const to = parseDay(toParam, today) ?? today;
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
        throw createError(400, 'INVALID_RANGE', 'Custom range needs valid from/to dates (YYYY-MM-DD)');
      }
      if (from > to) throw createError(400, 'INVALID_RANGE', 'Custom range start must not be after its end');
      // Hard ceiling: two years of daily rows is the most the dashboard can
      // render; a wider filter is a mistake, not a request.
      const maxFrom = new Date(to.getTime() - 730 * DAY_MS);
      const boundedFrom = from < maxFrom ? maxFrom : from;
      return { label, from: boundedFrom, to: new Date(to.getTime() + DAY_MS - 1) };
    }
    default:
      throw createError(400, 'INVALID_RANGE', `Unknown date filter: ${String(label).slice(0, 40)}`);
  }
}

// ------------------------------------------------------------------
// Online snapshot (Who's Online)
// ------------------------------------------------------------------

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
  lastActivity: Date;
  startedAt: Date;
  status: 'online' | 'inactive';
}

export interface OnlineSnapshot {
  enabled: boolean;
  generatedAt: Date;
  counts: {
    total: number;
    guests: number;
    customers: number;
    vendors: number;
    admins: number;
    byPageKind: Record<string, number>;
  };
  sessions: OnlineSessionDto[];
  /** True when the caller may see administrator sessions (Super Admin only). */
  adminSessionsVisible: boolean;
}

interface SessionRow {
  id: number;
  user_id: number | null;
  role: string;
  country_iso2: string | null;
  device: string | null;
  browser: string | null;
  current_path: string | null;
  referrer: string | null;
  last_seen_at: Date;
  started_at: Date;
  status: string;
}

const ONLINE_SELECT = {
  id: true,
  user_id: true,
  role: true,
  country_iso2: true,
  device: true,
  browser: true,
  current_path: true,
  referrer: true,
  last_seen_at: true,
  started_at: true,
  status: true,
} satisfies Prisma.VisitorSessionSelect;

// Who's Online labels a session "Signed-in user" + the numeric account id —
// never the person's name. Admin monitoring must not become a directory of
// customer identities (privacy contract: no private customer data in
// analytics; spec: enumerated fields only).
function displayName(row: SessionRow): string {
  return row.user_id ? 'Signed-in user' : 'Guest';
}

function toOnlineDto(row: SessionRow, heartbeatSeconds: number, now: Date): OnlineSessionDto {
  const idleMs = now.getTime() - row.last_seen_at.getTime();
  return {
    id: row.id,
    user: displayName(row),
    accountId: row.user_id,
    role: row.role,
    country: row.country_iso2,
    device: row.device,
    browser: row.browser,
    currentPage: row.current_path,
    pageKind: classifyPath(row.current_path),
    referrer: row.referrer,
    lastActivity: row.last_seen_at,
    startedAt: row.started_at,
    status: idleMs <= heartbeatSeconds * 2 * 1000 ? 'online' : 'inactive',
  };
}

/**
 * Who's Online. Administrator sessions are visible to Super Admin only —
 * filtered server-side, never by trusting a client flag.
 */
export async function getOnlineSnapshot(callerRole?: CallerRole): Promise<OnlineSnapshot> {
  const config = await resolveTrackingConfig(null);
  const now = new Date();
  const generatedAt = now;

  if (!config.online_monitoring_enabled) {
    return {
      enabled: false,
      generatedAt,
      counts: { total: 0, guests: 0, customers: 0, vendors: 0, admins: 0, byPageKind: {} },
      sessions: [],
      adminSessionsVisible: isSuperAdmin(callerRole),
    };
  }

  // Lazy expiry: an abandoned tab must not sit in Who's Online until the
  // next sweep tick. Guarded updateMany — one indexed statement.
  await expireStaleVisitorSessions(config.session_timeout_seconds);

  const cutoff = new Date(now.getTime() - config.session_timeout_seconds * 1000);
  const superAdmin = isSuperAdmin(callerRole);

  const rows = await withFreshTenantContext(visitorPlatformContext('visitor.online'), async (db) =>
    db.visitorSession.findMany({
      where: { status: 'ONLINE', last_seen_at: { gte: cutoff } },
      orderBy: { last_seen_at: 'desc' },
      take: 250,
      select: ONLINE_SELECT,
    }),
  );

  const visible = superAdmin ? rows : rows.filter((row) => !isAdminRole(row.role));
  const sessions = visible.map((row) => toOnlineDto(row, config.heartbeat_interval_seconds, now));

  const counts = {
    total: sessions.length,
    guests: sessions.filter((s) => s.role === 'GUEST').length,
    customers: sessions.filter((s) => s.role === 'CUSTOMER').length,
    vendors: sessions.filter((s) => s.role === 'VENDOR').length,
    admins: superAdmin ? sessions.filter((s) => isAdminRole(s.role)).length : 0,
    byPageKind: {} as Record<string, number>,
  };
  for (const s of sessions) {
    counts.byPageKind[s.pageKind] = (counts.byPageKind[s.pageKind] ?? 0) + 1;
  }

  return { enabled: true, generatedAt, counts, sessions, adminSessionsVisible: superAdmin };
}

// ------------------------------------------------------------------
// Live visitor map
// ------------------------------------------------------------------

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
  generatedAt: Date;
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

/**
 * Live map data: who is online right now plus today's per-country
 * distribution. Approximate by construction — country-level Geo-IP only,
 * never coordinates.
 */
export async function getLiveMapData(callerRole?: CallerRole): Promise<LiveMapData> {
  const config = await resolveTrackingConfig(null);
  const generatedAt = new Date();
  if (!config.live_map_enabled) {
    return {
      enabled: false,
      generatedAt,
      totals: { online: 0, todaySessions: 0, todayVisitors: 0, newVisitors: 0, returningVisitors: 0, registered: 0, guests: 0 },
      countries: [],
    };
  }

  await expireStaleVisitorSessions(config.session_timeout_seconds);
  const onlineCutoff = new Date(generatedAt.getTime() - config.session_timeout_seconds * 1000);
  const todayStart = startOfDay(generatedAt);
  const superAdmin = isSuperAdmin(callerRole);

  const data = await withFreshTenantContext(visitorPlatformContext('visitor.map'), async (db) => {
    // Aggregate in the database and group by country only: both result sets
    // stay bounded by the country table no matter how much traffic arrives
    // (no per-session rows cross the wire).
    const onlineGroups = await db.visitorSession.groupBy({
      by: ['country_iso2', 'role'],
      where: { status: 'ONLINE', last_seen_at: { gte: onlineCutoff } },
      _count: { _all: true },
    });
    const todaySessionsByCountry = await db.visitorSession.groupBy({
      by: ['country_iso2'],
      where: { started_at: { gte: todayStart } },
      _count: { _all: true },
    });
    const todayNewByCountry = await db.visitorSession.groupBy({
      by: ['country_iso2'],
      where: { started_at: { gte: todayStart }, is_new_visitor: true },
      _count: { _all: true },
    });
    const todayRegisteredByCountry = await db.visitorSession.groupBy({
      by: ['country_iso2'],
      where: { started_at: { gte: todayStart }, user_id: { not: null } },
      _count: { _all: true },
    });
    // Distinct visitor keys per country today: the honest "visitors today"
    // number (a visitor who refreshes is still one visitor) — COUNT(DISTINCT)
    // computed by the database, output bounded by the country table.
    const distinctVisitors = await db.$queryRaw<Array<{ country_iso2: string | null; visitors: number }>>`
      SELECT "country_iso2", COUNT(DISTINCT "visitor_key")::int AS visitors
      FROM "visitor_sessions"
      WHERE "started_at" >= ${todayStart}
      GROUP BY "country_iso2"
    `;
    const countries = await db.country.findMany({ select: { iso2: true, name: true } });
    return { onlineGroups, todaySessionsByCountry, todayNewByCountry, todayRegisteredByCountry, distinctVisitors, countries };
  });

  const activeByCountry = new Map<string, number>();
  let online = 0;
  for (const g of data.onlineGroups) {
    if (!superAdmin && isAdminRole(g.role)) continue; // admins hidden from Admin view
    online += g._count._all;
    const iso = g.country_iso2 ?? '??';
    activeByCountry.set(iso, (activeByCountry.get(iso) ?? 0) + g._count._all);
  }

  const sessionsBy = new Map<string, number>();
  for (const g of data.todaySessionsByCountry) sessionsBy.set(g.country_iso2 ?? '??', g._count._all);
  const newBy = new Map<string, number>();
  for (const g of data.todayNewByCountry) newBy.set(g.country_iso2 ?? '??', g._count._all);
  const registeredBy = new Map<string, number>();
  for (const g of data.todayRegisteredByCountry) registeredBy.set(g.country_iso2 ?? '??', g._count._all);
  const visitorsBy = new Map<string, number>();
  for (const v of data.distinctVisitors) {
    visitorsBy.set(v.country_iso2 ?? '??', Number(v.visitors));
  }

  const nameByIso = new Map(data.countries.map((c) => [c.iso2, c.name]));
  const isoSet = new Set<string>([
    ...activeByCountry.keys(),
    ...sessionsBy.keys(),
    ...visitorsBy.keys(),
    ...newBy.keys(),
    ...registeredBy.keys(),
  ]);

  const countries: MapCountry[] = [...isoSet]
    .map((iso2) => {
      const todaySessions = sessionsBy.get(iso2) ?? 0;
      const registered = registeredBy.get(iso2) ?? 0;
      return {
        iso2,
        name: nameByIso.get(iso2) ?? null,
        active: activeByCountry.get(iso2) ?? 0,
        todaySessions,
        todayVisitors: visitorsBy.get(iso2) ?? 0,
        newVisitors: newBy.get(iso2) ?? 0,
        returningVisitors: Math.max(0, todaySessions - (newBy.get(iso2) ?? 0)),
        registered,
        guests: Math.max(0, todaySessions - registered),
      };
    })
    .sort((a, b) => b.active - a.active || b.todaySessions - a.todaySessions);

  const totals = {
    online,
    todaySessions: countries.reduce((sum, c) => sum + c.todaySessions, 0),
    todayVisitors: countries.reduce((sum, c) => sum + c.todayVisitors, 0),
    newVisitors: countries.reduce((sum, c) => sum + c.newVisitors, 0),
    returningVisitors: countries.reduce((sum, c) => sum + c.returningVisitors, 0),
    registered: countries.reduce((sum, c) => sum + c.registered, 0),
    guests: countries.reduce((sum, c) => sum + c.guests, 0),
  };

  return { enabled: true, generatedAt, totals, countries };
}

// ------------------------------------------------------------------
// Visitor analytics
// ------------------------------------------------------------------

interface DailyRow {
  day: Date;
  sessions: number;
  visitors: number;
  new_visitors: number;
  returning_visitors: number;
  guests: number;
  registered: number;
  page_views: number;
  checkout_sessions: number;
}

function sumDaily(rows: DailyRow[]) {
  return rows.reduce(
    (acc, row) => ({
      sessions: acc.sessions + row.sessions,
      visitors: acc.visitors + row.visitors,
      newVisitors: acc.newVisitors + row.new_visitors,
      returningVisitors: acc.returningVisitors + row.returning_visitors,
      guests: acc.guests + row.guests,
      registered: acc.registered + row.registered,
      pageViews: acc.pageViews + row.page_views,
      checkoutSessions: acc.checkoutSessions + row.checkout_sessions,
    }),
    { sessions: 0, visitors: 0, newVisitors: 0, returningVisitors: 0, guests: 0, registered: 0, pageViews: 0, checkoutSessions: 0 },
  );
}

/**
 * Keep today's rollup fresh when a dashboard asks for it — at most once per
 * minute, coalescing concurrent readers. Idempotent recompute, so a stale
 * row can only ever be replaced by the same numbers, never inflated.
 */
let lastFreshRollupAt = 0;
async function ensureFreshRollup(): Promise<void> {
  const now = Date.now();
  if (now - lastFreshRollupAt < 60_000) return;
  lastFreshRollupAt = now;
  try {
    const today = startOfDay(new Date());
    await rollupVisitorDaily(today);
    await rollupVisitorDaily(new Date(today.getTime() - DAY_MS));
  } catch (error) {
    console.warn('[visitor-intelligence] rollup refresh failed:', (error as Error).message);
  }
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
  range: { label: string; from: Date; to: Date };
  summary: AnalyticsSummary;
  windowSummary: { today: number; week: number; month: number; year: number };
  timeseries: AnalyticsTimeseriesPoint[];
  devices: AnalyticsBreakdownItem[];
  countries: AnalyticsBreakdownItem[];
  topPages: AnalyticsBreakdownItem[];
  topProducts: Array<{ key: string; label: string; count: number }>;
  topStores: Array<{ key: string; label: string; count: number }>;
  trafficSources: AnalyticsBreakdownItem[];
}

async function countDistinctVisitors(from: Date, to: Date): Promise<number> {
  return withFreshTenantContext(visitorPlatformContext('visitor.analytics'), async (db) => {
    const rows = await db.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(DISTINCT "visitor_key")::bigint AS count
      FROM "visitor_sessions"
      WHERE "started_at" >= ${from} AND "started_at" <= ${to}
    `;
    return Number(rows[0]?.count ?? 0);
  });
}

async function avgSessionDurationSeconds(from: Date, to: Date): Promise<number | null> {
  return withFreshTenantContext(visitorPlatformContext('visitor.analytics'), async (db) => {
    // Sampled: the most recent 2,000 ended sessions in range. Exact enough
    // for a dashboard KPI without pulling every session row ever recorded.
    const rows = await db.visitorSession.findMany({
      where: { ended_at: { not: null, gte: from, lte: to } },
      orderBy: { ended_at: 'desc' },
      take: 2000,
      select: { started_at: true, ended_at: true },
    });
    if (rows.length === 0) return null;
    const totalMs = rows.reduce((sum, row) => {
      const ended = row.ended_at as Date;
      return sum + Math.max(0, ended.getTime() - row.started_at.getTime());
    }, 0);
    return Math.round(totalMs / rows.length / 1000);
  });
}

async function bounceStats(from: Date, to: Date): Promise<{ rate: number | null }> {
  return withFreshTenantContext(visitorPlatformContext('visitor.analytics'), async (db) => {
    const [total, singlePage] = await Promise.all([
      db.visitorSession.count({ where: { started_at: { gte: from, lte: to } } }),
      db.visitorSession.count({ where: { started_at: { gte: from, lte: to }, page_views: { lte: 1 } } }),
    ]);
    if (total === 0) return { rate: null };
    return { rate: Math.round((singlePage / total) * 1000) / 10 };
  });
}

/**
 * The Visitor Analytics dashboard: KPI windows, growth series, device and
 * geographic splits, top pages/products/stores and traffic sources — all
 * derived from recorded rows, never a fabricated demo number.
 */
export async function getVisitorAnalytics(range: DateRange): Promise<VisitorAnalyticsPayload> {
  await ensureFreshRollup();

  const now = new Date();
  const today = startOfDay(now);
  const windowRanges = {
    today: { from: today, to: now },
    week: { from: new Date(today.getTime() - 6 * DAY_MS), to: now },
    month: { from: new Date(today.getTime() - 29 * DAY_MS), to: now },
    year: { from: new Date(Date.UTC(now.getUTCFullYear(), 0, 1)), to: now },
  };

  const data = await withFreshTenantContext(visitorPlatformContext('visitor.analytics'), async (db) => {
    const [rangeRows, todayRows, weekRows, monthRows, yearRows, devices, countries, topPages, topProductActs, topStoreActs, sources] =
      await Promise.all([
        db.visitorAnalyticsDaily.findMany({
          where: { day: { gte: startOfDay(range.from), lte: startOfDay(range.to) } },
          orderBy: { day: 'asc' },
        }),
        db.visitorAnalyticsDaily.findMany({ where: { day: { gte: startOfDay(windowRanges.today.from), lte: startOfDay(windowRanges.today.to) } } }),
        db.visitorAnalyticsDaily.findMany({ where: { day: { gte: startOfDay(windowRanges.week.from), lte: startOfDay(windowRanges.week.to) } } }),
        db.visitorAnalyticsDaily.findMany({ where: { day: { gte: startOfDay(windowRanges.month.from), lte: startOfDay(windowRanges.month.to) } } }),
        db.visitorAnalyticsDaily.findMany({ where: { day: { gte: startOfDay(windowRanges.year.from), lte: startOfDay(windowRanges.year.to) } } }),
        db.visitorSession.groupBy({
          by: ['device'],
          where: { started_at: { gte: range.from, lte: range.to } },
          _count: { _all: true },
          orderBy: { _count: { device: 'desc' } },
        }),
        db.visitorSession.groupBy({
          by: ['country_iso2'],
          where: { started_at: { gte: range.from, lte: range.to } },
          _count: { _all: true },
          orderBy: { _count: { country_iso2: 'desc' } },
          take: 15,
        }),
        db.visitorPageView.groupBy({
          by: ['path'],
          where: { created_at: { gte: range.from, lte: range.to } },
          _count: { _all: true },
          orderBy: { _count: { path: 'desc' } },
          take: 10,
        }),
        db.visitorActivity.groupBy({
          by: ['entity_id'],
          where: { activity_type: 'PRODUCT_VIEW', entity_id: { not: null }, created_at: { gte: range.from, lte: range.to } },
          _count: { _all: true },
          orderBy: { _count: { entity_id: 'desc' } },
          take: 10,
        }),
        db.visitorActivity.groupBy({
          by: ['entity_id'],
          where: { activity_type: 'STORE_VIEW', entity_id: { not: null }, created_at: { gte: range.from, lte: range.to } },
          _count: { _all: true },
          orderBy: { _count: { entity_id: 'desc' } },
          take: 10,
        }),
        db.visitorPageView.groupBy({
          by: ['referrer'],
          where: { created_at: { gte: range.from, lte: range.to } },
          _count: { _all: true },
          orderBy: { _count: { referrer: 'desc' } },
          take: 10,
        }),
      ]);

    // Product / store labels for the top-N activity groups.
    const productIds = topProductActs.map((row) => row.entity_id).filter((id): id is number => id != null);
    const storeIds = topStoreActs.map((row) => row.entity_id).filter((id): id is number => id != null);
    const [products, vendors] = await Promise.all([
      productIds.length
        ? db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true } })
        : Promise.resolve([]),
      storeIds.length
        ? db.vendorProfile.findMany({
            where: { user_id: { in: storeIds } },
            select: { user_id: true, business_name: true },
          })
        : Promise.resolve([]),
    ]);
    const countryNames = await db.country.findMany({ select: { iso2: true, name: true } });

    return {
      rangeRows,
      todayRows,
      weekRows,
      monthRows,
      yearRows,
      devices,
      countries,
      topPages,
      topProductActs,
      topStoreActs,
      sources,
      products,
      vendors,
      countryNames,
    };
  });

  const rangeTotals = sumDaily(data.rangeRows as DailyRow[]);
  const [uniqueVisitors, avgDuration, bounce] = await Promise.all([
    countDistinctVisitors(range.from, range.to),
    avgSessionDurationSeconds(range.from, range.to),
    bounceStats(range.from, range.to),
  ]);

  const productNameById = new Map(data.products.map((p) => [p.id, p.name]));
  const storeNameById = new Map(data.vendors.map((v) => [v.user_id, v.business_name]));
  const countryNameByIso = new Map(data.countryNames.map((c) => [c.iso2, c.name]));

  const timeseries: AnalyticsTimeseriesPoint[] = data.rangeRows.map((row) => ({
    day: row.day.toISOString().slice(0, 10),
    visitors: row.visitors,
    sessions: row.sessions,
    pageViews: row.page_views,
    newVisitors: row.new_visitors,
    returningVisitors: row.returning_visitors,
  }));

  const windows = {
    today: sumDaily(data.todayRows as DailyRow[]).visitors,
    week: sumDaily(data.weekRows as DailyRow[]).visitors,
    month: sumDaily(data.monthRows as DailyRow[]).visitors,
    year: sumDaily(data.yearRows as DailyRow[]).visitors,
  };

  const summary: AnalyticsSummary = {
    visitorsToday: windows.today,
    visitorsWeek: windows.week,
    visitorsMonth: windows.month,
    visitorsYear: windows.year,
    pageViews: rangeTotals.pageViews,
    uniqueVisitors,
    newVisitors: rangeTotals.newVisitors,
    returningVisitors: rangeTotals.returningVisitors,
    sessions: rangeTotals.sessions,
    guests: rangeTotals.guests,
    registered: rangeTotals.registered,
    checkoutSessions: rangeTotals.checkoutSessions,
    avgSessionDurationSeconds: avgDuration,
    bounceRate: bounce.rate,
  };

  return {
    range: { label: range.label, from: range.from, to: range.to },
    summary,
    windowSummary: windows,
    timeseries,
    devices: data.devices.map((row) => ({
      key: row.device ?? 'UNKNOWN',
      label: row.device ?? 'Unknown',
      count: row._count._all,
    })),
    countries: data.countries.map((row) => ({
      key: row.country_iso2 ?? '??',
      label: row.country_iso2 ? countryNameByIso.get(row.country_iso2) ?? row.country_iso2 : 'Unknown',
      count: row._count._all,
    })),
    topPages: data.topPages.map((row) => ({ key: row.path, label: row.path, count: row._count._all })),
    topProducts: data.topProductActs
      .filter((row) => row.entity_id != null)
      .map((row) => ({
        key: String(row.entity_id),
        label: productNameById.get(row.entity_id as number) ?? `Product #${row.entity_id}`,
        count: row._count._all,
      })),
    topStores: data.topStoreActs
      .filter((row) => row.entity_id != null)
      .map((row) => ({
        key: String(row.entity_id),
        label: storeNameById.get(row.entity_id as number) ?? `Store #${row.entity_id}`,
        count: row._count._all,
      })),
    trafficSources: data.sources.map((row) => ({
      key: row.referrer ?? 'direct',
      label: row.referrer ?? 'Direct / none',
      count: row._count._all,
    })),
  };
}

// ------------------------------------------------------------------
// Traffic sources
// ------------------------------------------------------------------

export interface TrafficSourcesPayload {
  range: { label: string; from: Date; to: Date };
  sources: Array<{ source: string; visits: number; percent: number }>;
  campaigns: Array<{ source: string; visits: number; percent: number }>;
  devices: AnalyticsBreakdownItem[];
  totalPageViews: number;
}

export async function getTrafficSources(range: DateRange): Promise<TrafficSourcesPayload> {
  await ensureFreshRollup();
  const data = await withFreshTenantContext(visitorPlatformContext('visitor.sources'), async (db) => {
    const [byReferrer, byCampaign, devices, total] = await Promise.all([
      db.visitorPageView.groupBy({
        by: ['referrer'],
        where: { created_at: { gte: range.from, lte: range.to } },
        _count: { _all: true },
        orderBy: { _count: { referrer: 'desc' } },
        take: 25,
      }),
      db.visitorSession.groupBy({
        by: ['utm_source'],
        where: { started_at: { gte: range.from, lte: range.to }, utm_source: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { utm_source: 'desc' } },
        take: 25,
      }),
      db.visitorSession.groupBy({
        by: ['device'],
        where: { started_at: { gte: range.from, lte: range.to } },
        _count: { _all: true },
      }),
      db.visitorPageView.count({ where: { created_at: { gte: range.from, lte: range.to } } }),
    ]);
    return { byReferrer, byCampaign, devices, total };
  });

  const toPercent = (count: number) => (data.total > 0 ? Math.round((count / data.total) * 1000) / 10 : 0);

  return {
    range: { label: range.label, from: range.from, to: range.to },
    sources: data.byReferrer.map((row) => ({
      source: row.referrer ?? 'Direct / none',
      visits: row._count._all,
      percent: toPercent(row._count._all),
    })),
    campaigns: data.byCampaign.map((row) => ({
      source: row.utm_source ?? 'unknown',
      visits: row._count._all,
      percent: toPercent(row._count._all),
    })),
    devices: data.devices.map((row) => ({
      key: row.device ?? 'UNKNOWN',
      label: row.device ?? 'Unknown',
      count: row._count._all,
    })),
    totalPageViews: data.total,
  };
}

// ------------------------------------------------------------------
// Visitor reports
// ------------------------------------------------------------------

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
  range: { label: string; from: Date; to: Date };
  rows: VisitorReportRow[];
  totals: Omit<VisitorReportRow, 'day'>;
}

function reportRow(row: DailyRow): VisitorReportRow {
  return {
    day: row.day.toISOString().slice(0, 10),
    sessions: row.sessions,
    visitors: row.visitors,
    newVisitors: row.new_visitors,
    returningVisitors: row.returning_visitors,
    guests: row.guests,
    registered: row.registered,
    pageViews: row.page_views,
    checkoutSessions: row.checkout_sessions,
  };
}

export async function getVisitorReports(range: DateRange): Promise<VisitorReportPayload> {
  await ensureFreshRollup();
  const rows = await withFreshTenantContext(visitorPlatformContext('visitor.reports'), async (db) =>
    db.visitorAnalyticsDaily.findMany({
      where: { day: { gte: startOfDay(range.from), lte: startOfDay(range.to) } },
      orderBy: { day: 'asc' },
    }),
  );
  const mapped = (rows as DailyRow[]).map(reportRow);
  const totals = mapped.reduce<VisitorReportRow>(
    (acc, row) => ({
      day: 'total',
      sessions: acc.sessions + row.sessions,
      visitors: acc.visitors + row.visitors,
      newVisitors: acc.newVisitors + row.newVisitors,
      returningVisitors: acc.returningVisitors + row.returningVisitors,
      guests: acc.guests + row.guests,
      registered: acc.registered + row.registered,
      pageViews: acc.pageViews + row.pageViews,
      checkoutSessions: acc.checkoutSessions + row.checkoutSessions,
    }),
    { day: 'total', sessions: 0, visitors: 0, newVisitors: 0, returningVisitors: 0, guests: 0, registered: 0, pageViews: 0, checkoutSessions: 0 },
  );
  const { day: _drop, ...totalsWithoutDay } = totals;
  return { range: { label: range.label, from: range.from, to: range.to }, rows: mapped, totals: totalsWithoutDay };
}

/** CSV rendering for the report export (RFC-4180 escaping). */
export function reportRowsToCsv(payload: VisitorReportPayload): string {
  const header = [
    'day', 'sessions', 'visitors', 'new_visitors', 'returning_visitors',
    'guests', 'registered', 'page_views', 'checkout_sessions',
  ];
  const escape = (value: string | number): string => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [header.join(',')];
  for (const row of payload.rows) {
    lines.push([
      row.day, row.sessions, row.visitors, row.newVisitors, row.returningVisitors,
      row.guests, row.registered, row.pageViews, row.checkoutSessions,
    ].map(escape).join(','));
  }
  const t = payload.totals;
  lines.push([
    'TOTAL', t.sessions, t.visitors, t.newVisitors, t.returningVisitors,
    t.guests, t.registered, t.pageViews, t.checkoutSessions,
  ].map(escape).join(','));
  return `${lines.join('\n')}\n`;
}

// ------------------------------------------------------------------
// Tracking configuration (Super Admin)
// ------------------------------------------------------------------

export interface TrackingConfigPayload extends TrackingConfig {
  scope: 'platform';
  updatedAt: Date | null;
  updatedBy: number | null;
}

export async function getTrackingConfigForAdmin(): Promise<TrackingConfigPayload> {
  const config = await resolveTrackingConfig(null);
  const row = await withFreshTenantContext(visitorPlatformContext('visitor.config'), async (db) =>
    db.visitorTrackingConfiguration.findUnique({ where: { scope_key: 'platform' } }),
  );
  return {
    ...config,
    scope: 'platform',
    updatedAt: row?.updated_at ?? null,
    updatedBy: row?.updated_by ?? null,
  };
}

/** Whitelisted, range-checked configuration patch. */
export interface TrackingConfigPatch {
  tracking_enabled?: boolean;
  live_map_enabled?: boolean;
  online_monitoring_enabled?: boolean;
  session_timeout_seconds?: number;
  heartbeat_interval_seconds?: number;
  retention_days?: number;
  excluded_ip_hashes?: string[];
  exclude_admin_traffic?: boolean;
  consent_required?: boolean;
  privacy_notice?: string | null;
  export_role?: 'ADMIN' | 'SUPER_ADMIN';
}

export async function updateTrackingConfig(
  patch: TrackingConfigPatch,
  actorId: number | null,
): Promise<TrackingConfigPayload> {
  const data: Record<string, unknown> = {};
  if (patch.tracking_enabled !== undefined) data.tracking_enabled = patch.tracking_enabled;
  if (patch.live_map_enabled !== undefined) data.live_map_enabled = patch.live_map_enabled;
  if (patch.online_monitoring_enabled !== undefined) data.online_monitoring_enabled = patch.online_monitoring_enabled;
  if (patch.session_timeout_seconds !== undefined) {
    data.session_timeout_seconds = clampInt(patch.session_timeout_seconds, 30, 3600);
  }
  if (patch.heartbeat_interval_seconds !== undefined) {
    data.heartbeat_interval_seconds = clampInt(patch.heartbeat_interval_seconds, 10, 300);
  }
  if (patch.retention_days !== undefined) data.retention_days = clampInt(patch.retention_days, 7, 730);
  if (patch.excluded_ip_hashes !== undefined) {
    const hashes = patch.excluded_ip_hashes
      .map((hash) => String(hash).trim().toLowerCase())
      .filter((hash) => /^[a-f0-9]{32}$/.test(hash)) // privacy hashes only — raw IPs never land here
      .slice(0, 500);
    data.excluded_ip_hashes = hashes;
  }
  if (patch.exclude_admin_traffic !== undefined) data.exclude_admin_traffic = patch.exclude_admin_traffic;
  if (patch.consent_required !== undefined) data.consent_required = patch.consent_required;
  if (patch.privacy_notice !== undefined) {
    data.privacy_notice = patch.privacy_notice == null ? null : String(patch.privacy_notice).slice(0, 4000);
  }
  if (patch.export_role !== undefined) {
    if (patch.export_role !== 'ADMIN' && patch.export_role !== 'SUPER_ADMIN') {
      throw createError(400, 'INVALID_CONFIG', 'export_role must be ADMIN or SUPER_ADMIN');
    }
    data.export_role = patch.export_role;
  }
  if (Object.keys(data).length === 0) {
    throw createError(400, 'INVALID_CONFIG', 'No recognisable configuration fields supplied');
  }

  data.updated_by = actorId;
  data.updated_at = new Date();

  await withFreshTenantContext(visitorPlatformContext('visitor.config.update'), async (db) => {
    const existing = await db.visitorTrackingConfiguration.findUnique({ where: { scope_key: 'platform' } });
    if (existing) {
      await db.visitorTrackingConfiguration.update({ where: { scope_key: 'platform' }, data });
    } else {
      await db.visitorTrackingConfiguration.create({
        data: { scope_key: 'platform', tenant_id: null, ...data } as Prisma.VisitorTrackingConfigurationUncheckedCreateInput,
      });
    }
  });

  invalidateTrackingConfigCache();

  // Audit: who changed the tracking switch, and what it became. Best-effort —
  // the audit write must never fail the mutation it records.
  await recordAdminAudit(
    actorId,
    'visitor_tracking_config.update',
    'visitor_tracking_configurations',
    null,
    { changed: Object.keys(data) },
  );

  return getTrackingConfigForAdmin();
}

function clampInt(value: number, min: number, max: number): number {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) throw createError(400, 'INVALID_CONFIG', 'Expected a number');
  return Math.min(max, Math.max(min, parsed));
}

/** Whether the caller may export detailed records (CSV download). */
export async function assertExportAllowed(callerRole: CallerRole): Promise<void> {
  const config = await resolveTrackingConfig(null);
  const required = config.export_role.toUpperCase();
  if (required === 'SUPER_ADMIN' && !isSuperAdmin(callerRole)) {
    throw createError(403, 'EXPORT_FORBIDDEN', 'Visitor report export is restricted to Super Admin');
  }
  if (!isAdminRole(callerRole)) {
    throw createError(403, 'FORBIDDEN', 'Administrator role required');
  }
}

// ------------------------------------------------------------------
// Real-time stream (Server-Sent Events)
// ------------------------------------------------------------------

export interface RealtimePayload {
  generatedAt: Date;
  onlineEnabled: boolean;
  mapEnabled: boolean;
  counts: OnlineSnapshot['counts'] | null;
  /** Compact session list for the live table (already admin-filtered). */
  sessions: OnlineSessionDto[];
  countries: Array<{ iso2: string; active: number; todaySessions: number }>;
  todayVisitors: number;
}

type RealtimeListener = (payload: RealtimePayload) => void;

/**
 * Subscribers are bucketed by role: an ADMIN stream must never carry the
 * administrator sessions a SUPER_ADMIN stream may show, so one payload is
 * built per distinct role per tick, never one shared payload.
 */
const realtimeListeners = new Map<string, Set<RealtimeListener>>();
let realtimeLoop: ReturnType<typeof setInterval> | null = null;
const REALTIME_INTERVAL_MS = 5_000;

async function buildRealtimePayload(role: CallerRole): Promise<RealtimePayload> {
  const [online, map] = await Promise.all([getOnlineSnapshot(role), getLiveMapData(role)]);
  return {
    generatedAt: new Date(),
    onlineEnabled: online.enabled,
    mapEnabled: map.enabled,
    counts: online.counts,
    sessions: online.sessions.slice(0, 50),
    countries: map.countries.slice(0, 60).map((c) => ({ iso2: c.iso2, active: c.active, todaySessions: c.todaySessions })),
    todayVisitors: map.totals.todayVisitors,
  };
}

/**
 * Subscribe an SSE response to the 5-second realtime loop. Returns an
 * unsubscribe function; the loop exists only while at least one dashboard
 * is connected, and every timer is unref'd so it cannot hold the process.
 */
export function subscribeRealtime(
  role: CallerRole,
  listener: RealtimeListener,
): { unsubscribe: () => void; snapshot: () => Promise<RealtimePayload> } {
  const roleKey = (role ?? '').toUpperCase() || 'ANONYMOUS';
  let bucket = realtimeListeners.get(roleKey);
  if (!bucket) {
    bucket = new Set<RealtimeListener>();
    realtimeListeners.set(roleKey, bucket);
  }
  bucket.add(listener);
  if (!realtimeLoop) {
    realtimeLoop = setInterval(() => {
      void (async () => {
        try {
          for (const [role, listeners] of realtimeListeners) {
            if (listeners.size === 0) continue;
            const payload = await buildRealtimePayload(role);
            for (const fn of listeners) {
              try {
                fn(payload);
              } catch {
                // A dead socket must not stop the loop for other subscribers.
                listeners.delete(fn);
              }
            }
          }
        } catch (error) {
          console.warn('[visitor-intelligence] realtime tick failed:', (error as Error).message);
        }
      })();
    }, REALTIME_INTERVAL_MS);
    realtimeLoop.unref?.();
  }
  return {
    unsubscribe: () => {
      const bucket = realtimeListeners.get(roleKey);
      bucket?.delete(listener);
      if (bucket && bucket.size === 0) realtimeListeners.delete(roleKey);
      if (realtimeListeners.size === 0 && realtimeLoop) {
        clearInterval(realtimeLoop);
        realtimeLoop = null;
      }
    },
    snapshot: () => buildRealtimePayload(role),
  };
}

/** Test hook: number of connected realtime subscribers. */
export function realtimeSubscriberCount(): number {
  let total = 0;
  for (const bucket of realtimeListeners.values()) total += bucket.size;
  return total;
}
