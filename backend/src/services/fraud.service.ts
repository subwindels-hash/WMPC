import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { appendWalletInvalidation } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 20 (2026-08-12) — Fraud/AML read posture.
// The fraud engine is a PLATFORM-level control center: alert lists,
// stats, trends, breakdowns, and at-risk users span ALL tenants (a
// fraud actor crosses tenants by definition), and the scoring/scanning
// paths read device fingerprints / alerts / vendor profiles across the
// whole marketplace. Post-FORCE, unscoped base reads return zero rows.
// These reads run under the explicit SUPER_ADMIN context (constructed
// directly — the ambient request context always wins inside
// getServiceContext). User-row lookups in scoring use the identity
// context (module 12).
// ------------------------------------------------------------------
export function fraudPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'fraud.engine',
    requestId: undefined,
  };
}

// ============================================================
// Session 2 (Step 10) — Fraud detection engine.
// Deep Batch 2:
//  • Scoring math extracted to pure, unit-testable helpers
//    (behavior-identical to the original inline version).
//  • Open-alert dedup: evaluateAndAlert never spams the review queue
//    with repeat alerts for the same user+type inside the window.
//  • New detectors: gift-card abuse + fake-vendor signals.
// ============================================================

// ---- Pure helpers (unit-tested, no DB) ----

export interface FraudSignals {
  sameDeviceUsers: number;
  sameIpUsers: number;
  alertsLast24h: number;
  amount?: number | null;
  accountAgeDays: number | null; // null = user unknown
  previousConfirmedAlerts: number;
}

/** Score 0–100 from aggregated risk signals. Pure (unit-tested). */
export function scoreFromSignals(s: FraudSignals): { score: number; riskFactors: string[] } {
  let score = 0;
  const riskFactors: string[] = [];

  if (s.sameDeviceUsers > 0) {
    score += Math.min(s.sameDeviceUsers * 15, 40);
    riskFactors.push(`Same device used by ${s.sameDeviceUsers} other account(s)`);
  }
  if (s.sameIpUsers > 2) {
    score += Math.min(s.sameIpUsers * 10, 30);
    riskFactors.push(`IP shared by ${s.sameIpUsers} other account(s)`);
  }
  if (s.alertsLast24h > 3) {
    score += 20;
    riskFactors.push(`${s.alertsLast24h} fraud alerts in last 24 hours`);
  }
  if (s.amount && s.amount > 500000) {
    score += 15;
    riskFactors.push('High-value transaction (₦>500,000)');
  }
  if (s.accountAgeDays !== null) {
    if (s.accountAgeDays < 1) {
      score += 20;
      riskFactors.push('Account less than 1 day old');
    } else if (s.accountAgeDays < 7) {
      score += 10;
      riskFactors.push('Account less than 7 days old');
    }
  }
  if (s.previousConfirmedAlerts > 0) {
    score += Math.min(s.previousConfirmedAlerts * 10, 30);
    riskFactors.push(`${s.previousConfirmedAlerts} previous confirmed fraud alert(s)`);
  }
  return { score: Math.min(score, 100), riskFactors };
}

/** Map risk factors → alert type (priority order). Pure (unit-tested). */
export function alertTypeFor(riskFactors: string[]): string {
  if (riskFactors.some((f) => f.includes('Same device'))) return 'MULTI_ACCOUNT';
  if (riskFactors.some((f) => f.includes('IP'))) return 'HIGH_RISK_IP';
  if (riskFactors.some((f) => f.includes('High-value'))) return 'SUSPICIOUS_TRANSACTION';
  return 'UNUSUAL_PATTERN';
}

// ---- Gift-card abuse detector (Step 10) — pure signal + DB scanner ----

export interface GiftCardAbuseInput {
  redemptionsInWindow: number;   // cards hit in the window
  failedInWindow: number;        // FAILED attempts (card guessing)
  totalAmountInWindow: number;   // ₦ redeemed in window
}

/** Thresholds: >5 different cards / 1h, >3 failed attempts / 1h, or >₦2,000,000 / 1h. Pure. */
export function giftCardAbuseVerdict(input: GiftCardAbuseInput): { abusive: boolean; factors: string[]; severity: number } {
  const factors: string[] = [];
  let severity = 0;
  if (input.redemptionsInWindow > 5) {
    factors.push(`${input.redemptionsInWindow} gift cards redeemed within 1 hour`);
    severity += 45;
  }
  if (input.failedInWindow > 3) {
    factors.push(`${input.failedInWindow} failed gift-card redemptions within 1 hour (possible card guessing)`);
    severity += 40;
  }
  if (input.totalAmountInWindow > 2000000) {
    factors.push(`₦${input.totalAmountInWindow.toLocaleString()} redeemed within 1 hour`);
    severity += 40;
  }
  return { abusive: factors.length > 0, factors, severity: Math.min(severity, 100) };
}

