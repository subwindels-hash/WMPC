import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 20 Step 185 — Master Data Management (MDM)
// Single source of truth for Customer/Vendor/Product/Organization/Category/
// Brand/Currency/Tax/Location/Supplier masters; golden record management,
// duplicate detection, record merging, data stewardship, validation rules,
// quality scoring, lineage integration, ERP/CRM sync (Step 144).
// ============================================================

export const MDM_ENTITIES = ['CUSTOMER','VENDOR','PRODUCT','ORGANIZATION','CATEGORY','BRAND','CURRENCY','TAX','LOCATION','SUPPLIER'] as const;

export function similarityScore(a: Record<string, unknown>, b: Record<string, unknown>, fields: string[]): { score: number; matched: string[] } {
  const matched: string[] = [];
  let total = 0;
  for (const f of fields) {
    const av = a[f];
    const bv = b[f];
    if (av === undefined || bv === undefined) continue;
    const sim = typeof av === 'string' && typeof bv === 'string' ? jaccard(av.toLowerCase(), bv.toLowerCase()) : av === bv ? 1 : 0;
    total += sim;
    if (sim >= 0.8) matched.push(f);
  }
  return { score: fields.length ? Math.round((total / fields.length) * 100) : 0, matched };
}

function jaccard(a: string, b: string): number {
  const as = new Set(a.split(/\s+/));
  const bs = new Set(b.split(/\s+/));
  const inter = new Set([...as].filter(x => bs.has(x))).size;
  const union = new Set([...as, ...bs]).size;
  return union ? inter / union : 0;
}

export function duplicateCandidate(records: Array<{ id: number; fields: Record<string, unknown> }>, threshold = 70): Array<{ recordA: number; recordB: number; score: number; fields: string[] }> {
  const out: Array<{ recordA: number; recordB: number; score: number; fields: string[] }> = [];
  for (let i = 0; i < records.length; i++) {
    for (let j = i + 1; j < records.length; j++) {
      const sim = similarityScore(records[i].fields, records[j].fields, Object.keys(records[i].fields).filter(k => records[j].fields[k] !== undefined));
      if (sim.score >= threshold) out.push({ recordA: records[i].id, recordB: records[j].id, score: sim.score, fields: sim.matched });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

export function qualityScore(dimensions: { completeness?: number; accuracy?: number; consistency?: number; timeliness?: number }): number {
  const vals = [dimensions.completeness, dimensions.accuracy, dimensions.consistency, dimensions.timeliness].filter((v): v is number => v !== undefined);
  if (!vals.length) return 50;
  return Math.max(0, Math.min(100, Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)));
}

export function mergePlan(primary: Record<string, unknown>, secondary: Record<string, unknown>): { merged: Record<string, unknown>; conflicts: string[] } {
  const merged: Record<string, unknown> = { ...primary };
  const conflicts: string[] = [];
  for (const [k, v] of Object.entries(secondary)) {
    if (merged[k] === undefined) merged[k] = v;
    else if (merged[k] !== v) conflicts.push(k);
  }
  return { merged, conflicts };
}

export function recordStewardship(record: { status: string; quality_score: number }): { action: 'NO_ACTION' | 'REVIEW' | 'ENRICH' | 'MERGE_CANDIDATE'; reason: string } {
  if (record.quality_score < 40) return { action: 'ENRICH', reason: 'quality below 40 — needs enrichment' };
  if (record.status === 'PENDING') return { action: 'REVIEW', reason: 'pending stewardship review' };
  if (record.quality_score < 70) return { action: 'MERGE_CANDIDATE', reason: 'quality 40-70 — check duplicates before promotion' };
  return { action: 'NO_ACTION', reason: 'golden record healthy' };
}

// ---- Prisma wrappers ----

export async function createMdmRecord(masterEntity: string, goldenFields: Record<string, unknown>, source = 'manual') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('masterData.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!MDM_ENTITIES.includes(masterEntity as any)) throw createError(400, 'INVALID_ENTITY', `master_entity must be one of ${MDM_ENTITIES.join(', ')}`);
  const q = qualityScore({ completeness: goldenFields.completeness as number });
  return prisma.mdmRecord.create({ data: withTenantId({ master_entity: masterEntity, golden_fields: goldenFields as Prisma.InputJsonValue, source, quality_score: q }) });
  });}

export async function listMdmRecords(masterEntity?: string, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.mdmRecord.findMany({ where: { ...(masterEntity ? { master_entity: masterEntity } : {}), ...(status ? { status } : {}) }, orderBy: { updated_at: 'desc' }, take: 100 }));
}

export async function recordDuplicate(recordAId: number, recordBId: number, similarity: number, matchedFields: string[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('masterData.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.mdmDuplicate.create({ data: withTenantId({ record_a_id: recordAId, record_b_id: recordBId, similarity, matched_fields: matchedFields as Prisma.InputJsonValue }) });
  });}

export async function listDuplicates(status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.mdmDuplicate.findMany({ where: status ? { status } : {}, orderBy: { similarity: 'desc' }, take: 50 }));
}

export async function createMergeRequest(primaryId: number, secondaryId: number, mergedFields: Record<string, unknown>, requestedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('masterData.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.mdmMergeRequest.create({ data: withTenantId({ primary_id: primaryId, secondary_id: secondaryId, merged_fields: mergedFields as Prisma.InputJsonValue, requested_by: requestedBy }) });
  });}

export async function approveMerge(mergeId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('masterData.service'), async (dbtx) => {
  const prisma = dbtx;

  const merge = await prisma.mdmMergeRequest.findUnique({ where: { id: mergeId } });
  if (!merge) throw createError(404, 'NOT_FOUND', 'Merge request not found');
  await prisma.mdmRecord.update({ where: { id: merge.primary_id }, data: { golden_fields: merge.merged_fields as Prisma.InputJsonValue } });
  await prisma.mdmRecord.update({ where: { id: merge.secondary_id }, data: { status: 'MERGED' } });
  await prisma.mdmDuplicate.updateMany({ where: { OR: [{ record_a_id: merge.secondary_id }, { record_b_id: merge.secondary_id }] }, data: { status: 'MERGED' } });
  return prisma.mdmMergeRequest.update({ where: { id: mergeId }, data: { status: 'COMPLETED', completed_at: new Date() } });
  });}

export async function updateQuality(recordId: number, dimensions: { completeness?: number; accuracy?: number; consistency?: number; timeliness?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('masterData.service'), async (dbtx) => {
  const prisma = dbtx;

  const score = qualityScore(dimensions);
  await prisma.mdmRecord.update({ where: { id: recordId }, data: { quality_score: score } });
  return prisma.mdmQualityScore.create({ data: withTenantId({ record_id: recordId, score, dimensions: dimensions as Prisma.InputJsonValue }) });
  });}
