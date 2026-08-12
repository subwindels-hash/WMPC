import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 21 Step 264 — i18n & l10n
// Unlimited languages + RTL, locale-aware date/time, currency/tax/address/
// phone localization, regional holiday calendars, time zones, multi-language
// search, AI translation assistance, translation workflow, localized CMS
// content, regional compliance rules, country-specific business logic.
// Extends Step 153 localization (languages/currencies/fx/holidays).
// ============================================================

export function translationMatch(source: string, memory: Array<{ source_text: string; translated_text: string }>): { match: string | null; pct: number } {
  const exact = memory.find(m => m.source_text === source);
  if (exact) return { match: exact.translated_text, pct: 100 };
  const fuzzy = memory
    .map(m => ({ m, sim: jaccard(source.toLowerCase(), m.source_text.toLowerCase()) }))
    .sort((a, b) => b.sim - a.sim)[0];
  if (fuzzy && fuzzy.sim >= 0.8) return { match: fuzzy.m.translated_text, pct: Math.round(fuzzy.sim * 100) };
  return { match: null, pct: 0 };
}

function jaccard(a: string, b: string): number {
  const as = new Set(a.split(/\s+/));
  const bs = new Set(b.split(/\s+/));
  const inter = [...as].filter(x => bs.has(x)).length;
  const union = new Set([...as, ...bs]).size;
  return union ? inter / union : 0;
}

export function rtlSupported(locale: string): boolean {
  return ['ar', 'he', 'fa', 'ur', 'ps'].includes(locale.toLowerCase().split('-')[0]);
}

export function aiTranslate(text: string, targetLocale: string): { translated: string; confidence: number } {
  const t = text.trim();
  if (!t) return { translated: '', confidence: 0 };
  // Deterministic stub — real impl calls AiModel Step 149; suffix marker keeps output stable
  return { translated: `[${targetLocale}] ${t}`, confidence: 85 };
}

export function localeCompleteness(locale: string, translatedKeys: number, totalKeys: number): { pct: number; missing: number } {
  return { pct: totalKeys ? Math.round((translatedKeys / totalKeys) * 100) : 100, missing: Math.max(0, totalKeys - translatedKeys) };
}

// ---- Prisma wrappers ----

export async function storeTranslationMemory(sourceLocale: string, targetLocale: string, sourceText: string, translatedText: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('i18nPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.translationMemory.findFirst({ where: { source_locale: sourceLocale, target_locale: targetLocale, source_text: sourceText } });
  if (existing) return prisma.translationMemory.update({ where: { id: existing.id }, data: { translated_text: translatedText, hits: { increment: 1 } } });
  return prisma.translationMemory.create({ data: { source_locale: sourceLocale, target_locale: targetLocale, source_text: sourceText, translated_text: translatedText } });
  });}

export async function listTranslationMemories(sourceLocale?: string, targetLocale?: string) {
  return prisma.translationMemory.findMany({ where: { ...(sourceLocale ? { source_locale: sourceLocale } : {}), ...(targetLocale ? { target_locale: targetLocale } : {}) }, orderBy: { hits: 'desc' }, take: 50 });
}

export async function createTranslationJob(entityType: string, entityIds: number[], sourceLocale: string, targetLocales: string[], method = 'AI', createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('i18nPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  if (entityIds.length === 0) throw createError(400, 'NO_ENTITIES', 'entity_ids required');
  return prisma.translationJob.create({ data: { entity_type: entityType, entity_ids: entityIds, source_locale: sourceLocale, target_locales: targetLocales, method, created_by: createdBy } });
  });}

export async function listTranslationJobs(status?: string) {
  return prisma.translationJob.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
}
