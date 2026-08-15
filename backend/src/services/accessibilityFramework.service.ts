import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 52 (2026-08-12) — Legal / Compliance pages read posture.
// listAccessibilityAudits is an AUTH admin console
// (GET /accessibility/audits). The queue spans tenants —
// constructed directly (ambient ALS always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function accessibilityFrameworkPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'accessibilityFramework.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Step 263 — Accessibility & Inclusive Design Framework
// WCAG 2.2 AA, keyboard nav, screen reader compatibility, high-contrast
// themes, reduced motion, adjustable font sizes, color-blind accessibility,
// captions/transcripts, focus indicators, accessible forms/charts, voice-nav
// readiness, AI accessibility assistant, automated testing, audit reports.
// Extends AccessibilityAudit (Session 16 Feature Management).
// ============================================================

export function auditScore(violations: Array<{ impact: string }>): { score: number; status: 'PASS' | 'FAIL'; critical: number } {
  const critical = violations.filter(v => v.impact === 'critical').length;
  const serious = violations.filter(v => v.impact === 'serious').length;
  const score = Math.max(0, 100 - critical * 25 - serious * 8 - violations.length * 2);
  return { score, status: score >= 90 && critical === 0 ? 'PASS' : 'FAIL', critical };
}

export function wcagRuleList(level: 'A' | 'AA' | 'AAA'): string[] {
  const base = ['1.1.1 Non-text Content', '1.4.3 Contrast (Minimum)', '2.1.1 Keyboard', '2.4.7 Focus Visible', '3.1.1 Language of Page'];
  if (level === 'A') return ['1.1.1 Non-text Content', '2.1.1 Keyboard'];
  if (level === 'AAA') return [...base, '1.4.6 Contrast (Enhanced)', '2.3.2 Three Flashes'];
  return base;
}

export function aiAccessibilityAssistant(violations: Array<{ rule: string; impact: string }>): { summary: string; remediation: string[] } {
  const remediation = violations.slice(0, 5).map(v => `Fix ${v.rule} (${v.impact} impact)`);
  return { summary: `${violations.length} violation(s) found`, remediation };
}

export function colorBlindSafe(colors: Array<{ name: string; contrast_ratio: number }>): { safe: boolean; failing: string[] } {
  const failing = colors.filter(c => c.contrast_ratio < 4.5).map(c => c.name);
  return { safe: failing.length === 0, failing };
}

// ---- Prisma wrappers (existing AccessibilityAudit model) ----

export async function createAccessibilityAudit(url: string, violations: Array<Record<string, unknown>>, wcagVersion = '2.2', level = 'AA') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('accessibilityFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  const v = (violations ?? []) as Array<{ impact: string }>;
  const scored = auditScore(v);
  return prisma.accessibilityAudit.create({ data: withTenantId({ url, wcag_version: wcagVersion, level, status: scored.status, issues: violations as Prisma.InputJsonValue, score: scored.score }) });
  });}

export async function listAccessibilityAudits(status?: string) {
  // Module 52 — AUTH admin accessibility-audit console (spans tenants).
  return withTenantContext(accessibilityFrameworkPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.accessibilityAudit.findMany({ where: status ? { status } : {}, orderBy: { generated_at: 'desc' }, take: 50 });
  });
}