// ---- Fake vendor detector (Step 10) — pure signal + DB scanner ----

export interface FakeVendorInput {
  accountAgeDays: number;
  isVerified: boolean;
  paidOrdersInWindow: number;
  gmvInWindow: number;       // ₦
  hasLogo: boolean;
  hasDescription: boolean;
}

/** New unverified vendor with sudden high GMV + thin storefront identity. Pure. */
export function fakeVendorVerdict(input: FakeVendorInput): { suspicious: boolean; factors: string[]; severity: number } {
  const factors: string[] = [];
  let severity = 0;
  if (input.accountAgeDays < 14 && input.gmvInWindow > 2000000 && input.paidOrdersInWindow > 10) {
    factors.push(`Vendor <14 days old with ₦${input.gmvInWindow.toLocaleString()} GMV across ${input.paidOrdersInWindow} paid orders`);
    severity += 50;
  }
  if (!input.isVerified && input.paidOrdersInWindow > 5) {
    factors.push('Unverified vendor already processing significant paid orders');
    severity += 20;
  }
  if (!input.hasLogo && !input.hasDescription && input.paidOrdersInWindow > 0) {
    factors.push('Storefront identity incomplete (no logo/description) while receiving payments');
    severity += 10;
  }
  const suspicious = severity >= 50;
  return { suspicious, factors, severity: Math.min(severity, 100) };
}

// ---- Real-time Fraud Scoring ----

interface FraudScoreInput {
  userId: number;
  ipAddress?: string;
  deviceFingerprint?: string;
  amount?: number;
}

export async function calculateFraudScore(input: FraudScoreInput) {
  // Module 20 — platform-wide signal gathering (device fingerprints and
  // alerts span tenants; the target user may be any tenant).
  return withTenantContext(fraudPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  // Gather signals (DB), then score via the pure helper (unit-tested math).
  let sameDeviceUsers = 0;
  let sameIpUsers = 0;
  let alertsLast24h = 0;
  let accountAgeDays: number | null = null;

  if (input.deviceFingerprint) {
    sameDeviceUsers = (
      await prisma.deviceFingerprint.findMany({
        where: { fingerprint: input.deviceFingerprint, user_id: { not: input.userId } },
        take: 10,
      })
    ).length;
  }

  if (input.ipAddress) {
    sameIpUsers = (
      await prisma.deviceFingerprint.findMany({
        where: { ip_address: input.ipAddress, user_id: { not: input.userId } },
        take: 10,
      })
    ).length;
  }

  if (input.amount) {
    alertsLast24h = await prisma.fraudAlert.count({
      where: { target_user_id: input.userId, created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    });
  }

  const user = await prisma.user.findUnique({ where: { id: input.userId } });
  if (user) {
    accountAgeDays = (Date.now() - user.created_at.getTime()) / (1000 * 60 * 60 * 24);
  }

  const previousConfirmedAlerts = await prisma.fraudAlert.count({
    where: { target_user_id: input.userId, status: { in: ['APPROVED', 'INVESTIGATING'] } },
  });

  return scoreFromSignals({
    sameDeviceUsers,
    sameIpUsers,
    alertsLast24h,
    amount: input.amount,
    accountAgeDays,
    previousConfirmedAlerts,
  });
  });
}

// ---- Auto-create Fraud Alert if Score Exceeds Threshold ----

