import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 17 Step 156 — Marketplace Federation & Global Operations
// ============================================================

export const MARKETPLACE_TYPES = ['global','regional','country','brand','industry','franchise','government'] as const;
export const SHARED_SERVICES = ['auth','wallet','payments','ai','analytics','notifications','vendors','customers'] as const;
export const ISOLATED_SERVICES = ['catalogs','policies','taxes','pricing','branding','languages','compliance'] as const;

export function validateMarketplaceType(type: string): boolean {
  return (MARKETPLACE_TYPES as readonly string[]).includes(type);
}

export function sharedVsIsolated(services: string[]): { shared: string[]; isolated: string[] } {
  const shared = services.filter(s => (SHARED_SERVICES as readonly string[]).includes(s));
  const isolated = services.filter(s => (ISOLATED_SERVICES as readonly string[]).includes(s));
  return { shared, isolated };
}

export function globalControlCenter(marketplaces: Array<{ id:number; type:string; is_active:boolean }>): { total:number; active:number; byType:Record<string,number> } {
  const byType:Record<string,number>={};
  for (const m of marketplaces) byType[m.type]=(byType[m.type]??0)+1;
  return { total: marketplaces.length, active: marketplaces.filter(m=>m.is_active).length, byType };
}

export async function createMarketplace(input: { name:string; slug:string; type?:string; description?:string; settings?:Record<string,unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('marketplaceFederation.service'), async (dbtx) => {
  const prisma = dbtx;

  if (input.type && !validateMarketplaceType(input.type)) throw createError(400,'INVALID_TYPE',`Type must be ${MARKETPLACE_TYPES.join(', ')}`);
  const existing = await prisma.marketplace.findFirst({ where:{ OR:[{ slug:input.slug }, { name:input.name }] } });
  if (existing) throw createError(409,'EXISTS','Marketplace exists');
  return prisma.marketplace.create({ data: withTenantId({ name:input.name, slug:input.slug, type:input.type??'global', description:input.description, settings: input.settings as any ?? {} }) });
  });}

export async function listMarketplaces(type?:string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.marketplace.findMany({ where: type?{ type, is_active:true }:{ is_active:true }, orderBy:{ name:'asc' } }));
}

export async function addRegion(marketplaceId:number, regionCode:string, countryCode?:string, config?:Record<string,unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('marketplaceFederation.service'), async (dbtx) => {
  const prisma = dbtx;

  const mp = await prisma.marketplace.findUnique({ where:{ id:marketplaceId } });
  if (!mp) throw createError(404,'NOT_FOUND','Marketplace not found');
  return prisma.marketplaceRegion.create({ data: withTenantId({ marketplace_id:marketplaceId, region_code:regionCode, country_code:countryCode?.toUpperCase() as any, config: config as any ?? {} }) });
  });}

export async function setMarketplaceSetting(marketplaceId:number, key:string, value:Record<string,unknown>, category='general') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('marketplaceFederation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.marketplaceSetting.upsert({
    where: { marketplace_id_key: { marketplace_id:marketplaceId, key } },
    create: { marketplace_id:marketplaceId, key, value: value as any, category },
    update: { value: value as any, category },
  });
  });}

export async function federateMarketplaces(sourceId:number, targetIds:number[], sharedServices:string[]) {
  // Simulate federation by creating settings for shared services
  const results=[];
  for (const targetId of targetIds) {
    const setting = await setMarketplaceSetting(targetId, `federated_from_${sourceId}`, { shared_services: sharedServices, federated_at: new Date().toISOString() }, 'federation');
    results.push(setting);
  }
  return results;
}
