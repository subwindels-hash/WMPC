import { NotificationChannel, Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { getServiceContext, withTenantContext, withTenantId } from '../config/database.js';
import * as campaigns from './campaign.service.js';

const prisma = new PrismaClient(prismaClientOptions());
const PREFIX = 'newsletter_';
const DESIGN_PREFIX = 'WMPC_NEWSLETTER_DESIGN:';

export type NewsletterBlock =
  | { type: 'hero'; heading: string; text?: string; imageUrl?: string }
  | { type: 'text'; heading?: string; text: string }
  | { type: 'image'; imageUrl: string; alt?: string }
  | { type: 'button'; label: string; url: string }
  | { type: 'divider' }
  | { type: 'footer'; text?: string };

export interface NewsletterDesign { name: string; subject: string; preheader?: string; description?: string; blocks: NewsletterBlock[]; }

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}
function safeUrl(value: string | undefined): string {
  if (!value) return '';
  if (value.startsWith('/') || /^https:\/\//i.test(value)) return escapeHtml(value);
  return '';
}
export function slugifyNewsletterName(name: string): string {
  return `${PREFIX}${name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 80)}`;
}
export function plainTextFromHtml(html: string): string {
  return html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/** Render a portable, responsive email using table layout and inline CSS. */
export function renderNewsletter(design: NewsletterDesign): string {
  const blocks = design.blocks.slice(0, 50).map(block => {
    if (block.type === 'hero') return `<tr><td style="padding:0 0 24px"><div style="background:#4c1d95;color:#fff;padding:36px 28px;text-align:center;border-radius:16px">${block.imageUrl && safeUrl(block.imageUrl) ? `<img src="${safeUrl(block.imageUrl)}" alt="" width="560" style="display:block;width:100%;max-height:280px;object-fit:cover;border-radius:12px;margin:0 auto 24px">` : ''}<h1 style="margin:0 0 12px;font:800 30px Arial,sans-serif">${escapeHtml(block.heading)}</h1><p style="margin:0;font:16px/1.6 Arial,sans-serif">${escapeHtml(block.text ?? '')}</p></div></td></tr>`;
    if (block.type === 'text') return `<tr><td style="padding:8px 24px 22px">${block.heading ? `<h2 style="margin:0 0 10px;color:#24143d;font:700 22px Arial,sans-serif">${escapeHtml(block.heading)}</h2>` : ''}<p style="margin:0;color:#475569;font:15px/1.7 Arial,sans-serif;white-space:pre-line">${escapeHtml(block.text)}</p></td></tr>`;
    if (block.type === 'image') return safeUrl(block.imageUrl) ? `<tr><td style="padding:8px 24px 22px"><img src="${safeUrl(block.imageUrl)}" alt="${escapeHtml(block.alt ?? '')}" width="552" style="display:block;width:100%;height:auto;border-radius:12px"></td></tr>` : '';
    if (block.type === 'button') return safeUrl(block.url) ? `<tr><td align="center" style="padding:8px 24px 28px"><a href="${safeUrl(block.url)}" style="display:inline-block;background:#5b21b6;color:#fff;text-decoration:none;font:700 15px Arial,sans-serif;padding:13px 24px;border-radius:9px">${escapeHtml(block.label)}</a></td></tr>` : '';
    if (block.type === 'divider') return '<tr><td style="padding:8px 24px 24px"><div style="height:1px;background:#e2e8f0"></div></td></tr>';
    return `<tr><td style="padding:24px;text-align:center;background:#f8fafc;color:#64748b;font:12px/1.6 Arial,sans-serif">${escapeHtml(block.text ?? 'You receive this because you subscribed to WMPC newsletters.')}<br><a href="{{unsubscribe_url}}" style="color:#5b21b6">Manage newsletter preferences</a></td></tr>`;
  }).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(design.subject)}</title></head><body style="margin:0;background:#f1f5f9;padding:24px 8px"><span style="display:none;max-height:0;overflow:hidden">${escapeHtml(design.preheader ?? '')}</span><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#fff;border-radius:18px;overflow:hidden"><tr><td style="padding:18px 24px;border-bottom:1px solid #ede9fe"><strong style="color:#4c1d95;font:800 18px Arial,sans-serif">WINDELS Marketplace Community</strong></td></tr>${blocks}</table></td></tr></table></body></html>`;
}

function encodeDesign(design: NewsletterDesign): string { return `${DESIGN_PREFIX}${JSON.stringify({ ...design, name: undefined, subject: undefined })}`; }
function decodeDesign(row: { name: string; subject: string; body: string; description: string | null }) {
  let metadata: Partial<NewsletterDesign> = {};
  if (row.description?.startsWith(DESIGN_PREFIX)) { try { metadata = JSON.parse(row.description.slice(DESIGN_PREFIX.length)); } catch { metadata = {}; } }
  return { ...row, design: { name: row.name.replace(PREFIX, ''), subject: row.subject, preheader: metadata.preheader ?? '', description: metadata.description ?? '', blocks: metadata.blocks ?? [] } };
}

export async function listTemplates() {
  return withTenantContext(getServiceContext('newsletter.service'), async db => (await db.emailTemplate.findMany({ where: { name: { startsWith: PREFIX } }, orderBy: { updated_at: 'desc' } })).map(decodeDesign));
}
export async function saveTemplate(adminId: number, design: NewsletterDesign, existingName?: string) {
  if (!design.name.trim() || !design.subject.trim() || !design.blocks.length) throw createError(400, 'INVALID_NEWSLETTER', 'Name, subject and at least one content block are required');
  const name = existingName || slugifyNewsletterName(design.name);
  if (!name.startsWith(PREFIX)) throw createError(400, 'INVALID_NEWSLETTER_NAME', 'Invalid newsletter template name');
  const html = renderNewsletter(design);
  return withTenantContext(getServiceContext('newsletter.service'), async db => db.emailTemplate.upsert({ where: { name }, update: { subject: design.subject.trim(), body: html, description: encodeDesign(design), updated_by: adminId }, create: withTenantId({ name, subject: design.subject.trim(), body: html, description: encodeDesign(design), updated_by: adminId }) }));
}
export async function deleteTemplate(name: string) {
  if (!name.startsWith(PREFIX)) throw createError(400, 'INVALID_NEWSLETTER_NAME', 'Invalid newsletter template name');
  return withTenantContext(getServiceContext('newsletter.service'), db => db.emailTemplate.delete({ where: { name } }));
}

export async function subscriptionStatus(userId: number) {
  return withTenantContext(getServiceContext('newsletter.service'), async db => {
    const preference = await db.notificationPreference.findUnique({ where: { user_id_channel: { user_id: userId, channel: 'EMAIL' } } });
    return { subscribed: preference?.email_enabled === true, updatedAt: preference?.updated_at ?? null };
  });
}
export async function setSubscription(userId: number, subscribed: boolean) {
  return withTenantContext(getServiceContext('newsletter.service'), async db => {
    const preference = await db.notificationPreference.upsert({ where: { user_id_channel: { user_id: userId, channel: 'EMAIL' } }, update: { email_enabled: subscribed }, create: withTenantId({ user_id: userId, channel: 'EMAIL' as NotificationChannel, email_enabled: subscribed, in_app_enabled: true, sms_enabled: false }) });
    return { subscribed: preference.email_enabled, updatedAt: preference.updated_at };
  });
}

function audienceWhere(audience: string): Prisma.UserWhereInput {
  const role = audience === 'CUSTOMERS' ? 'CUSTOMER' : audience === 'VENDORS' ? 'VENDOR' : undefined;
  return { account_status: 'ACTIVE', ...(role && { role: { name: role as never } }), notification_preferences: { some: { channel: 'EMAIL', email_enabled: true } } };
}
export async function subscriberSummary(audience = 'ALL') {
  return withTenantContext(getServiceContext('newsletter.service'), async db => {
    const where = audienceWhere(audience);
    const [total, users] = await Promise.all([db.user.count({ where }), db.user.findMany({ where, select: { id: true, email: true, first_name: true, last_name: true, role: { select: { name: true } } }, orderBy: { created_at: 'desc' }, take: 500 })]);
    return { audience, total, subscribers: users };
  });
}

export async function createNewsletterCampaign(adminId: number, input: { name: string; templateName: string; audience: 'ALL' | 'CUSTOMERS' | 'VENDORS'; scheduledAt?: Date }) {
  const template = await withTenantContext(getServiceContext('newsletter.service'), db => db.emailTemplate.findUnique({ where: { name: input.templateName } }));
  if (!template || !template.name.startsWith(PREFIX)) throw createError(404, 'NEWSLETTER_TEMPLATE_NOT_FOUND', 'Newsletter template not found');
  return campaigns.createCampaign(adminId, { name: input.name, segment: `SUBSCRIBED_${input.audience}`, channel: 'EMAIL', notificationType: 'PROMOTION', subject: template.subject, body: template.body, scheduledAt: input.scheduledAt });
}
export async function sendNewsletterCampaign(campaignId: number) { return campaigns.sendCampaign(campaignId); }
