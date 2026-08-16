import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 41 (2026-08-12) — Media / Files read posture.
// DAM listing + tags/classifications-by-asset-id + transcode
// jobs are AUTH but not user-filtered. Post-FORCE an unscoped
// base read returns zero rows and the content library empties.
// ------------------------------------------------------------------
export function contentIntelligencePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'contentIntelligence.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 20 Step 187 — Content Intelligence Platform
// DAM, image/video/audio/document management, AI image/video tagging, OCR,
// speech-to-text, video transcoding, AI content classification, brand asset
// libraries, CDN optimization, copyright tracking, content moderation.
// Reuses Step 151 DAM + Step 142 CMS + AiModel Step 149 tagging — no second
// DAM/media stack.
// ============================================================

export const CONTENT_TYPES = ['IMAGE','VIDEO','AUDIO','DOCUMENT'] as const;

export function contentTypeByExtension(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg','jpeg','png','webp','gif','svg','bmp'].includes(ext)) return 'IMAGE';
  if (['mp4','webm','mov','avi','mkv','m3u8'].includes(ext)) return 'VIDEO';
  if (['mp3','wav','ogg','flac','aac','m4a'].includes(ext)) return 'AUDIO';
  if (['pdf','doc','docx','xls','xlsx','ppt','pptx','txt','md'].includes(ext)) return 'DOCUMENT';
  return 'DOCUMENT';
}

export function tagConfidence(base: number, reviewCount: number, agreed: number): number {
  if (reviewCount === 0) return Math.max(0, Math.min(100, Math.round(base)));
  return Math.max(0, Math.min(100, Math.round(base * 0.6 + (agreed / reviewCount) * 100 * 0.4)));
}

export function classificationScore(classifications: Array<{ confidence: number; classification: string }>): { top: string | null; score: number } {
  if (!classifications.length) return { top: null, score: 0 };
  const sorted = [...classifications].sort((a, b) => b.confidence - a.confidence);
  return { top: sorted[0].classification, score: Math.round(sorted[0].confidence) };
}

export function transcodeProgress(jobs: Array<{ status: string; progress: number }>): { pct: number; running: number; done: number; failed: number } {
  const done = jobs.filter(j => j.status === 'DONE').length;
  const running = jobs.filter(j => j.status === 'RUNNING').length;
  const failed = jobs.filter(j => j.status === 'FAILED').length;
  const avg = jobs.length ? jobs.reduce((a, j) => a + (j.status === 'DONE' ? 100 : j.progress), 0) / jobs.length : 0;
  return { pct: Math.round(avg), running, done, failed };
}

export function copyrightCheck(asset: { copyright_owner?: string | null; license?: string | null }): { ok: boolean; reason: string } {
  if (!asset.copyright_owner && !asset.license) return { ok: false, reason: 'no copyright owner or license recorded' };
  if (asset.license && ['UNLICENSED', 'PIRATED', 'COPYRIGHTED'].includes(asset.license.toUpperCase())) return { ok: false, reason: `license ${asset.license} not cleared` };
  return { ok: true, reason: 'copyright cleared' };
}

export function moderationFlag(text: string, banned: string[]): { flagged: boolean; terms: string[] } {
  const lower = text.toLowerCase();
  const terms = banned.filter(t => lower.includes(t.toLowerCase()));
  return { flagged: terms.length > 0, terms };
}

// ---- Prisma wrappers ----

export async function registerContentAsset(fileUrl: string, assetType?: string, input?: { hash?: string; brand?: string; copyrightOwner?: string; license?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contentIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const type = assetType ?? contentTypeByExtension(fileUrl);
  if (!CONTENT_TYPES.includes(type as any)) throw createError(400, 'INVALID_CONTENT_TYPE', `asset_type must be one of ${CONTENT_TYPES.join(', ')}`);
  return prisma.contentAsset.create({ data: withTenantId({ file_url: fileUrl, asset_type: type, hash: input?.hash, brand: input?.brand, copyright_owner: input?.copyrightOwner, license: input?.license }) });
  });}

export async function listContentAssets(assetType?: string, status?: string) {
  // Module 41 — AUTH DAM catalog (not user-filtered; any tenant's asset must show).
  return withTenantContext(contentIntelligencePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.contentAsset.findMany({ where: { ...(assetType ? { asset_type: assetType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function tagAsset(assetId: number, tag: string, confidence = 80, tagger = 'ai') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contentIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contentTag.create({ data: withTenantId({ asset_id: assetId, tag, confidence, tagger }) });
  });}

export async function listTags(assetId: number) {
  // Module 41 — tags-by-asset-id (asset id is the credential).
  return withTenantContext(contentIntelligencePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.contentTag.findMany({ where: { asset_id: assetId }, orderBy: { confidence: 'desc' } });
  });
}

export async function classifyAsset(assetId: number, classification: string, confidence = 75, method = 'ai') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contentIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contentClassification.create({ data: withTenantId({ asset_id: assetId, classification, confidence, method }) });
  });}

export async function listClassifications(assetId: number) {
  // Module 41 — classifications-by-asset-id (asset id is the credential).
  return withTenantContext(contentIntelligencePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.contentClassification.findMany({ where: { asset_id: assetId }, orderBy: { confidence: 'desc' } });
  });
}

export async function createTranscodeJob(assetId: number, format: string, resolution?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contentIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.transcodeJob.create({ data: withTenantId({ asset_id: assetId, format, resolution }) });
  });}

export async function listTranscodeJobs(assetId?: number, status?: string) {
  // Module 41 — AUTH transcode console (not user-filtered).
  return withTenantContext(contentIntelligencePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.transcodeJob.findMany({ where: { ...(assetId ? { asset_id: assetId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
