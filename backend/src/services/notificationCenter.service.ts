import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { resolveAdminReadContext, resolveUserReadContext } from './admin.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 16 Step 152 — Unified Notification Center (Global Communication Hub v4.7 merge)
// Channels: in-app, push, email, SMS, WhatsApp, voice, web push, Slack, Teams, webhooks.
// Features: inbox, read status, delivery tracking, retry, scheduling, templates, user preferences, quiet hours, priority levels, AI optimization.
// Communication timeline per entity Customer/Vendor/Order/Ticket/Case/Workflow.
// ============================================================

export function isQuietHours(now: Date, quietHours: { start: string; end: string }): boolean {
  if (!quietHours.start || !quietHours.end) return false;
  const [sh, sm] = quietHours.start.split(':').map(Number);
  const [eh, em] = quietHours.end.split(':').map(Number);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;
  if (startMinutes <= endMinutes) return nowMinutes >= startMinutes && nowMinutes <= endMinutes;
  // Overnight quiet hours (e.g. 22:00-07:00)
  return nowMinutes >= startMinutes || nowMinutes <= endMinutes;
}

export function shouldDeliverPriority(userThreshold: string, notificationPriority: string): boolean {
  const levels: Record<string, number> = { LOW: 1, MEDIUM: 2, HIGH: 3, URGENT: 4 };
  const userLevel = levels[userThreshold] ?? 1;
  const notifLevel = levels[notificationPriority] ?? 1;
  return notifLevel >= userLevel;
}

export function optimalChannel(preferences: Array<{ channel: string; enabled: boolean }>, openRates: Record<string, number>): string {
  const enabled = preferences.filter(p => p.enabled);
  if (enabled.length === 0) return 'in_app';
  let best = enabled[0].channel;
  let bestRate = openRates[best] ?? 0;
  for (const p of enabled) {
    const rate = openRates[p.channel] ?? 0;
    if (rate > bestRate) { best = p.channel; bestRate = rate; }
  }
  return best;
}

export function deliveryRetryBackoff(attempt: number, baseMs = 1000): number {
  return Math.round(baseMs * Math.pow(2, attempt) + Math.random() * 500);
}

export async function createInboxEntry(userId: number, notificationId: number, priority = 'MEDIUM') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationInbox.upsert({
    where: { user_id_notification_id: { user_id: userId, notification_id: notificationId } },
    create: { user_id: userId, notification_id: notificationId, priority, is_read: false },
    update: { priority },
  });
  });}

export async function markRead(userId: number, notificationId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationInbox.update({ where: { user_id_notification_id: { user_id: userId, notification_id: notificationId } }, data: { is_read: true, read_at: new Date() } });
  });}

export async function listInbox(userId: number, unreadOnly = false) {
  return withTenantContext(await resolveUserReadContext(userId), async (tx) => {
    const rows=await tx.notificationInbox.findMany({where:{user_id:userId,...(unreadOnly?{is_read:false}:{})},orderBy:{created_at:'desc'},take:50});
    if(!rows.length)return rows;
    const messages=await tx.notification.findMany({where:{user_id:userId,channel:'IN_APP',id:{in:rows.map(r=>r.notification_id)}},select:{id:true,title:true,body:true,data:true,read_at:true}});
    const byId=new Map(messages.map(m=>[m.id,m]));
    return rows.map(row=>{
      const m=byId.get(row.notification_id);
      const workspace=(m?.data as {workspace?:string}|null)?.workspace;
      if(!m||!['myLicenses','sellerLicensing'].includes(workspace??''))return row;
      return {...row,title:m.title,message:m.body,is_read:row.is_read||!!m.read_at,workspace};
    }).filter(r=>!unreadOnly||!r.is_read);
  });
}

export async function recordDelivery(notificationId: number, channel: string, status = 'PENDING') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationDelivery.create({ data: withTenantId({ notification_id: notificationId, channel, status }) });
  });}

export async function updateDeliveryStatus(deliveryId: number, status: string, delivered = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationDelivery.update({ where: { id: deliveryId }, data: { status, delivered_at: delivered ? new Date() : undefined, last_attempt_at: new Date(), attempts: { increment: 1 } } });
  });}

export async function createTemplate(name: string, channel: string, subject: string | undefined, body: string, variables: string[] = []) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationTemplate.create({ data: withTenantId({ name, channel, subject, body, variables, is_active: true }) });
  });}

export async function listTemplates(channel?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.notificationTemplate.findMany({ where: channel ? { channel, is_active: true } : { is_active: true }, orderBy: { name: 'asc' } }),
  );
}

export async function upsertPreference(userId: number, channel: string, enabled: boolean, quietHours?: { start: string; end: string }, priorityThreshold = 'LOW') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationPreferenceEnhanced.upsert({
    where: { user_id_channel: { user_id: userId, channel } },
    create: { user_id: userId, channel, enabled, quiet_hours: quietHours as any, priority_threshold: priorityThreshold },
    update: { enabled, quiet_hours: quietHours as any, priority_threshold: priorityThreshold },
  });
  });}

export async function scheduleNotification(notificationId: number, scheduledAt: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationScheduling.create({ data: withTenantId({ notification_id: notificationId, scheduled_at: scheduledAt, status: 'PENDING' }) });
  });}

export async function getCommunicationTimeline(entityType: string, entityId: number) {
  const existing = await withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.communicationTimeline.findUnique({ where: { entity_type_entity_id: { entity_type: entityType, entity_id: entityId } } }),
  );
  return existing?.timeline ?? [];
}

export async function appendTimeline(entityType: string, entityId: number, entry: { channel: string; sender: string; receiver: string; message: string; status?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.communicationTimeline.findUnique({ where: { entity_type_entity_id: { entity_type: entityType, entity_id: entityId } } });
  const timeline = (existing?.timeline as Array<Record<string, unknown>>) ?? [];
  timeline.push({ ...entry, timestamp: new Date().toISOString() });
  if (existing) {
    return prisma.communicationTimeline.update({ where: { entity_type_entity_id: { entity_type: entityType, entity_id: entityId } }, data: { timeline: timeline.slice(-100) as any } });
  } else {
    // Session 36 — stamped create (FORCE RLS: an unstamped timeline write
    // aborted its caller's transaction, silently rolling back the order).
    return prisma.communicationTimeline.create({ data: withTenantId({ entity_type: entityType, entity_id: entityId, timeline: timeline as any }) });
  }
  });}

export async function aiOptimize(notificationId: number, predictedChannel?: string, optimalTime?: Date, openRate?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('notificationCenter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.notificationAiOptimization.create({ data: withTenantId({ notification_id: notificationId, channel: predictedChannel, optimal_time: optimalTime, open_rate_predicted: openRate }) });
  });}
