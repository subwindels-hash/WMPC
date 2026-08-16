
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
const prisma = new PrismaClient(prismaClientOptions());
// Step 166 Government & Regulated Industry Edition
export function multiAgencyWorkflow(agencies: string[], steps: Array<{ agency: string; action: string; order: number }>): { valid: boolean; missingAgencies: string[] } {
  const stepAgencies = steps.map(s => s.agency);
  const missing = agencies.filter(a => !stepAgencies.includes(a));
  return { valid: missing.length===0, missingAgencies: missing };
}
export function publicRecordsRetention(createdAt: Date, retentionDays: number): { retainUntil: Date; shouldArchive: boolean } {
  const retainUntil = new Date(createdAt.getTime() + retentionDays*24*60*60*1000);
  return { retainUntil, shouldArchive: new Date() >= retainUntil };
}
export function accessibilityCompliance(issues: Array<{ impact: string }>): { compliant: boolean; score: number } {
  const critical = issues.filter(i=>i.impact==='critical').length;
  return { compliant: critical===0, score: Math.max(0, 100 - critical*25) };
}
export async function createGovernmentProcurement(title: string, agency: string, procurementType: string, value?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governmentEdition.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.governmentProcurement.create({ data: withTenantId({ title, agency, procurement_type: procurementType, value, status: 'DRAFT' }) });
  });}
export async function createPublicTender(tenderNumber: string, title: string, agency: string, description?: string, value?: number, deadline?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governmentEdition.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.publicTender.create({ data: withTenantId({ tender_number: tenderNumber, title, agency, description, value, deadline, status: 'OPEN' }) });
  });}
export async function createRegulatoryReport(regulation: string, agency: string, period: string, data?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governmentEdition.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.regulatoryReport.create({ data: withTenantId({ regulation, agency, period, data: data as any ?? {}, status: 'DRAFT' }) });
  });}
