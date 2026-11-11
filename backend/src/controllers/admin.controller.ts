import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as adminService from '../services/admin.service.js';
import * as financialOverviewService from '../services/financialOverview.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { numberParam } from '../utils/queryParams.js';

// ---- Create Admin Account ----

const createAdminSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  roleName: z.enum(['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN']).default('ADMIN'),
});

export async function createAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createAdminSchema.parse(req.body);
    const admin = await adminService.createAdminAccount(req.user.userId, {
      email: data.email,
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      roleName: data.roleName,
    });
    successResponse(res, admin, 201);
  } catch (error) {
    next(error);
  }
}

// ---- List Admin Accounts ----

export async function listAdmins(req: Request, res: Response, next: NextFunction) {
  try {
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 20;
    const result = await adminService.listAdminAccounts(page, limit);
    successResponse(res, result.admins, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

// ---- Platform Stats ----

export async function getPlatformStats(req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await adminService.getPlatformStats();
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}

// ---- Financial Overview (Session 4, Steps 34–35) ----
// Enriches the existing Admin/Super Admin dashboards with a financial widget.

const financialOverviewQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export async function getFinancialOverview(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    financialOverviewService.assertAdmin(req.user.roleName);
    const query = financialOverviewQuerySchema.parse(req.query);
    const overview = await financialOverviewService.getFinancialOverview({
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
    successResponse(res, overview);
  } catch (error) {
    next(error);
  }
}

// ============================================================
// Session 6 — Admin extensions (Steps 53/54/56/58/61)
// Platform settings, email templates, financial reporting, audit log
// viewer + CSV export, system health.
// ============================================================

import * as platformSettingService from '../services/platformSetting.service.js';
import * as emailTemplateService from '../services/emailTemplate.service.js';
import * as adminReportingService from '../services/adminReporting.service.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';
import { withTenantContext } from '../config/database.js';
import { resolveAdminReadContext } from '../services/admin.service.js';

function requireAdmin(req: Request): void {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  if (req.user.roleName !== 'ADMIN' && req.user.roleName !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Admin only');
  }
}

// ---- Platform settings ----
const settingSchema = z.object({ value: z.record(z.string(), z.unknown()), category: z.string().optional() });

export async function getSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    successResponse(res, await platformSettingService.getAllSettings());
  } catch (e) { next(e); }
}

/**
 * Settings that have a dedicated, validated endpoint. The generic key-value
 * route accepts any JSON object, so letting it write these would bypass their
 * validation (for example, enabling the Meta Pixel with an arbitrary ID).
 */
const DEDICATED_SETTING_ROUTES: ReadonlyMap<string, string> = new Map([
  ['meta_pixel', 'PUT /api/v1/admin/meta-pixel'],
  ['google_ads', 'PUT /api/v1/admin/google-ads'],
  ['tiktok_pixel', 'PUT /api/v1/admin/tiktok-pixel'],
  // Platform-owned diagnostics blob feeding the TikTok admin view; never user-written.
  ['tiktok_pixel_diagnostics', 'GET /api/v1/admin/tiktok-pixel/diagnostics'],
  ['google_analytics', 'PUT /api/v1/admin/google-analytics'],
]);

export async function upsertSetting(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const dedicatedRoute = DEDICATED_SETTING_ROUTES.get(String(req.params.key).trim().toLowerCase());
    if (dedicatedRoute) {
      throw createError(400, 'RESERVED_SETTING_KEY', `This setting is managed through ${dedicatedRoute}`);
    }
    const data = settingSchema.parse(req.body);
    // Step 61 audit: capture the previous value so the change is reviewable.
    const previous = await platformSettingService.getSetting(req.params.key);
    const setting = await platformSettingService.upsertSetting(req.user!.userId, req.params.key, data.value, data.category);
    await recordAdminAudit(req.user!.userId, 'platform_setting_upsert', 'platform_setting', null, {
      key: req.params.key,
      previousValue: previous?.value ?? null,
      newValue: data.value,
      category: data.category,
    });
    successResponse(res, setting, 201);
  } catch (e) { next(e); }
}

// ---- Meta Pixel (marketing) ----
// Admin-controlled configuration for the four supported conversions. The
// request shape is strict and the service re-validates the Pixel ID; see
// services/metaPixel.service.ts for the full design.

export async function getMetaPixelSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { getMetaPixelAdminView } = await import('../services/metaPixel.service.js');
    successResponse(res, await getMetaPixelAdminView());
  } catch (e) { next(e); }
}

