import type { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import {
  getTenantContext,
  withFreshTenantContext,
  withTenantId,
  type RequestContext,
} from '../config/database.js';
import { ipPrivacyHash, isPrivateIp } from './geoIp.service.js';
import { lookupIpCountry } from '../localization/ipGeolocation.service.js';

// ============================================================
// WMPC — Visitor Intelligence · tracking write path (public).
//
// Registers and heartbeats visitor sessions, records landmark
// activity and page views, and keeps the daily rollup fresh.
//
// Write-posture rules (module 12 doctrine):
//   • platform rows (tenant_id NULL) are written under an explicit
//     SUPER_ADMIN context — the FORCE RLS WITH CHECK rejects a
//     NULL-tenant row under a NULL super-admin GUC;
//   • tenant rows are written under their own tenant context, so a
//     header cannot make one tenant's traffic land on another;
//   • heartbeats touch ONE row's `last_seen_at`, and a duplicate
//     heartbeat inside the dedupe window touches nothing at all.
//
// Privacy rules:
//   • the raw IP never reaches a model — only its truncated
//     SHA-256 privacy hash;
//   • geography is country-level only (no coordinates);
//   • the referrer is reduced to its host;
//   • `visitor_key` is stored hashed so a leaked row is not a
//     cross-system correlation token.
// ============================================================

export const DEFAULT_TRACKING_CONFIG = {
  tracking_enabled: true,
  live_map_enabled: true,
  online_monitoring_enabled: true,
  session_timeout_seconds: 300,
  heartbeat_interval_seconds: 30,
  retention_days: 180,
  excluded_ip_hashes: [] as string[],
  exclude_admin_traffic: false,
  consent_required: false,
  privacy_notice: null as string | null,
  export_role: 'SUPER_ADMIN',
};

export type TrackingConfig = typeof DEFAULT_TRACKING_CONFIG;

export type TrackActivity =
  | 'pageview'
  | 'heartbeat'
  | 'product_view'
  | 'store_view'
  | 'category_view'
  | 'service_view'
  | 'add_to_cart'
  | 'checkout'
  | 'search';

const LANDMARK_ACTIVITIES: Record<string, string> = {
  product_view: 'PRODUCT_VIEW',
  store_view: 'STORE_VIEW',
  category_view: 'CATEGORY_VIEW',
  service_view: 'SERVICE_VIEW',
  add_to_cart: 'ADD_TO_CART',
  checkout: 'CHECKOUT',
  search: 'SEARCH',
};

const KEY_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const PATH_MAX = 500;
const REFERRER_MAX = 250;

// ------------------------------------------------------------------
// Configuration (platform default, optional per-tenant override).
// Reads run under an explicit platform context so a tenant-GUC track
// request still honours a Super Admin "tracking disabled" switch, and
// are cached briefly so the hot path stays one indexed lookup at most.
// ------------------------------------------------------------------

interface ConfigCacheEntry {
  config: TrackingConfig;
  expiresAt: number;
}

const configCache = new Map<string, ConfigCacheEntry>();
const CONFIG_TTL_MS = 30_000;

/** Drop cached config — called by the Super Admin config writer. */
export function invalidateTrackingConfigCache(): void {
  configCache.clear();
}

function rowToConfig(row: {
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
  export_role: string;
}): TrackingConfig {
  return {
    tracking_enabled: row.tracking_enabled,
    live_map_enabled: row.live_map_enabled,
    online_monitoring_enabled: row.online_monitoring_enabled,
    session_timeout_seconds: row.session_timeout_seconds,
    heartbeat_interval_seconds: row.heartbeat_interval_seconds,
    retention_days: row.retention_days,
    excluded_ip_hashes: row.excluded_ip_hashes,
    exclude_admin_traffic: row.exclude_admin_traffic,
    consent_required: row.consent_required,
    privacy_notice: row.privacy_notice,
    export_role: row.export_role,
  };
}

export function visitorPlatformContext(serviceIdentity = 'visitor.track.config'): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity,
    requestId: undefined,
  };
}

