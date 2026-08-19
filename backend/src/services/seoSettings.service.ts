import { Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { getServiceContext, withTenantContext, withTenantId } from '../config/database.js';

export const SEO_SETTING_DEFAULTS = {
  site_name: 'WINDELS Marketplace Community',
  site_url: 'https://www.windelslife.com',
  default_title: 'WINDELS Marketplace Community — Shop. Sell. Succeed.',
  default_description: 'Discover trusted vendors, products, services and secure marketplace commerce on WINDELS Marketplace Community.',
  keywords: ['WINDELS', 'WMPC', 'marketplace', 'Nigeria', 'products', 'services', 'vendors'],
  og_image: 'https://www.windelslife.com/brand/windels-social-card.png',
  twitter_card: 'summary_large_image',
  robots_index: true,
  robots_follow: true,
} as const;

export type SeoSettingKey = keyof typeof SEO_SETTING_DEFAULTS;

export function validateSeoSetting(key: string, value: unknown): value is string | boolean | string[] {
  if (!(key in SEO_SETTING_DEFAULTS)) return false;
  if (key === 'robots_index' || key === 'robots_follow') return typeof value === 'boolean';
  if (key === 'keywords') return Array.isArray(value) && value.length <= 30 && value.every(item => typeof item === 'string' && item.length <= 80);
  if (typeof value !== 'string' || value.length > 500) return false;
  if ((key === 'site_url' || key === 'og_image') && !value.startsWith('https://')) return false;
  if (key === 'twitter_card' && !['summary', 'summary_large_image'].includes(value)) return false;
  return true;
}

export async function getSeoSettings() {
  return withTenantContext(getServiceContext('seoSettings.service'), async db => {
    const rows = await db.platformSetting.findMany({ where: { category: 'seo', key: { in: Object.keys(SEO_SETTING_DEFAULTS) } } });
    const result: Record<string, unknown> = { ...SEO_SETTING_DEFAULTS };
    for (const row of rows) result[row.key] = (row.value as { value?: unknown })?.value ?? row.value;
    return result;
  });
}

export async function updateSeoSetting(adminId: number, key: string, value: unknown) {
  if (!validateSeoSetting(key, value)) throw createError(400, 'INVALID_SEO_SETTING', `Invalid SEO setting: ${key}`);
  return withTenantContext(getServiceContext('seoSettings.service'), async db => {
    const previous = await db.platformSetting.findUnique({ where: { key } });
    const stored = { value } as Prisma.InputJsonValue;
    const saved = await db.platformSetting.upsert({ where: { key }, update: { value: stored, category: 'seo', updated_by: adminId }, create: { key, value: stored, category: 'seo', updated_by: adminId } });
    await db.auditLog.create({ data: withTenantId({ user_id: adminId, role: 'SUPER_ADMIN', action_type: 'seo_setting_update', entity_type: 'platform_setting', entity_id: saved.id, metadata: { key, previous: previous?.value ?? null, current: stored } }) });
    return saved;
  });
}