export async function updateMetaPixelSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { metaPixelSettingsInputSchema, updateMetaPixelSettings: update } = await import('../services/metaPixel.service.js');
    const input = metaPixelSettingsInputSchema.parse(req.body);
    successResponse(res, await update(req.user!.userId, input));
  } catch (e) { next(e); }
}

// ---- TikTok Pixel (marketing) ----
// Admin-controlled configuration for the eleven supported events and the
// diagnostics view. The request shape is strict and the service re-validates
// the Pixel ID; see services/tiktokPixel.service.ts for the full design.
// Configuration is administrator-only; the diagnostics view is read-only.

export async function getTikTokPixelSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { getTikTokPixelAdminView } = await import('../services/tiktokPixel.service.js');
    successResponse(res, await getTikTokPixelAdminView());
  } catch (e) { next(e); }
}

export async function updateTikTokPixelSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { tiktokPixelSettingsInputSchema, updateTikTokPixelSettings: update } = await import('../services/tiktokPixel.service.js');
    const input = tiktokPixelSettingsInputSchema.parse(req.body);
    successResponse(res, await update(req.user!.userId, input));
  } catch (e) { next(e); }
}

export async function getTikTokPixelDiagnostics(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { getTikTokPixelDiagnosticView } = await import('../services/tiktokPixel.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await getTikTokPixelDiagnosticView());
  } catch (e) { next(e); }
}

// ---- Google Analytics 4 (analytics) ----
// Admin-controlled configuration, the write-only service-account key for the
// reporting dashboard, "Test connection" and the reports themselves. The
// request shapes are strict and the services re-validate every identifier;
// see services/googleAnalytics.service.ts and
// services/googleAnalyticsReporting.service.ts for the full design. No handler
// here returns the service-account key or an access token.

async function googleAnalyticsAdminPayload() {
  const { getGoogleAnalyticsAdminView } = await import('../services/googleAnalytics.service.js');
  const { getGoogleAnalyticsCredentialStatus } = await import('../services/googleAnalyticsReporting.service.js');
  const [settings, credentials] = await Promise.all([getGoogleAnalyticsAdminView(), getGoogleAnalyticsCredentialStatus()]);
  return { ...settings, credentials };
}

export async function getGoogleAnalyticsSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    res.set('Cache-Control', 'no-store');
    successResponse(res, await googleAnalyticsAdminPayload());
  } catch (e) { next(e); }
}

export async function updateGoogleAnalyticsSettings(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { googleAnalyticsSettingsInputSchema, updateGoogleAnalyticsSettings: update } = await import('../services/googleAnalytics.service.js');
    const input = googleAnalyticsSettingsInputSchema.parse(req.body);
    await update(req.user!.userId, input);
    res.set('Cache-Control', 'no-store');
    successResponse(res, await googleAnalyticsAdminPayload());
  } catch (e) { next(e); }
}

// The key file is accepted as text and stored encrypted. It is never echoed back.
const googleAnalyticsCredentialsSchema = z.object({ serviceAccountJson: z.string().min(2).max(20_000) }).strict();

export async function saveGoogleAnalyticsCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { serviceAccountJson } = googleAnalyticsCredentialsSchema.parse(req.body);
    const { saveGoogleAnalyticsServiceAccount } = await import('../services/googleAnalyticsReporting.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await saveGoogleAnalyticsServiceAccount(req.user!.userId, serviceAccountJson));
  } catch (e) { next(e); }
}

export async function removeGoogleAnalyticsCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { removeGoogleAnalyticsServiceAccount } = await import('../services/googleAnalyticsReporting.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await removeGoogleAnalyticsServiceAccount(req.user!.userId));
  } catch (e) { next(e); }
}

export async function testGoogleAnalyticsConnection(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { testGoogleAnalyticsConnection: test, getGoogleAnalyticsCredentialStatus } = await import('../services/googleAnalyticsReporting.service.js');
    const result = await test(req.user!.userId);
    res.set('Cache-Control', 'no-store');
    successResponse(res, { ...result, settings: { ...result.settings, credentials: await getGoogleAnalyticsCredentialStatus() } });
  } catch (e) { next(e); }
}

const googleAnalyticsReportQuerySchema = z.object({ days: z.enum(['7', '28', '90']).default('28') }).strict();

export async function getGoogleAnalyticsReport(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { days } = googleAnalyticsReportQuerySchema.parse(req.query);
    const { getGoogleAnalyticsReport: report } = await import('../services/googleAnalyticsReporting.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await report(Number(days) as 7 | 28 | 90));
  } catch (e) { next(e); }
}

// ---- Email templates ----
const templateSchema = z.object({ subject: z.string().min(1), body: z.string().min(1), description: z.string().optional() });

export async function getEmailTemplates(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await emailTemplateService.listTemplates());
  } catch (e) { next(e); }
}

export async function upsertEmailTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const data = templateSchema.parse(req.body);
    // Step 61 audit: capture prior template subject for review.
    const previous = await withTenantContext(resolveAdminReadContext(), (tx) =>
      tx.emailTemplate.findUnique({ where: { name: req.params.name } }),
    );
    const tpl = await emailTemplateService.upsertTemplate(req.user!.userId, req.params.name, data.subject, data.body, data.description);
    await recordAdminAudit(req.user!.userId, 'email_template_upsert', 'email_template', tpl.id ?? null, {
      name: req.params.name,
      previousSubject: previous?.subject ?? null,
      newSubject: data.subject,
    });
    successResponse(res, tpl, 201);
  } catch (e) { next(e); }
}

// ---- Financial reporting ----
export async function getRevenueSeries(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const days = numberParam(req.query.days, 30, 1, 180);
    successResponse(res, await adminReportingService.revenueTimeSeries(days));
  } catch (e) { next(e); }
}

export async function getPayoutSummary(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    successResponse(res, await adminReportingService.payoutSummary());
  } catch (e) { next(e); }
}

export async function getTaxSummary(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const rate = numberParam(req.query.rate, 7.5, 0, 100);
    const days = numberParam(req.query.days, 30, 1, 365);
    successResponse(res, await adminReportingService.taxSummary(rate, days));
  } catch (e) { next(e); }
}

