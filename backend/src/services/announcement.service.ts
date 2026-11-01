import { Prisma } from '@prisma/client';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';
import { withTenantId, withTenantContext, withFreshTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { assertFeatureEnabled } from './platformFeatureControl.service.js';
import { FEATURE_KEYS } from './platformFeatureControl.catalog.js';
import { authIdentityContext } from './auth.service.js';

// ------------------------------------------------------------------
// Module 51 (2026-08-12) — Announcements read posture.
// listAnnouncements + getActiveBar are PUBLIC mall surfaces
// (GET /announcements, GET /announcements/bar). analytics is an
// AUTH by-id console. getActiveBar moved off ambient
// getServiceContext (census 862 → 861). Constructed directly
// (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function announcementPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'announcement.public',
    requestId: undefined,
  };
}

export function announcementTenantContext(tenantId: number | null, userId: number | null = null): RequestContext {
  // The interaction-table WITH CHECK policies permit tenant-owned rows under
  // their tenant GUC; a NULL tenant_id does not compare equal to a NULL GUC in
  // SQL and therefore requires app_is_super_admin(). Keep that platform role
  // confined to a single impression/click/dismissal write, and derive the
  // tenant from the announcement or user record rather than request headers.
  return {
    tenantId,
    userId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'announcement.interaction',
    requestId: undefined,
  };
}

async function resolveAnnouncementTenant(announcementId: number) {
  const announcement = await withFreshTenantContext(announcementPlatformContext(), (dbtx) =>
    dbtx.announcement.findUnique({ where: { id: announcementId }, select: { id: true, tenant_id: true, dismissible: true, type: true, priority: true } }),
  );
  if (!announcement) throw createError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Announcement not found');
  return announcement;
}

async function resolveUserTenant(userId: number): Promise<number | null> {
  const user = await withFreshTenantContext(authIdentityContext(), (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  if (!user) throw createError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists');
  return user.tenant_id;
}

export const ANNOUNCEMENT_STATUSES = ['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED'] as const;
export const ANNOUNCEMENT_TYPES = ['PROMOTIONAL', 'INFORMATIONAL', 'EMERGENCY_SYSTEM', 'FEATURE_UPDATE', 'EVENT', 'VENDOR_PROMOTION'] as const;
export const ANNOUNCEMENT_PRIORITIES = ['CRITICAL_SYSTEM', 'SECURITY', 'IMPORTANT_PLATFORM', 'PROMOTIONAL', 'VENDOR_PROMOTION', 'GENERAL_INFORMATION'] as const;

export const PRIORITY_RANK: Record<string, number> = { CRITICAL_SYSTEM: 100, SECURITY: 90, IMPORTANT_PLATFORM: 70, PROMOTIONAL: 40, VENDOR_PROMOTION: 30, GENERAL_INFORMATION: 20 };
function json(value: unknown): Prisma.InputJsonValue { return JSON.parse(JSON.stringify(value ?? {})); }
function isPublicAnnouncement(row: { status: string; target_audience?: unknown; is_vendor_announcement?: boolean }): boolean {
  if (row.status !== 'ACTIVE' || row.is_vendor_announcement) return false;
  const audience = row.target_audience as Record<string, unknown> | null | undefined;
  return !audience || Object.keys(audience).length === 0 || audience.allUsers === true;
}

export function deriveStatus(input: { startAt?: Date | null; endAt?: Date | null; status?: string }, now = new Date()) {
  if (input.status === 'ARCHIVED') return 'ARCHIVED';
  if (input.status === 'PAUSED') return 'PAUSED';
  if (input.endAt && input.endAt <= now) return 'EXPIRED';
  if (input.startAt && input.startAt > now) return 'SCHEDULED';
  if (input.status === 'DRAFT') return 'DRAFT';
  return 'ACTIVE';
}
export function isCritical(type: string, priority: string) { return type === 'EMERGENCY_SYSTEM' || priority === 'CRITICAL_SYSTEM' || priority === 'SECURITY'; }
export function normalizeChannels(channels?: string[]) { const list = channels?.length ? channels : ['IN_APP']; return [...new Set(list.map(c => c.toUpperCase()))]; }
export function normalizeLocations(locations?: string[]) { const list = locations?.length ? locations : ['HOMEPAGE', 'MARKETPLACE']; return [...new Set(list.map(l => l.toUpperCase()))]; }
export function ctaDestination(a: { cta_destination?: string | null; internal_url?: string | null; external_url?: string | null }) { return a.cta_destination || a.internal_url || a.external_url || null; }

export async function resolveAudience(audience: Record<string, unknown> = {}): Promise<number[]> {
  // Audience resolution is a cross-tenant read. It needs its own explicit
  // platform transaction: dispatch already has a transaction, and nested
  // withTenantContext would otherwise reuse the caller's tenant GUC.
  return withFreshTenantContext(announcementPlatformContext(), async (dbtx) => {
    const where: Record<string, unknown> = { account_status: 'ACTIVE' };
    const roles: string[] = [];
    if (audience.allUsers) return dbtx.user.findMany({ where, select: { id: true }, take: 20000 }).then(r => r.map(x => x.id));
    if (audience.customers) roles.push('CUSTOMER');
    if (audience.vendors) roles.push('VENDOR');
    if (audience.admins) roles.push('ADMIN', 'SUPER_ADMIN');
    if (audience.role && typeof audience.role === 'string') roles.push(audience.role);
    if (roles.length) where.role = { name: { in: roles } };
    if (audience.verifiedVendors) where.vendor_profile = { is_verified: true };
    if (audience.newUsers) where.created_at = { gte: new Date(Date.now() - 30*24*60*60*1000) };
    if (audience.segmentId) {
      const segment = await dbtx.customerSegment.findUnique({ where: { id: Number(audience.segmentId) } });
      if (segment) where.OR = [{ customer_360_profile: { segments: { has: segment.name } } }];
    }
    return dbtx.user.findMany({ where, select: { id: true }, take: Number(audience.limit ?? 10000) }).then(r => r.map(x => x.id));
  });
}

async function audit(announcementId: number, actorId: number | undefined, action: string, before: unknown, after: unknown, ip?: string) {
  // Audit rows belong to the platform announcement catalog; nested admin
  // writes reuse their already-open platform transaction.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  await prisma.announcementAuditLog.create({ data: withTenantId({ announcement_id: announcementId, action, actor_id: actorId, before_data: before ? json(before) : Prisma.JsonNull, after_data: after ? json(after) : Prisma.JsonNull, ip_address: ip }) });
  await recordAdminAudit(actorId ?? null, `announcement_${action.toLowerCase()}`, 'announcement', announcementId, { before, after });
  });}

