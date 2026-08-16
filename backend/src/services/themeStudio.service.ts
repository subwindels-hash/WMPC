import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 39 (2026-08-12) — App Store / Theme Studio read posture.
// listPackages is a PUBLIC/auth theme catalog (any tenant's active
// package must show). getBrandingFooterConfig reads platform_settings
// (platform-global, no tenant_id) and stays unwrapped.
// ------------------------------------------------------------------
export function themeStudioPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'themeStudio.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 17 Step 155 — Theme Studio & Experience Builder + Global Branding Footer (v4.8)
// ============================================================

export function validateThemeConfig(config: { primaryColor?: string; font?: string; layout?: string; darkMode?: boolean }): { ok: boolean; error?: string } {
  if (config.primaryColor && !/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(config.primaryColor)) return { ok:false, error:'Invalid primaryColor hex' };
  if (config.font && config.font.length<2) return { ok:false, error:'Font too short' };
  return { ok:true };
}

export function generateThemeCss(config: { primaryColor?: string; font?: string }): string {
  return `:root { --primary: ${config.primaryColor||'#000'}; --font: ${config.font||'Inter'} }`;
}

export function isValidThemeTemplate(type: string): boolean {
  return ['homepage','landing','storefront','checkout','product','category','dashboard','email','invoice','receipt','certificate'].includes(type);
}

export function footerYear(): number {
  return new Date().getFullYear(); // dynamic, never hardcoded in component
}

export function footerLayout(width: number): 'horizontal' | 'stacked' {
  return width < 768 ? 'stacked' : 'horizontal';
}

export function whiteLabelConfig(branding: { customDomain?: string; logos?: Record<string,string>; colors?: Record<string,string>; fonts?: Record<string,string>; icons?: Record<string,string>; splashScreens?: Record<string,string> }): { valid: boolean; missing: string[] } {
  const missing:string[]=[];
  if (!branding.logos) missing.push('logos');
  if (!branding.colors) missing.push('colors');
  return { valid: missing.length===0, missing };
}

export async function createPackage(input: { name: string; slug: string; description?: string; config?: Record<string, unknown>; themeId?: number; createdBy?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('themeStudio.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.themePackage.findUnique({ where:{ slug: input.slug } });
  if (existing) throw createError(409,'EXISTS','Slug exists');
  const validation = validateThemeConfig(input.config as any ?? {});
  if (!validation.ok) throw createError(400,'INVALID_CONFIG',validation.error!);
  return prisma.themePackage.create({ data: withTenantId({ name: input.name, slug: input.slug, description: input.description, config: input.config as any ?? {}, theme_id: input.themeId, created_by: input.createdBy }) });
  });}

export async function listPackages() {
  // Module 39 — public theme-package catalog.
  return withTenantContext(themeStudioPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.themePackage.findMany({ where:{ is_active:true }, orderBy:{ name:'asc' } });
  });
}

export async function createAsset(packageId: number, type: string, url: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('themeStudio.service'), async (dbtx) => {
  const prisma = dbtx;

  const validTypes=['css','js','image','font'];
  if (!validTypes.includes(type)) throw createError(400,'INVALID_TYPE',`Type must be ${validTypes.join(', ')}`);
  return prisma.themeAsset.create({ data: withTenantId({ package_id: packageId, type, url }) });
  });}

export async function createTemplate(packageId: number, templateType: string, name: string, blocks?: Array<Record<string, unknown>>, config?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('themeStudio.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!isValidThemeTemplate(templateType)) throw createError(400,'INVALID_TEMPLATE',`Template type must be homepage/landing/storefront/checkout/product/category/dashboard/email/invoice/receipt/certificate`);
  return prisma.themeTemplate.create({ data: withTenantId({ package_id: packageId, template_type: templateType, name, blocks: blocks as any ?? [], config: config as any ?? {} }) });
  });}

export async function getBrandingFooterConfig() {
  // Intentionally NOT wrapped in withTenantContext: platform_settings is
  // platform-global (no tenant_id) and is not under tenant_isolation RLS.
  const setting = await prisma.platformSetting.findUnique({ where:{ key:'global_branding_footer' } }).catch(()=>null);
  const defaultConfig = {
    left: "Proudly Powered by WIL.®",
    right: `© ${footerYear()} WINDELS GROUP`,
    year_dynamic: true,
    year: footerYear(),
    layout: "responsive",
    themes: ["light","dark","system"],
    exactWording: { left: "Proudly Powered by WIL.®", rightTemplate: "© {YEAR} WINDELS GROUP" }
  };
  if (!setting) return defaultConfig;
  const val = setting.value as any;
  // Ensure year is dynamic
  return { ...defaultConfig, ...val, year: footerYear(), right: `© ${footerYear()} WINDELS GROUP` };
}

export async function upsertBrandingFooterConfig(config: { left?: string; rightTemplate?: string; layout?: string; themes?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('themeStudio.service'), async (dbtx) => {
  const prisma = dbtx;

  const year = footerYear();
  const value = {
    left: config.left ?? "Proudly Powered by WIL.®",
    rightTemplate: config.rightTemplate ?? "© {YEAR} WINDELS GROUP",
    right: `© ${year} WINDELS GROUP`,
    year_dynamic: true,
    year,
    layout: config.layout ?? "responsive",
    themes: config.themes ?? ["light","dark","system"],
  };
  return prisma.platformSetting.upsert({
    where: { key:'global_branding_footer' },
    create: { key:'global_branding_footer', value: value as any, category:'branding' },
    update: { value: value as any },
  });
  });}