// ---- Audit log viewer + CSV export ----
export async function getAuditLog(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const page = numberParam(req.query.page, 1, 1, 100_000);
    const limit = numberParam(req.query.limit, 50, 1, 100);
    const where: Record<string, unknown> = {};
    if (typeof req.query.action_type === 'string') where.action_type = req.query.action_type;
    if (typeof req.query.entity_type === 'string') where.entity_type = req.query.entity_type;
    const [items, total] = await withTenantContext(resolveAdminReadContext(), (tx) =>
      Promise.all([
        tx.auditLog.findMany({ where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit }),
        tx.auditLog.count({ where }),
      ]),
    );
    successResponse(res, items, 200, { pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (e) { next(e); }
}

export async function exportAuditLogCsv(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const items = await withTenantContext(resolveAdminReadContext(), (tx) =>
      tx.auditLog.findMany({ orderBy: { created_at: 'desc' }, take: 5000 }),
    );
    const header = ['id', 'created_at', 'user_id', 'role', 'action_type', 'entity_type', 'entity_id', 'ip_address'];
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = items.map((a) =>
      [a.id, a.created_at.toISOString(), a.user_id ?? '', a.role ?? '', a.action_type, a.entity_type, a.entity_id ?? '', a.ip_address ?? ''].map(escape).join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="wmpc-audit-log.csv"');
    res.send(csv);
  } catch (e) { next(e); }
}

// ---- System health ----
export async function getSystemHealth(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const checks: Record<string, { ok: boolean; latencyMs?: number; note?: string }> = {};
    // DB
    const dbStart = Date.now();
    try {
      await withTenantContext(resolveAdminReadContext(), (tx) => tx.$queryRaw`SELECT 1`);
      checks.database = { ok: true, latencyMs: Date.now() - dbStart };
    } catch (err) {
      checks.database = { ok: false, note: 'database query failed' };
    }
    // Redis (optional — lazy connection from queue module). The queue client
    // runs with `maxRetriesPerRequest: null`, so a command issued while Redis
    // is down is buffered forever instead of failing — an un-deadlined
    // `ping()` hung this endpoint (and the reports/control-admin dashboards)
    // indefinitely. Race every queue probe against a deadline, exactly like
    // `withDeadline` in queue.ts.
    try {
      const mod = await import('../queue/queue.js').catch(() => ({}));
      const getConnection = (mod as { getRedisConnection?: () => unknown }).getRedisConnection;
      if (typeof getConnection === 'function') {
        const client = getConnection() as { ping?: () => Promise<string> } | null;
        if (client && typeof client.ping === 'function') {
          const rStart = Date.now();
          const timeoutMs = Number(process.env.QUEUE_COMMAND_TIMEOUT_MS ?? 2500);
          await Promise.race([
            client.ping(),
            new Promise((_, reject) => {
              const timer = setTimeout(
                () => reject(new Error(`redis ping timed out after ${timeoutMs}ms`)),
                timeoutMs,
              );
              if (typeof timer.unref === 'function') timer.unref();
            }),
          ]);
          checks.redis = { ok: true, latencyMs: Date.now() - rStart };
        } else {
          checks.redis = { ok: true, note: 'not connected (optional)' };
        }
      } else {
        checks.redis = { ok: true, note: 'queue module not loaded' };
      }
    } catch {
      checks.redis = { ok: true, note: 'redis unreachable (optional)' };
    }
    const allOk = Object.values(checks).every((c) => c.ok);
    successResponse(res, { status: allOk ? 'healthy' : 'degraded', checks });
  } catch (e) { next(e); }
}

// ---- Session 6 follow-up: queue status + DR/launch-readiness audit ----

export async function getQueueStatus(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { getQueueOperationsSnapshot } = await import('../queue/queue.js');
    try {
      const queues = await getQueueOperationsSnapshot();
      successResponse(res, { queues });
    } catch (error) {
      // Redis is optional outside production; say so instead of a generic 500.
      throw createError(503, 'QUEUE_UNAVAILABLE', `Queue telemetry is unavailable: ${(error as Error).message}`);
    }
  } catch (e) { next(e); }
}

const operationalQueueSchema = z.enum(['notifications', 'subscriptions', 'events', 'windelsEvents', 'financialEvents']);

export async function getDeadLetterJobs(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const queueKey = operationalQueueSchema.parse(req.params.queue);
    const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit);
    const { listDeadLetterJobs } = await import('../queue/queue.js');
    successResponse(res, { queue: queueKey, jobs: await listDeadLetterJobs(queueKey, limit) });
  } catch (e) { next(e); }
}