/** Resolve the effective tracking configuration for a tenant scope. */
export async function resolveTrackingConfig(tenantId: number | null): Promise<TrackingConfig> {
  const scopeKey = tenantId == null ? 'platform' : `tenant:${tenantId}`;
  const cached = configCache.get(scopeKey);
  if (cached && cached.expiresAt > Date.now()) return cached.config;

  const config = await withFreshTenantContext(visitorPlatformContext(), async (db) => {
    const scoped = tenantId == null
      ? null
      : await db.visitorTrackingConfiguration.findUnique({ where: { scope_key: `tenant:${tenantId}` } });
    if (scoped) return rowToConfig(scoped);
    const platform = await db.visitorTrackingConfiguration.findUnique({ where: { scope_key: 'platform' } });
    return platform ? rowToConfig(platform) : DEFAULT_TRACKING_CONFIG;
  });

  configCache.set(scopeKey, { config, expiresAt: Date.now() + CONFIG_TTL_MS });
  return config;
}

// ------------------------------------------------------------------
// Input validation + derivation (pure — unit-tested offline)
// ------------------------------------------------------------------

export function isValidVisitorKey(value: unknown): value is string {
  return typeof value === 'string' && KEY_PATTERN.test(value);
}

/** Reduce a referrer to its host — never store a URL with a query string. */
export function referrerHost(referrer: string | undefined | null): string | null {
  if (!referrer) return null;
  const raw = referrer.trim();
  if (!raw || raw === 'null' || raw === 'undefined') return null;
  try {
    const url = new URL(raw.includes('://') ? raw : `https://${raw}`);
    return url.host.slice(0, REFERRER_MAX) || null;
  } catch {
    // Not a URL — keep nothing rather than junk that could carry tokens.
    return null;
  }
}

/** Extract a campaign source from a referrer/URL query string. */
export function utmSourceFrom(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    const source = url.searchParams.get('utm_source');
    return source ? source.slice(0, 100) : null;
  } catch {
    return null;
  }
}

export interface ParsedClient {
  device: 'DESKTOP' | 'TABLET' | 'MOBILE';
  browser: string | null;
  os: string | null;
}

/** Parse a User-Agent into coarse device/browser/OS labels. Server-side. */
export function parseUserAgent(userAgent: string | undefined | null): ParsedClient {
  const ua = (userAgent ?? '').slice(0, 512);
  const lower = ua.toLowerCase();
  let device: ParsedClient['device'] = 'DESKTOP';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(lower)) device = 'TABLET';
  else if (/mobi|iphone|ipod|android|blackberry|windows phone|opera mini/.test(lower)) device = 'MOBILE';

  let browser: string | null = null;
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('firefox/')) browser = 'Firefox';
  else if (lower.includes('chrome/')) browser = 'Chrome';
  else if (lower.includes('safari/') && lower.includes('version/')) browser = 'Safari';
  else if (lower.includes('bot') || lower.includes('crawler') || lower.includes('spider')) browser = 'Bot';

  let os: string | null = null;
  if (lower.includes('windows')) os = 'Windows';
  else if (lower.includes('android')) os = 'Android';
  else if (/iphone|ipad|ipod|ios/.test(lower)) os = 'iOS';
  else if (lower.includes('mac os') || lower.includes('macintosh')) os = 'macOS';
  else if (lower.includes('linux')) os = 'Linux';

  return { device, browser, os };
}

/**
 * Data minimisation (review finding VI-1): only the URL pathname is ever
 * persisted. Query strings and fragments can carry search terms, e-mail
 * addresses, identifiers or temporary tokens, so both are stripped at the
 * write boundary regardless of what a client submits — the tracker already
 * sends pathname-only, and this is the server-side enforcement. Campaign
 * attribution never rides on the path: it arrives via pageUrl/referrer and
 * only the approved utm_source value is kept (utmSourceFrom below).
 */
export function sanitizePath(raw: string | undefined | null): string {
  let path = (raw ?? '').trim() || '/';
  const hash = path.indexOf('#');
  if (hash >= 0) path = path.slice(0, hash);
  const query = path.indexOf('?');
  if (query >= 0) path = path.slice(0, query);
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.slice(0, PATH_MAX);
  return path || '/';
}

