import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, NotificationChannel, NotificationType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { recordDelivery, updateDeliveryStatus } from './notificationCenter.service.js';
import { consentValid } from './consentPrivacy.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 33 (2026-08-12) — Coupons / Flash Sales / Promotions read posture.
// Campaign listing + analytics are ADMIN consoles (platform-wide).
// activateScheduledCampaigns stays unwrapped (batch loop that calls
// sendCampaign — same exclusion as sweepAbandonedCarts).
// ------------------------------------------------------------------
export function campaignPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'campaign.admin',
    requestId: undefined,
  };
}

// ============================================================
// Growth notification campaigns + Promotion Engine campaign dispatch.
// Resolves audience segments, respects user preferences, records
// delivery status, and supports scheduled activation/expiry.
// ============================================================

const MAX_RECIPIENTS_PER_SEND = 5000;

export async function resolveSegment(segment: string): Promise<number[]> {
  const where: Record<string, unknown> = { account_status: 'ACTIVE' };
  if (segment === 'ALL_CUSTOMERS') where.role = { name: 'CUSTOMER' };
  else if (segment === 'ALL_VENDORS') where.role = { name: 'VENDOR' };
  else if (segment === 'NEW_USERS') where.created_at = { gte: new Date(Date.now() - 30 * 86400000) };
  else if (segment === 'VERIFIED_VENDORS') where.vendor_profile = { is_verified: true };
  else if (segment.startsWith('SUBSCRIBED_')) {
    where.notification_preferences = { some: { channel: 'EMAIL', email_enabled: true } };
    if (segment === 'SUBSCRIBED_CUSTOMERS') where.role = { name: 'CUSTOMER' };
    if (segment === 'SUBSCRIBED_VENDORS') where.role = { name: 'VENDOR' };
  }
  return withTenantContext(getServiceContext('campaign.service'), async db => {
    const users = await db.user.findMany({ where, select: { id: true }, take: MAX_RECIPIENTS_PER_SEND });
    return users.map((u) => u.id);
  });
}

export async function createCampaign(
  creatorId: number,
  input: {
    name: string;
    segment?: string;
    channel?: NotificationChannel;
    notificationType?: NotificationType;
    subject: string;
    body?: string;
    scheduledAt?: Date;
    promotionId?: number;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('campaign.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!input.name.trim() || !input.subject.trim()) {
    throw createError(400, 'INVALID_INPUT', 'Name and subject are required');
  }
  return prisma.campaign.create({
    data: withTenantId({
      name: input.name.trim(),
      segment: input.segment ?? 'ALL_CUSTOMERS',
      channel: input.channel ?? 'IN_APP',
      notification_type: input.notificationType ?? 'PROMOTION',
      subject: input.subject.trim(),
      body: input.body,
      scheduled_at: input.scheduledAt,
      promotion_id: input.promotionId,
      created_by: creatorId,
      status: input.scheduledAt ? 'QUEUED' : 'DRAFT',
    }),
  });
  });}

export async function listCampaigns() {
  // Module 33 — admin campaign console is platform-wide.
  return withTenantContext(campaignPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.campaign.findMany({ orderBy: { created_at: 'desc' } });
  });
}

export type MarketingConsentState = 'granted' | 'revoked' | 'unset';

/** Notification types that constitute marketing rather than transactional mail. */
export const MARKETING_NOTIFICATION_TYPES = ['PROMOTION', 'AFFILIATE'] as const;

export function isMarketingNotification(type: string): boolean {
  return (MARKETING_NOTIFICATION_TYPES as readonly string[]).includes(type);
}

/**
 * Pure decision table for a single recipient. Kept separate from the queries
 * so the consent rules are testable without a database.
 *
 *  - an explicit preference of `false` always wins;
 *  - transactional mail keeps its historical defaults (IN_APP/EMAIL on);
 *  - marketing requires an explicit signal: a granted consent record or an
 *    explicitly enabled preference. `unset` means "no consent on file", which
 *    is not permission to send;
 *  - a REVOKED/EXPIRED marketing (or channel) consent overrides everything.
 */
export function marketingSendAllowed(input: {
  channel: string;
  marketing: boolean;
  preference: boolean | null;
  consent: MarketingConsentState;
}): boolean {
  if (input.preference === false) return false;
  if (!input.marketing) {
    if (input.preference === true) return true;
    return input.channel === 'IN_APP' || input.channel === 'EMAIL';
  }
  if (input.consent === 'revoked') return false;
  if (input.preference === true) return true;
  return input.consent === 'granted';
}

