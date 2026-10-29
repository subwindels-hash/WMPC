import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 248 — Organization Builder
// Multi-level orgs, departments, divisions, cost centers, business units,
// subsidiaries, franchise networks, multi-brand mgmt, multi-country
// structures, delegated administration.
// ============================================================

export const ORG_TYPES = ['COMPANY','GROUP','GOVERNMENT','NONPROFIT','FRANCHISE'] as const;
export const UNIT_TYPES = ['department','division','cost_center','business_unit','subsidiary','region','branch'] as const;

export function orgDepth(org: { parent_id: number | null }, parents: number): number {
  return org.parent_id == null ? 0 : parents + 1;
}

export function delegatedAdmin(role: string, action: 'manage_units' | 'manage_members' | 'manage_branding' | 'view_reports' | 'edit_org'): boolean {
  if (role === 'OWNER') return true;
  if (role === 'ADMIN') return action !== 'edit_org';
  if (role === 'DELEGATED_ADMIN') return action === 'manage_members' || action === 'view_reports';
  if (role === 'MANAGER') return action === 'view_reports';
  return false;
}

export function brandScope(org: { is_multi_brand: boolean; org_type: string }): { multiBrand: boolean; requiresBrandHierarchy: boolean } {
  return { multiBrand: org.is_multi_brand, requiresBrandHierarchy: org.is_multi_brand && org.org_type === 'GROUP' };
}

export function franchiseHealth(nodes: Array<{ status: string }>): { active: number; inactive: number; pct: number } {
  const active = nodes.filter(n => n.status === 'ACTIVE').length;
  return { active, inactive: nodes.length - active, pct: nodes.length ? Math.round((active / nodes.length) * 100) : 0 };
}

// ---- Prisma wrappers ----

export async function createOrganization(name: string, orgType = 'COMPANY', parentId?: number, country?: string, isMultiBrand = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('organizationBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!ORG_TYPES.includes(orgType as any)) throw createError(400, 'INVALID_ORG_TYPE', `org_type must be one of ${ORG_TYPES.join(', ')}`);
  return prisma.organization.create({ data: withTenantId({ name, org_type: orgType, parent_id: parentId, country, is_multi_brand: isMultiBrand }) });
  });}

export async function listOrganizations(orgType?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.organization.findMany({ where: orgType ? { org_type: orgType, status: 'ACTIVE' } : { status: 'ACTIVE' }, orderBy: { name: 'asc' } }));
}

export async function addUnit(orgId: number, name: string, unitType = 'department', parentId?: number, managerId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('organizationBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!UNIT_TYPES.includes(unitType as any)) throw createError(400, 'INVALID_UNIT_TYPE', `unit_type must be one of ${UNIT_TYPES.join(', ')}`);
  return prisma.organizationUnit.create({ data: withTenantId({ org_id: orgId, name, unit_type: unitType, parent_id: parentId, manager_id: managerId }) });
  });}

export async function addMember(orgId: number, userId: number, role = 'MEMBER', unitId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('organizationBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.organizationMember.create({ data: withTenantId({ org_id: orgId, unit_id: unitId, user_id: userId, role }) }).catch(() => prisma.organizationMember.update({ where: { org_id_user_id: { org_id: orgId, user_id: userId } }, data: { role, unit_id: unitId } }));
  });}

export async function listMembers(orgId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.organizationMember.findMany({ where: { org_id: orgId }, take: 100 }));
}