/**
 * Classify the page a visitor is on for the "what are people doing right
 * now" breakdown. Path-prefix based; unknown paths are 'page'.
 */
export function classifyPath(path: string | undefined | null): string {
  const p = (path ?? '').split('?')[0].toLowerCase();
  if (!p) return 'other';
  if (p === '/checkout' || p.startsWith('/checkout/')) return 'checkout';
  if (p.startsWith('/cart')) return 'cart';
  if (p.startsWith('/products/') || p === '/products' || p.startsWith('/product/')) return 'product';
  if (p.startsWith('/store/') || p.startsWith('/stores') || p === '/store') return 'store';
  if (p.startsWith('/categories') || p.startsWith('/category/')) return 'category';
  if (p.startsWith('/services') || p.startsWith('/professional-services')) return 'service';
  if (p.startsWith('/search')) return 'search';
  if (p.startsWith('/dashboard')) return 'dashboard';
  if (p.startsWith('/orders') || p.startsWith('/track-order')) return 'orders';
  return 'page';
}

/** Map a track activity to the visitor_activities label. */
export function activityLabel(activity: TrackActivity): string {
  return LANDMARK_ACTIVITIES[activity] ?? 'PAGE_VIEW';
}

// ------------------------------------------------------------------
// Write context
// ------------------------------------------------------------------

/**
 * Context for a tracking write. Tenant comes from the validated ambient
 * request context (X-Tenant-ID, resolved before authentication); platform
 * traffic (no tenant) is written as super-admin because the FORCE RLS
 * WITH CHECK rejects a NULL-tenant row under a NULL platform role.
 */