async function channelPreference(userId: number, channel: string): Promise<boolean | null> {
  return withTenantContext(getServiceContext('campaign.service'), async db => {
    const prefs = await db.notificationPreferenceEnhanced.findFirst({ where: { user_id: userId, channel } });
    if (prefs) return prefs.enabled;
    const legacy = await db.notificationPreference.findFirst({ where: { user_id: userId, channel: channel as NotificationChannel } });
    if (legacy) {
      if (channel === 'EMAIL') return legacy.email_enabled;
      if (channel === 'SMS') return legacy.sms_enabled;
      if (channel === 'IN_APP') return legacy.in_app_enabled;
    }
    return null;
  });
}

/**
 * Consent precedence: a `marketing` record covers every channel; a
 * channel-specific record (`email`/`sms`/`push`/`whatsapp`) is the fallback.
 * Withdrawn consent is final even if a stale preference row says enabled.
 */
export async function marketingConsentState(userId: number, channel: string): Promise<MarketingConsentState> {
  const consentType = channel.toLowerCase();
  return withTenantContext(getServiceContext('campaign.service'), async db => {
    const rows = await db.consentRecord.findMany({
      where: { user_id: userId, consent_type: { in: ['marketing', consentType] } },
      orderBy: { created_at: 'desc' },
    });
    const record = rows.find(r => r.consent_type === 'marketing') ?? rows.find(r => r.consent_type === consentType);
    if (!record) return 'unset';
    return consentValid(record) ? 'granted' : 'revoked';
  });
}

async function userAllowsChannel(userId: number, channel: string, marketing: boolean): Promise<boolean> {
  const preference = await channelPreference(userId, channel);
  const consent: MarketingConsentState = marketing ? await marketingConsentState(userId, channel) : 'unset';
  return marketingSendAllowed({ channel, marketing, preference, consent });
}

export async function sendCampaign(campaignId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('campaign.service'), async (dbtx) => {
  const prisma = dbtx;

  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw createError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (campaign.status === 'SENDING' || campaign.status === 'SENT') {
    throw createError(409, 'CAMPAIGN_IN_FLIGHT', 'Campaign already sent or sending');
  }

  await prisma.campaign.update({ where: { id: campaignId }, data: { status: 'SENDING' } });

  try {
    const userIds = await resolveSegment(campaign.segment);
    const { notify } = await import('./notification.service.js');
    const channel = campaign.channel;
    const marketing = isMarketingNotification(String(campaign.notification_type));
    const newsletterHtml = campaign.segment.startsWith('SUBSCRIBED_') ? campaign.body ?? undefined : undefined;
    const plainBody = newsletterHtml ? newsletterHtml.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : campaign.body ?? undefined;
    let sent = 0;
    let failed = 0;

    for (const userId of userIds) {
      try {
        const allowed = await userAllowsChannel(userId, channel, marketing);
        if (!allowed) continue;
        const notification = await notify(userId, {
          type: campaign.notification_type,
          title: campaign.subject,
          body: plainBody,
          channels: [campaign.channel],
          data: { campaignId, promotionId: campaign.promotion_id, ...(newsletterHtml && { newsletterHtml }) },
        });
        // Notification is enqueued through the existing queue; delivery status
        // is materialized by the worker/notification-center tables.
        sent++;
      } catch (error) {
        failed++;
        console.error('[campaign] recipient failed:', (error as Error).message);
      }
    }

    return prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'SENT', sent_at: new Date(), sent_count: sent },
    });
  } catch (err) {
    await prisma.campaign.update({ where: { id: campaignId }, data: { status: 'QUEUED' } });
    throw err;
  }
  });}

export async function activateScheduledCampaigns(now = new Date()) {
  // Intentionally NOT wrapped in withTenantContext: batch loop that
  // calls sendCampaign (each send is its own adopted writer tx). Same
  // exclusion as sweepAbandonedCarts.
  const due = await prisma.campaign.findMany({
    where: { status: 'QUEUED', scheduled_at: { lte: now } },
    select: { id: true },
  });
  const results = [];
  for (const row of due) {
    try {
      results.push(await sendCampaign(row.id));
    } catch (error) {
      console.error('[campaign] scheduled send failed:', (error as Error).message);
    }
  }
  return { activated: due.length, sent: results.length };
}

export async function campaignAnalytics(campaignId: number) {
  // Module 33 — admin campaign analytics is platform-wide.
  return withTenantContext(campaignPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw createError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  const deliveries = await prisma.notificationDelivery.groupBy({
    by: ['channel', 'status'],
    where: { notification_id: { in: await prisma.notification.findMany({ where: { data: { path: ['campaignId'], equals: campaignId } }, select: { id: true } }).then(rows => rows.map(r => r.id)) } },
    _count: true,
  });
  return {
    campaignId,
    status: campaign.status,
    sentCount: campaign.sent_count,
    deliveries,
  };
  });
}