export async function evaluateAndAlert(input: FraudScoreInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('fraud.service'), async (dbtx) => {
  const prisma = dbtx;

  const { score, riskFactors } = await calculateFraudScore(input);

  const threshold = 50; // Default threshold

  if (score >= threshold) {
    const alertType = alertTypeFor(riskFactors);

    // Deep Batch 2 — open-alert dedup: one open alert per user+type in 24h.
    // Repeat scan cycles update evidence instead of spamming the queue.
    const existing = await prisma.fraudAlert.findFirst({
      where: {
        target_user_id: input.userId,
        alert_type: alertType as never,
        status: { in: ['PENDING_REVIEW', 'INVESTIGATING'] },
        created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (existing) {
      const updated = await prisma.fraudAlert.update({
        where: { id: existing.id },
        data: { severity: score, risk_factors: riskFactors },
      });
      return { alert: updated, score, riskFactors, deduplicated: true };
    }

    const alert = await prisma.fraudAlert.create({
    data: withTenantId({
        alert_type: alertType as never,
        severity: score,
        target_user_id: input.userId,
        title: `Auto-detected: ${alertType.replace(/_/g, ' ')} (score: ${score})`,
        description: `Fraud score ${score} exceeded threshold ${threshold}`,
        evidence: {
          ipAddress: input.ipAddress,
          deviceFingerprint: input.deviceFingerprint,
          amount: input.amount,
        },
        risk_factors: riskFactors,
      }),
    });

    return { alert, score, riskFactors, deduplicated: false };
  }

  return { alert: null, score, riskFactors };
  });}

// ---- Gift-card abuse scan (Step 10) — uses Session 25 redemption records ----

export async function scanGiftCardAbuse(windowHours = 1) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('fraud.service'), async (dbtx) => {
  const prisma = dbtx;

  const since = new Date(Date.now() - windowHours * 60 * 60 * 1000);
  const recent = await prisma.giftCardRedemption.findMany({
    where: { created_at: { gte: since }, user_id: { not: null } },
    select: { user_id: true, status: true, amount: true, card_id: true },
  });

  const byUser = new Map<number, { redemptions: Set<number>; failed: number; total: number }>();
  for (const r of recent) {
    const u = byUser.get(r.user_id!) ?? { redemptions: new Set<number>(), failed: 0, total: 0 };
    u.redemptions.add(r.card_id);
    if (r.status === 'FAILED') u.failed++;
    else u.total += Number(r.amount);
    byUser.set(r.user_id!, u);
  }

  const created: Array<{ userId: number; severity: number }> = [];
  for (const [userId, agg] of byUser) {
    const verdict = giftCardAbuseVerdict({
      redemptionsInWindow: agg.redemptions.size,
      failedInWindow: agg.failed,
      totalAmountInWindow: agg.total,
    });
    if (!verdict.abusive) continue;

    const existing = await prisma.fraudAlert.findFirst({
      where: {
        target_user_id: userId,
        alert_type: 'GIFT_CARD_ABUSE',
        status: { in: ['PENDING_REVIEW', 'INVESTIGATING'] },
      },
    });
    if (existing) continue;

    await prisma.fraudAlert.create({
    data: withTenantId({
        alert_type: 'GIFT_CARD_ABUSE',
        severity: verdict.severity,
        target_user_id: userId,
        title: `Gift card abuse detected (severity: ${verdict.severity})`,
        description: verdict.factors.join('; '),
        evidence: { windowHours, redemptions: [...agg.redemptions], failed: agg.failed, total: agg.total },
        risk_factors: verdict.factors,
      }),
    });
    created.push({ userId, severity: verdict.severity });
  }
  return { scannedUsers: byUser.size, alertsCreated: created.length, alerts: created };
  });}

// ---- Fake vendor scan (Step 10) ----

export async function scanFakeVendors(windowDays = 7) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('fraud.service'), async (dbtx) => {
  const prisma = dbtx;

  const since = new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000);
  const vendors = await prisma.vendorProfile.findMany({
    include: { user: { select: { id: true, created_at: true } } },
  });

  const checked: Array<{ userId: number; severity: number }> = [];
  let flagged = 0;
  for (const v of vendors) {
    const accountAgeDays = (Date.now() - v.user.created_at.getTime()) / (1000 * 60 * 60 * 24);
    if (accountAgeDays >= 30) continue; // detector targets new vendors only

    const paidOrders = await prisma.order.findMany({
      where: { vendor_id: v.user_id, created_at: { gte: since }, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } },
      select: { total_amount: true },
    });
    const gmv = paidOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);

    const verdict = fakeVendorVerdict({
      accountAgeDays,
      isVerified: v.is_verified,
      paidOrdersInWindow: paidOrders.length,
      gmvInWindow: gmv,
      hasLogo: Boolean(v.logo_url),
      hasDescription: Boolean(v.business_description),
    });
    if (!verdict.suspicious) continue;

    const existing = await prisma.fraudAlert.findFirst({
      where: {
        target_user_id: v.user_id,
        alert_type: 'FAKE_VENDOR',
        status: { in: ['PENDING_REVIEW', 'INVESTIGATING'] },
      },
    });
    if (existing) continue;

    await prisma.fraudAlert.create({
    data: withTenantId({
        alert_type: 'FAKE_VENDOR',
        severity: verdict.severity,
        target_user_id: v.user_id,
        title: `Potential fake vendor (severity: ${verdict.severity})`,
        description: verdict.factors.join('; '),
        evidence: { accountAgeDays, gmvInWindow: gmv, orders: paidOrders.length, verified: v.is_verified },
        risk_factors: verdict.factors,
      }),
    });
    flagged++;
    checked.push({ userId: v.user_id, severity: verdict.severity });
  }
  return { vendorsChecked: vendors.length, alertsCreated: flagged, flagged: checked };
  });}