export async function replayDeadLetterJob(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const queueKey = operationalQueueSchema.parse(req.params.queue);
    const jobId = z.string().min(1).max(200).parse(req.params.jobId);
    const { replayDeadLetterJob: replay } = await import('../queue/queue.js');
    let job;
    try {
      job = await replay(queueKey, jobId);
    } catch (error) {
      const message = (error as Error).message;
      if (message === 'QUEUE_JOB_NOT_FOUND') throw createError(404, 'QUEUE_JOB_NOT_FOUND', 'Queue job not found');
      if (message.startsWith('QUEUE_JOB_NOT_FAILED:')) throw createError(409, 'QUEUE_JOB_NOT_FAILED', 'Only failed jobs can be replayed');
      throw error;
    }
    const { recordAdminAudit } = await import('../services/adminAudit.service.js');
    void recordAdminAudit(req.user?.userId, 'queue_dead_letter_replay', 'queue_job', null, { queue: queueKey, jobId }).catch((error) => {
      console.error('[queue-admin] replay audit failed:', (error as Error).message);
    });
    console.warn(`[queue-admin] user=${req.user?.userId} replayed queue=${queueKey} job=${jobId}`);
    successResponse(res, { queue: queueKey, replayed: job });
  } catch (e) { next(e); }
}

export async function getOperationsOverview(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const generatedAt = new Date();
    const databaseStartedAt = Date.now();
    let databaseReachable = false;
    try {
      await withTenantContext(resolveAdminReadContext(), (tx) => tx.$queryRaw`SELECT 1`);
      databaseReachable = true;
    } catch {
      databaseReachable = false;
    }
    const databaseLatencyMs = Date.now() - databaseStartedAt;

    let queues: Record<string, unknown> = {};
    let queueUnavailable = 0;
    let failedJobs = 0;
    try {
      const { getQueueOperationsSnapshot } = await import('../queue/queue.js');
      queues = await getQueueOperationsSnapshot();
      for (const value of Object.values(queues)) {
        const snapshot = value as { counts?: { failed?: number } };
        failedJobs += snapshot.counts?.failed ?? 0;
      }
    } catch {
      queueUnavailable = 5;
      queues = { unavailable: { error: 'Queue telemetry unavailable' } };
    }

    const [activeAlerts, activeCriticalAlerts, activeHighAlerts, criticalSupportTickets, openSupportTickets, providerRows] = databaseReachable
      ? await withTenantContext(resolveAdminReadContext(), (tx) =>
          Promise.all([
            tx.operationalAlert.findMany({ where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } }, orderBy: { created_at: 'desc' }, take: 20 }),
            tx.operationalAlert.count({ where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] }, severity: 'CRITICAL' } }),
            tx.operationalAlert.count({ where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] }, severity: 'HIGH' } }),
            tx.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] }, priority: 'CRITICAL' } }),
            tx.supportTicket.count({ where: { status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
            tx.providerHealthMetric.findMany({ orderBy: { created_at: 'desc' }, take: 200 }),
          ]),
        )
      : [[], 0, 0, 0, 0, []] as const;

    const latestProviders = new Map<string, { provider: string; availability: number; failureRate: number; latencyMs: number | null; period: string; recordedAt: Date }>();
    for (const row of providerRows) {
      if (!latestProviders.has(row.provider)) latestProviders.set(row.provider, {
        provider: row.provider,
        availability: Number(row.availability),
        failureRate: Number(row.failure_rate),
        latencyMs: row.avg_latency_ms,
        period: row.period,
        recordedAt: row.created_at,
      });
    }
    const { deriveOperationsStatus, isProviderDegraded } = await import('../services/operationsOverview.service.js');
    const providers = [...latestProviders.values()].map((provider) => ({ ...provider, degraded: isProviderDegraded(provider) }));
    const degradedProviders = providers.filter((provider) => provider.degraded).length;
    const health = deriveOperationsStatus({ databaseReachable, queueUnavailable, failedJobs, activeCriticalAlerts, activeHighAlerts, criticalSupportTickets, degradedProviders });

    successResponse(res, {
      generatedAt,
      status: health.status,
      reasons: health.reasons,
      database: { reachable: databaseReachable, latencyMs: databaseLatencyMs },
      queues,
      queueSummary: { failedJobs, unavailable: queueUnavailable },
      alerts: {
        active: activeAlerts.map((alert) => ({ id: alert.id, severity: alert.severity, source: alert.source, title: alert.title, description: alert.description, status: alert.status, createdAt: alert.created_at })),
        critical: activeCriticalAlerts,
        high: activeHighAlerts,
      },
      support: { open: openSupportTickets, critical: criticalSupportTickets },
      providers,
    });
  } catch (e) { next(e); }
}