export async function createAnnouncement(actorId: number, input: Record<string, unknown>, isVendor = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_ANNOUNCEMENTS);
  if (isVendor) await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_VENDOR_ANNOUNCEMENTS);
  if (!input.title || !input.message) throw createError(400, 'INVALID_ANNOUNCEMENT', 'Title and message required');
  if (isVendor && !input.vendorId) throw createError(403, 'VENDOR_ANNOUNCEMENT_SCOPE', 'Vendor scope required');
  const startAt = input.startAt ? new Date(String(input.startAt)) : input.publish ? new Date() : null;
  const endAt = input.endAt ? new Date(String(input.endAt)) : null;
  if (startAt && endAt && endAt <= startAt) throw createError(400, 'INVALID_SCHEDULE', 'End after start');
  const type = String(input.type || (isVendor ? 'VENDOR_PROMOTION' : 'INFORMATIONAL'));
  const priority = String(input.priority || (isVendor ? 'VENDOR_PROMOTION' : 'GENERAL_INFORMATION'));
  const status = deriveStatus({ startAt, endAt, status: input.publish ? undefined : 'DRAFT' });
  const channels = normalizeChannels(input.channels as string[]);
  if (channels.includes('WHATSAPP')) await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_WHATSAPP_ANNOUNCEMENTS);
  if (channels.includes('EMAIL')) await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_EMAIL_ANNOUNCEMENTS);
  if (channels.includes('SMS')) await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_SMS_ANNOUNCEMENTS);
  if (channels.includes('PUSH')) await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_PUSH_ANNOUNCEMENTS);
  const row = await prisma.announcement.create({ data: withTenantId({ title: String(input.title), message: String(input.message), type: type as never, status: status as never, priority: priority as never, image_url: input.imageUrl as string, icon: input.icon as string, cta_text: input.ctaText as string, cta_destination: input.ctaDestination as string, internal_url: input.internalUrl as string, external_url: input.externalUrl as string, coupon_code: input.couponCode as string, campaign_id: input.campaignId as number, vendor_id: isVendor ? Number(input.vendorId) : input.vendorId as number, locations: normalizeLocations(input.locations as string[]), channels, target_audience: input.targetAudience ? json(input.targetAudience) : Prisma.JsonNull, language: String(input.language || 'en'), style: input.style ? json(input.style) : undefined, start_at: startAt, end_at: endAt, display_position: String(input.displayPosition || 'TOP'), rotation_seconds: input.rotationSeconds as number, max_shown: (input.maxShown as number) ?? 1, dismissible: input.dismissible === undefined ? !isCritical(type, priority) : Boolean(input.dismissible), is_vendor_announcement: isVendor, requires_moderation: isVendor, moderation_status: isVendor ? 'PENDING' : 'APPROVED', created_by: actorId, updated_by: actorId, published_at: status === 'ACTIVE' ? new Date() : null }) });
  await audit(row.id, actorId, 'CREATE', null, row);
  await appendRealtimeEvent(prisma, {
    eventType: 'announcement.created', entityType: 'announcement', entityId: row.id,
    roles: ['ADMIN', 'SUPER_ADMIN'], publicAudience: isPublicAnnouncement(row),
    payload: { version: row.updated_at.toISOString() },
  });
  scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: row.id, action: status === 'ACTIVE' || isPublicAnnouncement(row) ? 'UPSERT' : 'UNPUBLISH', tenantId: row.tenant_id ?? null });
  return row;
  });}