// ---- Record Device Fingerprint ----

export async function recordDeviceFingerprint(
  userId: number,
  fingerprint: string,
  ipAddress?: string,
  userAgent?: string
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('fraud.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.deviceFingerprint.findFirst({
    where: { user_id: userId, fingerprint },
  });

  if (existing) {
    await prisma.deviceFingerprint.update({
      where: { id: existing.id },
      data: { last_seen: new Date(), ip_address: ipAddress || existing.ip_address },
    });
    return existing;
  }

  return prisma.deviceFingerprint.create({
    data: withTenantId({
      user_id: userId,
      fingerprint,
      ip_address: ipAddress,
      user_agent: userAgent,
    }),
  });
  });}

// ---- List Fraud Alerts (admin) ----

export async function listFraudAlerts(
  page = 1,
  limit = 20,
  status?: string,
  alertType?: string
) {
  // Module 20 — platform-wide alert list (admin console).
  return withTenantContext(fraudPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const skip = (page - 1) * limit;
  const where: any = {};
  if (status) where.status = status;
  if (alertType) where.alert_type = alertType;

  const [alerts, total] = await Promise.all([
    prisma.fraudAlert.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
      include: {
        target_user: {
          select: { id: true, first_name: true, last_name: true, email: true, account_status: true },
        },
      },
    }),
    prisma.fraudAlert.count({ where }),
  ]);

  return {
    alerts,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
  });
}

// ---- Resolve Fraud Alert ----

export async function resolveFraudAlert(
  alertId: number,
  resolvedBy: number,
  status: 'APPROVED' | 'REJECTED' | 'ESCALATED' | 'RESOLVED',
  note?: string
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('fraud.service'), async (dbtx) => {
  const prisma = dbtx;

  const alert = await prisma.fraudAlert.findUnique({ where: { id: alertId } });
  if (!alert) {
    throw createError(404, 'FRAUD_ALERT_NOT_FOUND', 'Fraud alert not found');
  }

  const updated = await prisma.fraudAlert.update({
    where: { id: alertId },
    data: {
      status: status as any,
      resolved_by: resolvedBy,
      resolution_note: note,
      resolved_at: new Date(),
    },
  });

  // If approved (fraud confirmed), suspend the user
  if (status === 'APPROVED') {
    await prisma.user.update({
      where: { id: alert.target_user_id },
      data: { account_status: 'SUSPENDED' },
    });

    // Freeze their wallet
    const wallet = await prisma.wallet.findUnique({
      where: { user_id: alert.target_user_id },
    });
    if (wallet && !wallet.is_frozen) {
      await prisma.wallet.update({
        where: { id: wallet.id },
        data: {
          is_frozen: true,
          frozen_reason: `Fraud confirmed: alert #${alertId}`,
          frozen_by: resolvedBy,
          frozen_at: new Date(),
        },
      });
      await appendWalletInvalidation(prisma, wallet.id);
    }
  }

  // Audit log
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: resolvedBy,
      action_type: 'resolve_fraud_alert',
      entity_type: 'fraud_alert',
      entity_id: alertId,
      metadata: { status, targetUserId: alert.target_user_id, note },
    }),
  });

  return updated;
  });}

// ---- Get Fraud Stats ----

export async function getFraudStats() {
  // Module 20 — platform-wide stats (admin console).
  return withTenantContext(fraudPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const [pendingCount, investigatingCount, resolvedToday, totalAlerts] = await Promise.all([
    prisma.fraudAlert.count({ where: { status: 'PENDING_REVIEW' } }),
    prisma.fraudAlert.count({ where: { status: 'INVESTIGATING' } }),
    prisma.fraudAlert.count({
      where: {
        status: { in: ['APPROVED', 'REJECTED', 'RESOLVED'] },
        resolved_at: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    }),
    prisma.fraudAlert.count(),
  ]);

  return {
    pendingCount,
    investigatingCount,
    resolvedToday,
    totalAlerts,
  };
  });
}

