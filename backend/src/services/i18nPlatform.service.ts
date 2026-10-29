import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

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

/**
 * Machine-translation fallback marker.
 *
 * NOT a real translation engine — it tags the string with its target locale so
 * untranslated copy is visibly identifiable in the UI rather than silently
 * shipping source-language text. A real engine (AiModel, Step 149) plugs in
 * behind `translateWithMemory`, which should be preferred by all callers.
 */
export function aiTranslate(text: string, targetLocale: string): { translated: string; confidence: number } {
  const t = text.trim();
  if (!t) return { translated: '', confidence: 0 };
  return { translated: `[${targetLocale}] ${t}`, confidence: 85 };
}

/**
 * Translate using the real translation memory before falling back.
 *
 * The TranslationMemory table is populated by human translators and reviewed
 * workflow output, so an exact hit is a *human* translation with 100%
 * confidence — strictly better than any machine guess. This is the seam a real
 * MT provider slots into: memory first, provider second, marker last.
 *
 * Pure (the caller supplies memory), so the precedence rules are unit-testable
 * without a database.
 */
export function translateWithMemory(
  text: string,
  targetLocale: string,
  memory: Array<{ source_text: string; translated_text: string }> = [],
): { translated: string; confidence: number; source: 'memory' | 'fuzzy' | 'fallback' } {
  const t = text.trim();
  if (!t) return { translated: '', confidence: 0, source: 'fallback' };

  const hit = translationMatch(t, memory);
  if (hit.match && hit.pct === 100) {
    return { translated: hit.match, confidence: 100, source: 'memory' };
  }
  if (hit.match) {
    // Fuzzy match (>= 80% similar) — usable, but flagged with lower confidence
    // so a reviewer can be routed to it.
    return { translated: hit.match, confidence: hit.pct, source: 'fuzzy' };
  }
  return { ...aiTranslate(t, targetLocale), source: 'fallback' };
}

/** Memory-backed translation for a stored locale pair. */
export async function translateFromStoredMemory(text: string, sourceLocale: string, targetLocale: string) {
  return withTenantContext(getServiceContext('i18nPlatform.service'), async (dbtx) => {
    const memory = await dbtx.translationMemory.findMany({
      where: { source_locale: sourceLocale, target_locale: targetLocale },
      orderBy: { hits: 'desc' },
      take: 500,
    });
    const result = translateWithMemory(text, targetLocale, memory);
    if (result.source === 'memory') {
      const exact = memory.find((m) => m.source_text === text.trim());
      if (exact) await dbtx.translationMemory.update({ where: { id: exact.id }, data: { hits: { increment: 1 } } });
    }
    return result;
  });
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
  return prisma.translationMemory.create({ data: withTenantId({ source_locale: sourceLocale, target_locale: targetLocale, source_text: sourceText, translated_text: translatedText }) });
  });}

export async function listTranslationMemories(sourceLocale?: string, targetLocale?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.translationMemory.findMany({ where: { ...(sourceLocale ? { source_locale: sourceLocale } : {}), ...(targetLocale ? { target_locale: targetLocale } : {}) }, orderBy: { hits: 'desc' }, take: 50 }));
}

export async function createTranslationJob(entityType: string, entityIds: number[], sourceLocale: string, targetLocales: string[], method = 'AI', createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('i18nPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  if (entityIds.length === 0) throw createError(400, 'NO_ENTITIES', 'entity_ids required');
  return prisma.translationJob.create({ data: withTenantId({ entity_type: entityType, entity_ids: entityIds, source_locale: sourceLocale, target_locales: targetLocales, method, created_by: createdBy }) });
  });}

export async function listTranslationJobs(status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.translationJob.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 }));
}