export async function updateAnnouncement(actorId: number, id: number, input: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.announcement.findUnique({ where: { id } }); if (!existing) throw createError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Not found');
  const data: Record<string, unknown> = { ...input, updated_by: actorId };
  if (input.startAt) data.start_at = new Date(String(input.startAt));
  if (input.endAt) data.end_at = new Date(String(input.endAt));
  if (input.channels) data.channels = normalizeChannels(input.channels as string[]);
  if (input.locations) data.locations = normalizeLocations(input.locations as string[]);
  if (input.targetAudience) data.target_audience = json(input.targetAudience);
  if (input.style) data.style = json(input.style);
  if (input.status) data.status = deriveStatus({ startAt: data.start_at as Date, endAt: data.end_at as Date, status: input.status as string });
  const row = await prisma.announcement.update({ where: { id }, data: data as never });
  await audit(id, actorId, 'UPDATE', existing, row);
  await appendRealtimeEvent(prisma, {
    eventType: 'announcement.updated', entityType: 'announcement', entityId: row.id,
    roles: ['ADMIN', 'SUPER_ADMIN'], publicAudience: isPublicAnnouncement(existing) || isPublicAnnouncement(row),
    payload: { version: row.updated_at.toISOString() },
  });
  // An edited announcement must change what customers are told immediately;
  // otherwise the index keeps serving the previous wording until the next sweep.
  scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: row.id, action: isPublicAnnouncement(row) ? 'UPSERT' : 'UNPUBLISH', tenantId: row.tenant_id ?? null });
  return row;
  });}
export async function setAnnouncementStatus(actorId: number, id: number, status: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
 const existing = await prisma.announcement.findUnique({ where: { id } }); if (!existing) throw createError(404, 'ANNOUNCEMENT_NOT_FOUND', 'Not found'); const row = await prisma.announcement.update({ where: { id }, data: { status: status as never, published_at: status === 'ACTIVE' ? new Date() : existing.published_at, updated_by: actorId } }); await audit(id, actorId, status, existing, row); await appendRealtimeEvent(prisma, { eventType: 'announcement.updated', entityType: 'announcement', entityId: row.id, roles: ['ADMIN', 'SUPER_ADMIN'], publicAudience: isPublicAnnouncement(existing) || isPublicAnnouncement(row), payload: { version: row.updated_at.toISOString() } }); scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: row.id, action: status === 'ACTIVE' || isPublicAnnouncement(row) ? 'UPSERT' : 'UNPUBLISH', tenantId: row.tenant_id ?? null }); return row;
  });}