// ============================================================
// Step 23 — Fraud monitoring dashboard API (extended)
// ============================================================

// ---- Trend (alerts per day for the last N days) ----

export async function getFraudTrend(days = 14) {
  // Module 20 — platform-wide trend (admin console).
  return withTenantContext(fraudPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const since = new Date();
  since.setDate(since.getDate() - days);
  since.setHours(0, 0, 0, 0);

  const rows = await prisma.fraudAlert.findMany({
    where: { created_at: { gte: since } },
    select: { created_at: true, severity: true, status: true, alert_type: true },
  });

  const trend: Record<string, { total: number; highRisk: number; open: number }> = {};
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    trend[d.toISOString().slice(0, 10)] = { total: 0, highRisk: 0, open: 0 };
  }

  for (const row of rows) {
    const key = row.created_at.toISOString().slice(0, 10);
    if (!trend[key]) continue;
    trend[key].total += 1;
    if (row.severity >= 70) trend[key].highRisk += 1;
    if (['PENDING_REVIEW', 'INVESTIGATING'].includes(row.status)) trend[key].open += 1;
  }

  return {
    days,
    trend: Object.entries(trend).map(([date, v]) => ({ date, ...v })),
  };
  });
}

// ---- Breakdown by type / status / severity band ----

export async function getFraudBreakdown() {
  // Module 20 — platform-wide breakdown (admin console).
  return withTenantContext(fraudPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const [byType, byStatus, bySeverity, rules] = await Promise.all([
    prisma.fraudAlert.groupBy({
      by: ['alert_type'],
      _count: true,
      orderBy: { alert_type: 'asc' },
    }),
    prisma.fraudAlert.groupBy({
      by: ['status'],
      _count: true,
      orderBy: { status: 'asc' },
    }),
    prisma.fraudAlert.groupBy({
      by: ['severity'],
      _count: true,
    }),
    prisma.fraudRule.findMany({ orderBy: { name: 'asc' } }),
  ]);

  const severityBands = [
    { band: 'low (0–39)', min: 0, max: 39, count: 0 },
    { band: 'medium (40–69)', min: 40, max: 69, count: 0 },
    { band: 'high (70–100)', min: 70, max: 100, count: 0 },
  ];
  for (const s of bySeverity) {
    const band = severityBands.find((b) => s.severity >= b.min && s.severity <= b.max);
    if (band) band.count += s._count;
  }

  return {
    byType,
    byStatus,
    bySeverity: severityBands,
    rules: rules.map((r) => ({ id: r.id, name: r.name, rule_type: r.rule_type, is_active: r.is_active, threshold: r.threshold })),
  };
  });
}

// ---- At-risk users (highest severity open alerts) ----

export async function getAtRiskUsers(limit = 10) {
  // Module 20 — platform-wide at-risk list (admin console).
  return withTenantContext(fraudPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const alerts = await prisma.fraudAlert.findMany({
    where: { status: { in: ['PENDING_REVIEW', 'INVESTIGATING'] } },
    include: { target_user: { select: { id: true, email: true, first_name: true, last_name: true, account_status: true } } },
    orderBy: { severity: 'desc' },
    take: limit,
  });

  const users = new Map<number, { user: unknown; alertCount: number; maxSeverity: number; openAlerts: number }>();
  for (const a of alerts) {
    const entry = users.get(a.target_user_id) ?? { user: a.target_user, alertCount: 0, maxSeverity: 0, openAlerts: 0 };
    entry.alertCount += 1;
    entry.openAlerts += 1;
    entry.maxSeverity = Math.max(entry.maxSeverity, a.severity);
    users.set(a.target_user_id, entry);
  }
  return [...users.values()]
    .sort((a, b) => b.maxSeverity - a.maxSeverity)
    .slice(0, limit);
  });
}

// ---- Rule management (enable/disable, thresholds) ----

export async function updateFraudRule(ruleId: number, data: { isActive?: boolean; threshold?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('fraud.service'), async (dbtx) => {
  const prisma = dbtx;

  const rule = await prisma.fraudRule.findUnique({ where: { id: ruleId } });
  if (!rule) throw createError(404, 'NOT_FOUND', 'Fraud rule not found');
  return prisma.fraudRule.update({
    where: { id: ruleId },
    data: {
      ...(data.isActive !== undefined ? { is_active: data.isActive } : {}),
      ...(data.threshold !== undefined ? { threshold: data.threshold } : {}),
    },
  });
  });}