export async function getLaunchReadiness(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    // DR + launch-readiness checklist gates over existing systems.
    const checks: Record<string, { ok: boolean; detail?: string }> = {};

    // DB + core counts
    let roleCount = 0;
    let flagCount = 0;
    let settingCount = 0;
    let tplCount = 0;
    try {
      const counts = await withTenantContext(resolveAdminReadContext(), async (tx) => {
        await tx.$queryRaw`SELECT 1`;
        const [users, roles, flags, settings, tpls] = await Promise.all([
          tx.user.count(),
          tx.role.count(),
          tx.featureFlag.count(),
          tx.platformSetting.count(),
          tx.emailTemplate.count(),
        ]);
        return { users, roles, flags, settings, tpls };
      });
      roleCount = counts.roles;
      flagCount = counts.flags;
      settingCount = counts.settings;
      tplCount = counts.tpls;
      checks.database = { ok: true, detail: `${counts.users} users` };
    } catch {
      checks.database = { ok: false, detail: 'database unreachable' };
    }

    // Seed (roles present)
    checks.seed = { ok: roleCount >= 5, detail: `${roleCount}/5 roles` };

    // Feature flags configured
    checks.featureFlags = { ok: true, detail: `${flagCount} flags` };

    // Platform settings seeded
    checks.platformSettings = { ok: settingCount >= 5, detail: `${settingCount} settings` };

    // Email templates
    checks.emailTemplates = { ok: true, detail: `${tplCount} templates` };

    // Session 12 — Step 125 location-module readiness gates: the headline of
    // this session is the Vendor Location Control completion checklist, so the
    // launch gate verifies the module's own prerequisites (hierarchy seeded +
    // the 4 migration feature flags for rollback). Pure `locationModuleReady`.
    try {
      const [countryCount, locationFlagCount, zoneRateCount] = await withTenantContext(resolveAdminReadContext(), (tx) =>
        Promise.all([
          tx.country.count(),
          tx.featureFlag.count({
            where: { key: { in: ['location_control_v1', 'geo_filtering_v1', 'geo_ip_detection_v1', 'region_pricing_v1'] } },
          }),
          tx.shippingZoneRate.count(),
        ]),
      );
      const { locationModuleReady } = await import('../services/location.service.js');
      checks.locationModule = {
        ok: locationModuleReady(countryCount, locationFlagCount),
        detail: `${countryCount} countries, ${locationFlagCount}/4 location flags, ${zoneRateCount} zone rates`,
      };
    } catch (err) {
      checks.locationModule = { ok: false, detail: 'location tables unreachable' };
    }

    // Queue (optional)
    try {
      const { getNotificationQueue } = await import('../queue/queue.js');
      const q = getNotificationQueue() as { getJobCounts?: () => Promise<unknown> } | null;
      checks.queue = q && typeof q.getJobCounts === 'function' ? { ok: true, detail: 'connected' } : { ok: true, detail: 'not connected (optional)' };
    } catch {
      checks.queue = { ok: true, detail: 'optional, not connected' };
    }

    const allOk = checks.database.ok && checks.seed.ok && checks.platformSettings.ok && (checks.locationModule?.ok ?? true);
    successResponse(res, { ready: allOk, checks });
  } catch (e) { next(e); }
}

// ---- Session 7 — content moderation + financial summary CSV ----

import * as moderationService from '../services/moderation.service.js';

export async function moderationQueueHandler(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    successResponse(res, await moderationService.moderationQueue());
  } catch (e) { next(e); }
}

const moderateReviewSchema = z.object({ action: z.enum(['PUBLISHED', 'HIDDEN', 'REJECTED']) });
const moderateMessageSchema = z.object({ action: z.enum(['CLEAN', 'FLAGGED', 'HIDDEN']) });