export async function listAnnouncements(query: { status?: string; location?: string; vendorId?: number; type?: string; limit?: number } = {}) {
  // Module 51 — public announcement catalog (any tenant's row must show).
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.announcement.findMany({ where: { ...(query.status ? { status: query.status as never } : {}), ...(query.location ? { locations: { has: query.location } } : {}), ...(query.vendorId ? { vendor_id: query.vendorId } : {}), ...(query.type ? { type: query.type as never } : {}) }, orderBy: [{ priority: 'desc' }, { created_at: 'desc' }], take: query.limit ?? 100 });
  });
}
export async function getActiveBar(userId: number | undefined, location = 'HOMEPAGE', now = new Date()) {
  // Module 51 — public announcement bar (any tenant's ACTIVE bar must show).
  // Moved off ambient getServiceContext so FORCE does not empty the homepage.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  await assertFeatureEnabled(FEATURE_KEYS.COMMUNICATION_HUB_ANNOUNCEMENT_BAR);
  await prisma.announcement.updateMany({ where: { status: 'SCHEDULED', start_at: { lte: now } }, data: { status: 'ACTIVE', published_at: now } });
  await prisma.announcement.updateMany({ where: { status: { in: ['ACTIVE', 'SCHEDULED'] }, end_at: { lte: now } }, data: { status: 'EXPIRED' } });
  const dismissed = userId ? new Set((await prisma.announcementDismissal.findMany({ where: { user_id: userId }, select: { announcement_id: true } })).map(d => d.announcement_id)) : new Set<number>();
  const rows = await prisma.announcement.findMany({ where: { status: 'ACTIVE', locations: { has: location }, moderation_status: 'APPROVED' }, orderBy: [{ priority: 'desc' }, { created_at: 'desc' }], take: 20 });
  return rows.filter(r => !dismissed.has(r.id) || isCritical(r.type, r.priority) || !r.dismissible).sort((a,b)=>PRIORITY_RANK[b.priority]-PRIORITY_RANK[a.priority]).slice(0,5);
  });}
export async function recordImpression(id: number, userId: number | undefined, location?: string, anonymousId?: string) {
  // Attribute analytics to the announcement's owning tenant, not the optional
  // X-Tenant-ID header (public bar views commonly arrive without one).
  const announcement = await resolveAnnouncementTenant(id);
  return withTenantContext(announcementTenantContext(announcement.tenant_id, userId ?? null), async (dbtx) =>
    dbtx.announcementImpression.create({ data: withTenantId({ announcement_id: id, user_id: userId, location, anonymous_id: anonymousId }) }),
  );
}
/**
 * Campaign click (no announcement row). Seasonal homepage bars (Christmas §3)
 * are config-driven — their copy lives in the homepage config JSON, so there
 * is no announcement id. Attribute the click to the campaign key instead, so
 * config-driven bars are measurable next to DB-backed announcements.
 */
export async function recordCampaignClick(campaign: string, userId: number | undefined, destination?: string) {
  const tenantId = userId ? await resolveUserTenant(userId) : null;
  return withTenantContext(announcementTenantContext(tenantId, userId ?? null), async (dbtx) =>
    dbtx.announcementClick.create({
      data: withTenantId({ announcement_id: null, campaign: campaign.toUpperCase().slice(0, 60), user_id: userId, destination }),
    }),
  );
}

/** Click/CTR rollup for a config-driven campaign bar. */
export async function campaignAnalytics(campaign: string) {
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
    const key = campaign.toUpperCase().slice(0, 60);
    const [clicks, byDestination] = await Promise.all([
      dbtx.announcementClick.count({ where: { campaign: key } }),
      dbtx.announcementClick.groupBy({ by: ['destination'], where: { campaign: key }, _count: true }),
    ]);
    return { campaign: key, clicks, byDestination };
  });
}

export async function recordClick(id: number, userId: number | undefined, destination?: string) {
  const announcement = await resolveAnnouncementTenant(id);
  const row = await withTenantContext(announcementTenantContext(announcement.tenant_id, userId ?? null), async (dbtx) =>
    dbtx.announcementClick.create({ data: withTenantId({ announcement_id: id, user_id: userId, destination }) }),
  );
  if (userId) {
    const { notify } = await import('./notification.service.js');
    await notify(userId, { type: 'ANNOUNCEMENT', title: 'Announcement opened', body: destination, data: { announcementId: id, destination }, channels: ['IN_APP'] }).catch(() => undefined);
  }
  return row;
}

