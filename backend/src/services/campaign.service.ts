import { PrismaClient, NotificationChannel, NotificationType } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 7 follow-up — Growth notification campaigns (Step 76)
// Lightweight precursor to the Session 15 Promotion & Marketing Engine.
// Resolves an audience segment to user ids and enqueues via the existing
// notification queue (notify()). Capped to protect the queue.
// ============================================================

/** Resolve an audience segment to user ids. Pure-ish (DB read). */
export async function resolveSegment(segment: string): Promise<number[]> {
  const where: Record<string, unknown> = { account_status: 'ACTIVE' };
  if (segment === 'ALL_CUSTOMERS') where.role = { name: 'CUSTOMER' };
  else if (segment === 'ALL_VENDORS') where.role = { name: 'VENDOR' };
  // ALL → no role filter
  const users = await prisma.user.findMany({ where, select: { id: true }, take: 5000 });
  return users.map((u) => u.id);
}

const MAX_RECIPIENTS_PER_SEND = 2000;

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
  }
) {
  if (!input.name.trim() || !input.subject.trim()) {
    throw createError(400, 'INVALID_INPUT', 'Name and subject are required');
  }
  return prisma.campaign.create({
    data: {
      name: input.name.trim(),
      segment: input.segment ?? 'ALL_CUSTOMERS',
      channel: input.channel ?? 'IN_APP',
      notification_type: input.notificationType ?? 'PROMOTION',
      subject: input.subject.trim(),
      body: input.body,
      scheduled_at: input.scheduledAt,
      created_by: creatorId,
      status: input.scheduledAt ? 'QUEUED' : 'DRAFT',
    },
  });
}

export async function listCampaigns() {
  return prisma.campaign.findMany({ orderBy: { created_at: 'desc' } });
}

/**
 * Send (or schedule) a campaign: resolve the segment and enqueue a notify()
 * job per recipient via the existing notification queue. Idempotent-ish:
 * re-sending a SENT campaign re-queues. Capped at MAX_RECIPIENTS_PER_SEND.
 */
export async function sendCampaign(campaignId: number) {
  const campaign = await prisma.campaign.findUnique({ where: { id: campaignId } });
  if (!campaign) throw createError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (campaign.status === 'SENDING' || campaign.status === 'SENT') {
    throw createError(409, 'CAMPAIGN_IN_FLIGHT', 'Campaign already sent or sending');
  }

  await prisma.campaign.update({ where: { id: campaignId }, data: { status: 'SENDING' } });

  try {
    const userIds = (await resolveSegment(campaign.segment)).slice(0, MAX_RECIPIENTS_PER_SEND);
    const { notify } = await import('./notification.service.js');
    const channel = campaign.channel as NotificationChannel;
    const type = campaign.notification_type as NotificationType;
    for (const userId of userIds) {
      // Best-effort enqueue; individual failures don't abort the campaign.
      await notify(userId, { type, title: campaign.subject, body: campaign.body ?? undefined, channels: [channel] }).catch(() => undefined);
    }
    return prisma.campaign.update({
      where: { id: campaignId },
      data: { status: 'SENT', sent_at: new Date(), sent_count: userIds.length },
    });
  } catch (err) {
    await prisma.campaign.update({ where: { id: campaignId }, data: { status: 'QUEUED' } });
    throw err;
  }
}
