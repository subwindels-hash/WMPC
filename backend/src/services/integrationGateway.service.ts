
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
const prisma = new PrismaClient(prismaClientOptions());
// Step 170 Integration Gateway & Operational Governance
export function apiGatewayRouting(endpoint: string, targetService: string, config: { rate_limit?: number; auth?: string; cors?: string }): { route: string; target: string; protected: boolean } {
  return { route: endpoint, target: targetService, protected: !!config.auth };
}
export function lifecycleStage(version: string, stage: string): { isProduction: boolean; isDeprecated: boolean } {
  return { isProduction: stage==='production', isDeprecated: stage==='deprecated' };
}
export function marketplacePricing(model: string, price?: number): { free: boolean; paid: boolean; usageBased: boolean } {
  return { free: model==='free', paid: model==='paid' || model==='freemium', usageBased: model==='usage_based' };
}
export function cryptoAgility(algorithm: string, type: string, status: string): { shouldMigrate: boolean; isPostQuantum: boolean } {
  return { shouldMigrate: status==='DEPRECATED' || type==='classic' && algorithm.includes('RSA'), isPostQuantum: type==='post_quantum' };
}
export function adrStatus(status: string): { isAccepted: boolean; isDeprecated: boolean } {
  return { isAccepted: status==='ACCEPTED', isDeprecated: status==='DEPRECATED' || status==='SUPERSEDED' };
}
export function sdlChecklist(phase: string): { phase: string; checklist: string[] } {
  const map: Record<string,string[]> = {
    requirements: ['threat modeling','security requirements','compliance check'],
    design: ['secure design review','attack surface analysis','crypto review'],
    coding: ['static analysis','dependency check','code review'],
    testing: ['penetration test','vulnerability scan','fuzzing'],
    deployment: ['secrets management','hardening','monitoring']
  };
  return { phase, checklist: map[phase]??[] };
}
export async function createApiGateway(name: string, endpoint: string, targetService: string, config?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('integrationGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiGateway.create({ data: withTenantId({ name, endpoint, target_service: targetService, config: config as any ?? {}, is_active:true }) });
  });}
export async function createAdr(title: string, context: string, decision: string, consequences?: string, status='PROPOSED', tags: string[]=[], createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('integrationGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.adr.create({ data: withTenantId({ title, context, decision, consequences, status, tags, created_by: createdBy }) });
  });}