export async function dismissAnnouncement(id: number, userId: number) {
  const [announcement, tenantId] = await Promise.all([resolveAnnouncementTenant(id), resolveUserTenant(userId)]);
  if (!announcement.dismissible && isCritical(announcement.type, announcement.priority)) {
    throw createError(403, 'NOT_DISMISSIBLE', 'Critical announcements cannot be dismissed');
  }
  return withTenantContext(announcementTenantContext(tenantId, userId), async (dbtx) =>
    dbtx.announcementDismissal.upsert({
      where: { announcement_id_user_id: { announcement_id: id, user_id: userId } },
      update: {},
      create: withTenantId({ announcement_id: id, user_id: userId }),
    }),
  );
}
export async function dispatchAnnouncement(id: number, actorId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
 const a = await prisma.announcement.findUnique({ where: { id } }); if (!a) throw createError(404,'ANNOUNCEMENT_NOT_FOUND','Not found'); if (a.status !== 'ACTIVE') throw createError(409,'ANNOUNCEMENT_NOT_ACTIVE','Only active announcements'); const audience = (a.target_audience as Record<string,unknown>|null) ?? {}; const ids = await resolveAudience(audience); const { notify } = await import('./notification.service.js'); for (const userId of ids.slice(0, Number(audience.maxRecipients ?? 5000))) { for (const channel of a.channels) { const exists = await prisma.announcementNotification.findUnique({ where: { announcement_id_user_id_channel: { announcement_id: id, user_id: userId, channel } } }); if (exists) continue; await prisma.announcementNotification.create({ data: withTenantId({ announcement_id: id, user_id: userId, channel: channel.toLowerCase(), status: 'PENDING' }) }); try { await notify(userId, { type: a.type === 'EMERGENCY_SYSTEM' || a.priority === 'SECURITY' ? 'SECURITY' : 'ANNOUNCEMENT', title: a.title, body: a.message, channels: [channel as 'IN_APP'|'EMAIL'|'SMS'], data: { announcementId: id, cta: ctaDestination(a), couponCode: a.coupon_code, campaignId: a.campaign_id } }); await prisma.announcementNotification.updateMany({ where: { announcement_id: id, user_id: userId, channel: channel.toLowerCase() }, data: { status: 'SENT', sent_at: new Date() } }); } catch (e) { await prisma.announcementNotification.updateMany({ where: { announcement_id: id, user_id: userId, channel: channel.toLowerCase() }, data: { status: 'FAILED', failed_reason: (e as Error).message } }); } } }
  await audit(id, actorId ?? a.created_by ?? undefined, 'DISPATCH', null, { recipients: ids.length }); return { dispatched: ids.length };
  });}
export async function activateScheduled(now = new Date()) {
  // Scheduled catalog maintenance intentionally spans all announcement tenants.
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
 const rows = await prisma.announcement.findMany({ where: { status: 'SCHEDULED', start_at: { lte: now } }, select: { id: true } }); const expiring = await prisma.announcement.findMany({ where: { status: { in: ['ACTIVE','SCHEDULED'] }, end_at: { lte: now } }, select: { id: true } }); await prisma.announcement.updateMany({ where: { id: { in: rows.map(a=>a.id) } }, data: { status: 'ACTIVE', published_at: now } }); await prisma.announcement.updateMany({ where: { id: { in: expiring.map(a=>a.id) } }, data: { status: 'EXPIRED' } }); for (const r of rows) scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: r.id, action: 'UPSERT', tenantId: null }); for (const r of expiring) scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: r.id, action: 'UNPUBLISH', tenantId: null }); return { activated: rows.length };
  });}
export async function analytics(id: number) {
  // Module 51 — AUTH by-id announcement analytics (id is the credential).
  return withTenantContext(announcementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const [impressions, uniqueViewers, clicks, dismissals, delivery] = await Promise.all([prisma.announcementImpression.count({ where: { announcement_id: id } }), prisma.announcementImpression.findMany({ where: { announcement_id: id, user_id: { not: null } }, select: { user_id: true } }).then(r=>new Set(r.map(x=>x.user_id)).size), prisma.announcementClick.count({ where: { announcement_id: id } }), prisma.announcementDismissal.count({ where: { announcement_id: id } }), prisma.announcementNotification.groupBy({ by: ['channel','status'], where: { announcement_id: id }, _count: true, _max: { delivered_at: true } })]);
  return { impressions, uniqueViewers, clicks, ctr: impressions ? Math.round(clicks/impressions*10000)/100 : 0, dismissals, delivery, couponUsage: 0 };
  });
}