export async function adminModerateReview(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const data = moderateReviewSchema.parse(req.body);
    successResponse(res, await moderationService.moderateReview(Number(req.params.reviewId), data.action));
  } catch (e) { next(e); }
}

export async function adminModerateMessage(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const data = moderateMessageSchema.parse(req.body);
    successResponse(res, await moderationService.moderateMessage(Number(req.params.messageId), data.action, req.user!.userId));
  } catch (e) { next(e); }
}

export async function exportFinancialSummaryCsv(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const days = req.query.days ? Number(req.query.days) : 30;
    const orders = await withTenantContext(resolveAdminReadContext(), (tx) =>
      tx.order.findMany({
        where: { status: { notIn: ['CANCELLED'] } },
        orderBy: { created_at: 'desc' },
        take: 5000,
      }),
    );
    const header = ['order_number', 'created_at', 'status', 'currency', 'subtotal', 'discount_amount', 'shipping_fee', 'tax_amount', 'total_amount'];
    const escape = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = orders.map((o) =>
      [o.order_number, o.created_at.toISOString(), o.status, o.currency, String(o.subtotal), String(o.discount_amount), String(o.shipping_fee), String(o.tax_amount), String(o.total_amount)].map(escape).join(',')
    );
    void days;
    const csv = [header.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="wmpc-financial-summary.csv"');
    res.send(csv);
  } catch (e) { next(e); }
}

// ---- Session 7 follow-up — permissions matrix, retention, API usage ----

export async function getPermissionMatrix(_req: Request, res: Response, next: NextFunction) {
  try {
    // Route-level requireRoles enforces ADMIN/SUPER_ADMIN.
    const result = await adminService.getPermissionMatrix();
    successResponse(res, result);
  } catch (e) { next(e); }
}

export async function getRetentionCohorts(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const months = numberParam(req.query.months, 6, 1, 12);
    successResponse(res, await adminReportingService.getRetentionCohorts(months));
  } catch (e) { next(e); }
}

export async function getApiUsage(_req: Request, res: Response, next: NextFunction) {
  try {
    const { snapshotApiUsage, rollupApiUsage } = await import('../utils/apiUsage.js');
    const snapshot = snapshotApiUsage();
    successResponse(res, { rollup: rollupApiUsage(snapshot), topRoutes: snapshot.slice(0, 20) });
  } catch (e) { next(e); }
}

// ---- Session 8 — admin sweeps (auto-delete out-of-stock, abandoned cart) ----

export async function getAutoDeleteSetting(_req: Request, res: Response, next: NextFunction) {
  try {
    const { getSweepDays } = await import('../services/autoDelete.service.js');
    successResponse(res, { days: await getSweepDays() });
  } catch (e) { next(e); }
}

const autoDeleteSchema = z.object({ days: z.number().int().min(0).max(365) });
export async function setAutoDeleteSetting(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { days } = autoDeleteSchema.parse(req.body);
    const { setSweepDays } = await import('../services/autoDelete.service.js');
    const result = await setSweepDays(req.user!.userId, days);
    await recordAdminAudit(req.user!.userId, 'auto_delete_setting_update', 'platform_setting', null, { days });
    successResponse(res, result);
  } catch (e) { next(e); }
}

export async function sweepOutOfStock(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { sweepOutOfStock } = await import('../services/autoDelete.service.js');
    const result = (await sweepOutOfStock()) as Record<string, unknown>;
    await recordAdminAudit(req.user!.userId, 'sweep_out_of_stock', 'product', null, { result });
    successResponse(res, result);
  } catch (e) { next(e); }
}

export async function sweepAbandonedCarts(req: Request, res: Response, next: NextFunction) {
  try {
    requireAdmin(req);
    const { sweepAbandonedCarts } = await import('../services/cartRecovery.service.js');
    const result = (await sweepAbandonedCarts()) as Record<string, unknown>;
    await recordAdminAudit(req.user!.userId, 'sweep_abandoned_carts', 'cart_session', null, { result });
    successResponse(res, result);
  } catch (e) { next(e); }
}