export function trackingWriteContext(tenantId: number | null, userId: number | null): RequestContext {
  return {
    tenantId,
    userId,
    platformRole: tenantId == null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'visitor.track.insert',
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// Public API
// ------------------------------------------------------------------

export interface TrackVisitorInput {
  sessionKey: string;
  visitorKey: string;
  path?: string;
  /** Full referrer as sent by the browser — reduced to its host. */
  referrer?: string;
  /** Full landing URL (may carry utm_* params) — only utm_source kept. */
  pageUrl?: string;
  /** CDN country header (cf-ipcountry / x-vercel-ip-country), if any. */
  countryHeader?: string | null;
  userAgent?: string;
  consent?: string;
  activity?: TrackActivity;
  entityType?: string;
  entityId?: number;
  ip?: string;
  userId?: number | null;
  roleName?: string | null;
}

export interface TrackVisitorResult {
  trackingEnabled: boolean;
  stored: boolean;
  consentRequired: boolean;
  reason?: 'disabled' | 'consent_required' | 'consent_denied' | 'excluded_ip' | 'admin_excluded' | 'invalid_key' | 'duplicate';
  heartbeatIntervalSeconds: number;
  sessionTimeoutSeconds: number;
  /** Configured privacy notice, surfaced so the consent banner shows the platform's own copy. */
  privacyNotice: string | null;
}

const ROLE_ADMIN = new Set(['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']);

/** Normalize a client consent flag against the configured requirement. */
export function resolveConsent(config: TrackingConfig, consent: string | undefined | null): string {
  const normalized = (consent ?? '').toLowerCase();
  if (normalized === 'granted' || normalized === 'denied') return normalized.toUpperCase();
  return config.consent_required ? 'REQUIRED' : 'NOT_REQUIRED';
}

/** `visitor_key` is stored hashed — see the module header. */
export function hashVisitorKey(visitorKey: string): string {
  return ipPrivacyHash(`visitor:${visitorKey}`);
}

const ISO2 = /^[A-Za-z]{2}$/;

/**
 * Register or heartbeat a visitor session.
 *
 * Semantics:
 *  • a NEW session_key creates one session row (the unique constraint
 *    makes concurrent duplicate creates safe — the loser retries as an
 *    update), so duplicate heartbeats never create duplicate visitors;
 *  • an existing session_key only refreshes `last_seen_at` (plus the
 *    current page when it changed) — heartbeats never create rows;
 *  • page views and landmark activity additionally record
 *    visitor_page_views / visitor_activities / visitor_locations and
 *    bump the daily rollup.
 */
export async function trackVisitor(input: TrackVisitorInput): Promise<TrackVisitorResult> {
  // Malformed keys are rejected BEFORE any database access: an
  // attacker-chosen key never reaches a query, a config read or a cache
  // lookup (session-manipulation guard, pinned by tests).
  if (!isValidVisitorKey(input.sessionKey) || !isValidVisitorKey(input.visitorKey)) {
    return {
      trackingEnabled: DEFAULT_TRACKING_CONFIG.tracking_enabled,
      stored: false,
      consentRequired: DEFAULT_TRACKING_CONFIG.consent_required,
      reason: 'invalid_key',
      heartbeatIntervalSeconds: DEFAULT_TRACKING_CONFIG.heartbeat_interval_seconds,
      sessionTimeoutSeconds: DEFAULT_TRACKING_CONFIG.session_timeout_seconds,
      privacyNotice: DEFAULT_TRACKING_CONFIG.privacy_notice,
    };
  }

  const ambient = getTenantContext();
  const tenantId = ambient?.tenantId ?? null;
  const config = await resolveTrackingConfig(tenantId);

  const base = {
    trackingEnabled: config.tracking_enabled,
    stored: false,
    consentRequired: config.consent_required,
    heartbeatIntervalSeconds: config.heartbeat_interval_seconds,
    sessionTimeoutSeconds: config.session_timeout_seconds,
    privacyNotice: config.privacy_notice,
  };

  if (!config.tracking_enabled) return { ...base, reason: 'disabled' };
  if (!isValidVisitorKey(input.sessionKey) || !isValidVisitorKey(input.visitorKey)) {
    return { ...base, reason: 'invalid_key' };
  }

  const ipHash = input.ip && !isPrivateIp(input.ip) ? ipPrivacyHash(input.ip) : null;
  if (ipHash && config.excluded_ip_hashes.includes(ipHash)) {
    return { ...base, reason: 'excluded_ip' };
  }

  const role = (input.roleName ?? 'GUEST').toUpperCase();
  if (config.exclude_admin_traffic && ROLE_ADMIN.has(role)) {
    return { ...base, reason: 'admin_excluded' };
  }

  const consent = resolveConsent(config, input.consent);
  if (consent === 'DENIED') return { ...base, reason: 'consent_denied' };
  if (config.consent_required && consent !== 'GRANTED') {
    // Consent is required and the browser has not granted it: record nothing.
    return { ...base, reason: 'consent_required' };
  }

  const parsed = parseUserAgent(input.userAgent);
  const path = sanitizePath(input.path);
  const referrer = referrerHost(input.referrer);
  const utmSource = utmSourceFrom(input.pageUrl ?? input.referrer);
  const activity = input.activity ?? 'pageview';
  const isHeartbeat = activity === 'heartbeat';

  // Approximate geography: country-level only. A CDN header wins only when
  // geoIp.service trusted it (GEOIP_TRUST_HEADERS gate + country-table
  // validation at the controller edge); otherwise the bounded provider chain
  // runs with a tight budget so a slow vendor cannot stall the endpoint.
  let country: { country: string | null; provider: string | null } = { country: null, provider: null };
  const header = (input.countryHeader ?? '').toUpperCase();
  if (ISO2.test(header)) {
    country = { country: header, provider: 'header' };
  } else if (input.ip && !isPrivateIp(input.ip)) {
    country = await lookupIpCountry(input.ip, { budgetMs: 600, timeoutMs: 300 });
  }

  const now = new Date();
  const writeTenant = tenantId;
  const ctx = trackingWriteContext(writeTenant, input.userId ?? null);

  const runWrite = () =>
    withFreshTenantContext(ctx, async (db) => {
    const existing = await db.visitorSession.findUnique({ where: { session_key: input.sessionKey } });

    if (!existing) {
      // New session: is this visitor_key known from an earlier session?
      const prior = await db.visitorSession.findFirst({
        where: { visitor_key: hashVisitorKey(input.visitorKey), NOT: { session_key: input.sessionKey } },
        select: { id: true },
      });
      const isNewVisitor = !prior;
      // A concurrent duplicate (same session_key — duplicate client retry,
      // StrictMode remount) raises P2002 here, which aborts this transaction;
      // the bounded retry below re-runs the write in a fresh transaction where
      // findUnique sees the winner's committed row and takes the update path.
      const created = await db.visitorSession.create({
        data: withTenantId({
          tenant_id: writeTenant,
          visitor_key: hashVisitorKey(input.visitorKey),
          session_key: input.sessionKey,
          user_id: input.userId ?? undefined,
          role,
          status: 'ONLINE',
          started_at: now,
          last_seen_at: now,
          is_new_visitor: isNewVisitor,
          country_iso2: country.country ?? undefined,
          geo_source: country.country ? (country.provider ?? 'geoip') : 'none',
          device: parsed.device,
          browser: parsed.browser,
          os: parsed.os,
          current_path: path,
          referrer,
          utm_source: utmSource,
          page_views: isHeartbeat ? 0 : 1,
          ip_hash: ipHash,
          consent,
        }),
      });
      await bumpDailyRollup(db, writeTenant, now, {
        session: true,
        visitor: true,
        newVisitor: isNewVisitor,
        returningVisitor: !isNewVisitor,
        guest: !input.userId,
        registered: Boolean(input.userId),
        pageViews: isHeartbeat ? 0 : 1,
      });
      await upsertLocation(db, writeTenant, created.id, created.visitor_key, country, now);
      if (!isHeartbeat) {
        await recordPageView(db, writeTenant, created, path, referrer, parsed.device, now);
      }
      return { row: created, created: true, pageViewRecorded: !isHeartbeat };
    }

    // Existing session. A duplicate heartbeat inside the dedupe window with
    // nothing new to report is a complete no-op: no row, no write.
    const dedupeWindowMs = Math.max(5_000, (config.heartbeat_interval_seconds * 1000) / 2);
    const seenRecently = now.getTime() - existing.last_seen_at.getTime() < dedupeWindowMs;
    const pathChanged = path !== existing.current_path;
    const authChanged = (existing.user_id ?? null) !== (input.userId ?? null);

    if (isHeartbeat && seenRecently && !pathChanged && !authChanged) {
      return { row: existing, created: false, pageViewRecorded: false };
    }

    const newPageView = pathChanged;
    const updated = await db.visitorSession.update({
      where: { id: existing.id },
      data: {
        last_seen_at: now,
        status: 'ONLINE',
        ended_at: null,
        role,
        current_path: path,
        referrer: referrer ?? undefined,
        utm_source: utmSource ?? undefined,
        device: parsed.device,
        browser: parsed.browser,
        os: parsed.os,
        country_iso2: country.country ?? undefined,
        geo_source: country.country ? (country.provider ?? 'geoip') : undefined,
        ip_hash: ipHash ?? undefined,
        user_id: input.userId ?? undefined,
        consent,
        ...(newPageView ? { page_views: { increment: 1 } } : {}),
      },
    });

    if (newPageView) {
      await bumpDailyRollup(db, writeTenant, now, { pageViews: 1 });
      await recordPageView(db, writeTenant, updated, path, referrer, parsed.device, now);
    }
    if (country.country) {
      await upsertLocation(db, writeTenant, updated.id, updated.visitor_key, country, now);
    }
    return { row: updated, created: false, pageViewRecorded: newPageView };
  });

  // Unique-key races (P2002 on session_key, (session,country) or day_key)
  // abort the PostgreSQL transaction, so the loser cannot recover inside it.
  // Retry the whole write in a fresh transaction instead — by then the
  // winner's row is committed, findUnique sees it and the write takes the
  // update path (the docstring's "loser retries as an update"). Bounded: a
  // P2002 on the final attempt surfaces as an error, never loops.
  let session: Awaited<ReturnType<typeof runWrite>> | null = null;
  for (let attempt = 1; attempt <= 3 && session === null; attempt++) {
    try {
      session = await runWrite();
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002' || attempt === 3) throw error;
    }
  }
  if (!session) throw new Error('visitor session write produced no result');
  const written = session; // const snapshot — narrowing survives the closures below

  // Landmark activity (product/store/category/service/cart/checkout/search)
  // is recorded after the session write — it is observability, and a
  // failure here must not fail the heartbeat that keeps the session alive.
  if (!isHeartbeat) {
    try {
      await withFreshTenantContext(ctx, async (db) => {
        await db.visitorActivity.create({
          data: withTenantId({
            tenant_id: writeTenant,
            session_id: written.row.id,
            visitor_key: written.row.visitor_key,
            user_id: input.userId ?? undefined,
            activity_type: activityLabel(activity),
            entity_type: input.entityType ?? undefined,
            entity_id: input.entityId ?? undefined,
            path,
          }),
        });
        if (activity === 'checkout') {
          await bumpDailyRollup(db, writeTenant, now, { checkoutSession: true });
        }
      });
    } catch (error) {
      console.warn('[visitor-intelligence] activity write failed:', (error as Error).message);
    }
  }

  return { ...base, stored: true };
}

type DbClient = PrismaClient | Prisma.TransactionClient;

async function upsertLocation(
  db: DbClient,
  tenantId: number | null,
  sessionId: number,
  visitorKey: string,
  country: { country: string | null; provider: string | null },
  now: Date,
): Promise<void> {
  if (!country.country) return;
  const existing = await db.visitorLocation.findUnique({
    where: { session_id_country_iso2: { session_id: sessionId, country_iso2: country.country } },
  });
  if (existing) {
    await db.visitorLocation.update({ where: { id: existing.id }, data: { last_seen_at: now } });
    return;
  }
  // A concurrent duplicate on (session_id, country_iso2) raises P2002, which
  // aborts the caller's transaction — propagate so the bounded write retry
  // re-runs fresh, where findUnique sees the winner's row and refreshes
  // last_seen_at instead of inserting.
  await db.visitorLocation.create({
    data: withTenantId({
      tenant_id: tenantId,
      session_id: sessionId,
      visitor_key: visitorKey,
      country_iso2: country.country,
      source: country.provider ?? 'geoip',
      first_seen_at: now,
      last_seen_at: now,
    }),
  });
}

async function recordPageView(
  db: DbClient,
  tenantId: number | null,
  session: { id: number; visitor_key: string; user_id: number | null },
  path: string,
  referrer: string | null,
  device: string,
  now: Date,
): Promise<void> {
  await db.visitorPageView.create({
    data: withTenantId({
      tenant_id: tenantId,
      session_id: session.id,
      visitor_key: session.visitor_key,
      user_id: session.user_id ?? undefined,
      path,
      referrer,
      device,
      created_at: now,
    }),
  });
}

interface RollupDelta {
  session?: boolean;
  visitor?: boolean;
  newVisitor?: boolean;
  returningVisitor?: boolean;
  guest?: boolean;
  registered?: boolean;
  pageViews?: number;
  checkoutSession?: boolean;
}

/**
 * Increment the daily rollup for `now`. Uses `day_key` as the upsert key so
 * platform rows (tenant_id NULL, distinct in a unique index) cannot stack.
 * Counters only — country/device/source splits are recomputed by the sweep
 * (see rollupVisitorDaily) rather than read-modify-written per request.
 */
export async function bumpDailyRollup(
  db: DbClient,
  tenantId: number | null,
  now: Date,
  delta: RollupDelta,
): Promise<void> {
  const day = startOfDay(now);
  const dayKey = `${tenantId ?? 'platform'}:${day.toISOString().slice(0, 10)}`;
  // `create` cannot take `{ increment }` operations (Prisma validates them
  // only on update paths) — build literal seed values alongside the increment
  // ops so the first row of the day and every later bump both work.
  const inc: Record<string, unknown> = {};
  const lit: Record<string, unknown> = {};
  const bump = (field: string, by: number) => {
    inc[field] = { increment: by };
    lit[field] = by;
  };
  if (delta.session) bump('sessions', 1);
  if (delta.visitor) bump('visitors', 1);
  if (delta.newVisitor) bump('new_visitors', 1);
  if (delta.returningVisitor) bump('returning_visitors', 1);
  if (delta.guest) bump('guests', 1);
  if (delta.registered) bump('registered', 1);
  if (delta.pageViews) bump('page_views', delta.pageViews);
  if (delta.checkoutSession) bump('checkout_sessions', 1);
  if (Object.keys(inc).length === 0) return;

  const existing = await db.visitorAnalyticsDaily.findUnique({ where: { day_key: dayKey } });
  if (existing) {
    await db.visitorAnalyticsDaily.update({ where: { day_key: dayKey }, data: inc });
    return;
  }
  // A concurrent create with the same day_key raises P2002, which aborts
  // this transaction — the unique constraint did its job. Propagate to the
  // caller's bounded write retry: the fresh transaction sees the winner's
  // committed row above and increments instead, so no counted event is lost.
  await db.visitorAnalyticsDaily.create({
    data: withTenantId({
      tenant_id: tenantId,
      day,
      day_key: dayKey,
      ...lit,
    }),
  });
}

export function startOfDay(now: Date): Date {
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/** Close a session explicitly (sendBeacon on unload — best effort). */
export async function endVisitorSession(sessionKey: string): Promise<{ ended: boolean }> {
  if (!isValidVisitorKey(sessionKey)) return { ended: false };
  const ctx = trackingWriteContext(null, null); // platform scope: may end any session
  return withFreshTenantContext(ctx, async (db) => {
    const existing = await db.visitorSession.findUnique({ where: { session_key: sessionKey } });
    if (!existing || existing.status === 'OFFLINE') return { ended: false };
    await db.visitorSession.update({
      where: { id: existing.id },
      data: { status: 'OFFLINE', ended_at: new Date() },
    });
    return { ended: true };
  });
}

/**
 * Mark sessions OFFLINE once they are past the inactivity timeout. Runs on a
 * sweep AND lazily before online reads, so an abandoned tab disappears from
 * Who's Online even if the browser never sent an unload beacon. Guarded
 * updateMany: idempotent, one statement, bounded by status+last_seen index.
 */
export async function expireStaleVisitorSessions(timeoutSeconds?: number): Promise<number> {
  const timeout = timeoutSeconds ?? DEFAULT_TRACKING_CONFIG.session_timeout_seconds;
  const cutoff = new Date(Date.now() - timeout * 1000);
  const ctx = trackingWriteContext(null, null);
  return withFreshTenantContext(ctx, async (db) => {
    const result = await db.visitorSession.updateMany({
      where: { status: { not: 'OFFLINE' }, last_seen_at: { lt: cutoff } },
      data: { status: 'OFFLINE', ended_at: new Date() },
    });
    return result.count;
  });
}

/**
 * Retention purge — deletes every visitor row older than the configured
 * retention window. Children are deleted first (by their own timestamps —
 * no id lists), then the sessions they hang off. The window is clamped to
 * 7–730 days so a bad config cannot erase today's data.
 */
export async function purgeExpiredVisitorData(retentionDays?: number): Promise<number> {
  const days = Math.min(730, Math.max(7, retentionDays ?? DEFAULT_TRACKING_CONFIG.retention_days));
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const ctx = trackingWriteContext(null, null);
  return withFreshTenantContext(ctx, async (db) => {
    // Batched deletes: a first run over a large backlog must not hold one
    // giant DELETE open against the live write path.
    const BATCH = 1_000;
    const deleteBatched = async (
      findIds: () => Promise<Array<{ id: number }>>,
      deleteIds: (ids: number[]) => Promise<{ count: number }>,
    ): Promise<number> => {
      let total = 0;
      for (;;) {
        const rows = await findIds();
        if (rows.length === 0) return total;
        total += (await deleteIds(rows.map((row) => row.id))).count;
        if (rows.length < BATCH) return total;
      }
    };

    await deleteBatched(
      () => db.visitorActivity.findMany({ where: { created_at: { lt: cutoff } }, select: { id: true }, take: BATCH }),
      (ids) => db.visitorActivity.deleteMany({ where: { id: { in: ids } } }),
    );
    await deleteBatched(
      () => db.visitorLocation.findMany({ where: { first_seen_at: { lt: cutoff } }, select: { id: true }, take: BATCH }),
      (ids) => db.visitorLocation.deleteMany({ where: { id: { in: ids } } }),
    );
    await deleteBatched(
      () => db.visitorPageView.findMany({ where: { created_at: { lt: cutoff } }, select: { id: true }, take: BATCH }),
      (ids) => db.visitorPageView.deleteMany({ where: { id: { in: ids } } }),
    );
    return deleteBatched(
      () => db.visitorSession.findMany({ where: { created_at: { lt: cutoff } }, select: { id: true }, take: BATCH }),
      (ids) => db.visitorSession.deleteMany({ where: { id: { in: ids } } }),
    );
  });
}

/**
 * Recompute one UTC day's rollup from the source tables (idempotent).
 * The sweep runs it for yesterday and today, so the counters self-heal if
 * a request-time increment was lost to a crash between statements, and the
 * country/device/source splits stay exact without per-request JSON writes.
 */
export async function rollupVisitorDaily(dayInput: Date): Promise<void> {
  const day = startOfDay(dayInput);
  const next = new Date(day.getTime() + 24 * 60 * 60 * 1000);
  const dayKey = `platform:${day.toISOString().slice(0, 10)}`;

  await withFreshTenantContext(visitorPlatformContext('visitor.rollup'), async (db) => {
    const sessions = await db.visitorSession.findMany({
      where: { started_at: { gte: day, lt: next } },
      select: {
        visitor_key: true,
        user_id: true,
        is_new_visitor: true,
        country_iso2: true,
        device: true,
        referrer: true,
        page_views: true,
        current_path: true,
      },
    });

    const visitorKeys = new Set<string>();
    const returningKeys = new Set<string>();
    const byCountry: Record<string, number> = {};
    const byDevice: Record<string, number> = {};
    const bySource: Record<string, number> = {};
    let newVisitors = 0;
    let guests = 0;
    let registered = 0;
    let pageViews = 0;
    let checkoutSessions = 0;

    for (const s of sessions) {
      visitorKeys.add(s.visitor_key);
      if (s.is_new_visitor) newVisitors += 1;
      else returningKeys.add(s.visitor_key);
      if (s.user_id == null) guests += 1;
      else registered += 1;
      pageViews += s.page_views;
      if (classifyPath(s.current_path) === 'checkout') checkoutSessions += 1;
      const c = s.country_iso2 ?? '??';
      byCountry[c] = (byCountry[c] ?? 0) + 1;
      const d = s.device ?? 'UNKNOWN';
      byDevice[d] = (byDevice[d] ?? 0) + 1;
      const r = s.referrer ?? 'direct';
      bySource[r] = (bySource[r] ?? 0) + 1;
    }

    const data = {
      day,
      sessions: sessions.length,
      visitors: visitorKeys.size,
      new_visitors: newVisitors,
      returning_visitors: returningKeys.size,
      guests,
      registered,
      page_views: pageViews,
      checkout_sessions: checkoutSessions,
      by_country: byCountry,
      by_device: byDevice,
      by_source: bySource,
    };

    const existing = await db.visitorAnalyticsDaily.findUnique({ where: { day_key: dayKey } });
    if (existing) {
      await db.visitorAnalyticsDaily.update({ where: { day_key: dayKey }, data });
      return;
    }
    try {
      await db.visitorAnalyticsDaily.create({
        data: withTenantId({ tenant_id: null, day_key: dayKey, ...data }),
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        await db.visitorAnalyticsDaily.update({ where: { day_key: dayKey }, data });
        return;
      }
      throw error;
    }
  });
}
