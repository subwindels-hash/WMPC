// ============================================================
// Nigerian services — provider health + go-live certification. PURE.
//
// Two long-standing gaps close here:
//
//  • §15 "Provider health feed": ProviderHealthMetric rows existed and were
//    already consumed by payment routing (smartProviderScore), but NOTHING
//    wrote them for the Nigerian service providers — recorded telemetry with
//    no writer is as dead as telemetry with no reader. These functions turn
//    real order outcomes into the health rows the routing/alert layer reads.
//
//  • §13 "Certification readiness": the go-live checklist lived in prose in
//    NIGERIAN_SERVICES.md, so nobody could answer "are we ready?" without
//    reading a document and guessing. It is now derived from live state.
// ============================================================

export interface OrderOutcomeSample {
  provider: string;
  status: string;
  latencyMs?: number | null;
  errorCode?: string | null;
  createdAt: Date | string;
}

export interface ProviderHealthRollup {
  provider: string;
  period: string;
  total: number;
  succeeded: number;
  failed: number;
  pending: number;
  successRate: number;
  failureRate: number;
  availability: number;
  avgLatencyMs: number | null;
  errorTypes: Array<{ code: string; count: number }>;
}

/** Hour-resolution period key (UTC), matching the payment-side convention. */
export function healthPeriodKey(when: Date | string = new Date()): string {
  const date = new Date(when);
  const iso = date.toISOString();
  return `${iso.slice(0, 13)}:00`; // 2026-08-19T14:00
}

const SUCCESS_STATUSES = new Set(['SUCCESS']);
const FAILURE_STATUSES = new Set(['FAILED', 'REFUNDED']);

/**
 * Aggregate raw order outcomes into one health row per provider.
 *
 * Deliberate choices:
 *  • PENDING/PROCESSING orders are counted in `total` but excluded from the
 *    rate denominators — an in-flight order is not yet evidence of anything,
 *    and counting it as a failure would make every busy hour look broken.
 *  • A provider with no completed orders reports 100% (not 0%): absence of
 *    evidence must not look like total failure to the routing layer.
 *  • `availability` distinguishes "the provider answered" from "the order
 *    succeeded" — a declined top-up is a healthy provider, a timeout is not.
 */
export function rollupProviderHealth(samples: OrderOutcomeSample[], period = healthPeriodKey()): ProviderHealthRollup[] {
  const byProvider = new Map<string, OrderOutcomeSample[]>();
  for (const sample of samples) {
    const provider = String(sample.provider ?? 'UNKNOWN').toUpperCase();
    byProvider.set(provider, [...(byProvider.get(provider) ?? []), sample]);
  }

  return [...byProvider.entries()].map(([provider, rows]) => {
    const succeeded = rows.filter((row) => SUCCESS_STATUSES.has(String(row.status))).length;
    const failed = rows.filter((row) => FAILURE_STATUSES.has(String(row.status))).length;
    const pending = rows.length - succeeded - failed;
    const settled = succeeded + failed;

    const latencies = rows
      .map((row) => Number(row.latencyMs))
      .filter((value) => Number.isFinite(value) && value > 0);

    const errorCounts = new Map<string, number>();
    for (const row of rows) {
      if (!row.errorCode) continue;
      const code = String(row.errorCode).slice(0, 60);
      errorCounts.set(code, (errorCounts.get(code) ?? 0) + 1);
    }

    // Transport-level failures (timeouts / unreachable) are what "availability"
    // measures; a provider that answered with a decline is still available.
    const unreachable = rows.filter((row) => {
      const code = String(row.errorCode ?? '').toUpperCase();
      return code.includes('TIMEOUT') || code.includes('NETWORK') || code.includes('UNCERTAIN') || code.includes('UNREACHABLE');
    }).length;

    return {
      provider,
      period,
      total: rows.length,
      succeeded,
      failed,
      pending,
      successRate: settled === 0 ? 100 : Math.round((succeeded / settled) * 10_000) / 100,
      failureRate: settled === 0 ? 0 : Math.round((failed / settled) * 10_000) / 100,
      availability: rows.length === 0 ? 100 : Math.round(((rows.length - unreachable) / rows.length) * 10_000) / 100,
      avgLatencyMs: latencies.length === 0 ? null : Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length),
      errorTypes: [...errorCounts.entries()]
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }).sort((a, b) => a.provider.localeCompare(b.provider));
}

/** Health severity for the alert dashboard. Thresholds are the operable part. */
export function healthSeverity(rollup: Pick<ProviderHealthRollup, 'successRate' | 'availability' | 'total'>): 'ok' | 'degraded' | 'critical' | 'idle' {
  if (rollup.total === 0) return 'idle';
  if (rollup.availability < 90 || rollup.successRate < 50) return 'critical';
  if (rollup.availability < 99 || rollup.successRate < 90) return 'degraded';
  return 'ok';
}

// ---- Go-live certification (§13) -----------------------------------------

export type CheckStatus = 'READY' | 'BLOCKED' | 'NOT_APPLICABLE' | 'ATTENTION';

export interface CertificationCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
  /** What a human must do — empty when the check is READY. */
  action?: string;
}

export interface ProviderCertificationInput {
  provider: string;
  configured: boolean;
  enabled: boolean;
  sandboxOnly: boolean;
  capabilities: string[];
  health?: { successRate: number; availability: number; total: number } | null;
  lastSuccessAt?: Date | string | null;
}

/**
 * Turn one provider's live state into certification checks. This is the
 * honest version of a checklist: it cannot be ticked by editing a document,
 * only by the system actually being in the required state.
 */
export function certifyProvider(input: ProviderCertificationInput): CertificationCheck[] {
  const checks: CertificationCheck[] = [];
  const name = input.provider;

  checks.push(
    input.configured
      ? { id: `${name}.credentials`, label: `${name}: credentials stored`, status: 'READY', detail: 'Encrypted credentials are present and decryptable' }
      : { id: `${name}.credentials`, label: `${name}: credentials stored`, status: 'BLOCKED', detail: 'No usable credentials', action: `Add ${name} API credentials in Admin → NG Services` }
  );

  checks.push(
    input.enabled
      ? { id: `${name}.enabled`, label: `${name}: enabled`, status: 'READY', detail: 'Adapter is enabled for live traffic' }
      : { id: `${name}.enabled`, label: `${name}: enabled`, status: 'BLOCKED', detail: 'Adapter is disabled', action: `Enable ${name} once its credentials are verified` }
  );

  checks.push(
    input.sandboxOnly
      ? { id: `${name}.environment`, label: `${name}: environment`, status: 'ATTENTION', detail: 'Pointing at the sandbox environment', action: 'Switch to the live environment after UAT sign-off' }
      : { id: `${name}.environment`, label: `${name}: environment`, status: 'READY', detail: 'Pointing at the live environment' }
  );

  if (!input.health || input.health.total === 0) {
    checks.push({
      id: `${name}.traffic`,
      label: `${name}: observed traffic`,
      status: 'BLOCKED',
      detail: 'No orders have been processed through this provider yet',
      action: 'Run UAT transactions so health data exists before go-live',
    });
  } else {
    const severity = healthSeverity({ ...input.health });
    checks.push({
      id: `${name}.traffic`,
      label: `${name}: observed health`,
      status: severity === 'ok' ? 'READY' : severity === 'degraded' ? 'ATTENTION' : 'BLOCKED',
      detail: `${input.health.total} order(s), ${input.health.successRate}% success, ${input.health.availability}% availability`,
      ...(severity === 'ok' ? {} : { action: 'Investigate provider errors before increasing traffic' }),
    });
  }

  checks.push(
    input.lastSuccessAt
      ? { id: `${name}.last_success`, label: `${name}: last successful order`, status: 'READY', detail: new Date(input.lastSuccessAt).toISOString() }
      : { id: `${name}.last_success`, label: `${name}: last successful order`, status: 'BLOCKED', detail: 'Never', action: 'Complete at least one end-to-end order' }
  );

  return checks;
}

export interface PlatformCertificationInput {
  nativeAiConfigured: boolean;
  streamIngestConfigured: boolean;
  objectStorageConfigured: boolean;
  tenantBackfillExecuted: boolean;
  stagingMigrationsVerified: boolean;
}

/**
 * Platform-level go-live checks that sit outside any one provider (the items
 * this repo has long tracked in prose: LLM key, stream ingest, storage,
 * legacy tenant backfill, staging migration run).
 */
export function certifyPlatform(input: PlatformCertificationInput): CertificationCheck[] {
  const row = (id: string, label: string, ok: boolean, readyDetail: string, blockedDetail: string, action: string): CertificationCheck =>
    ok
      ? { id, label, status: 'READY', detail: readyDetail }
      : { id, label, status: 'BLOCKED', detail: blockedDetail, action };

  return [
    row('platform.native_ai', 'WMPC AI Agent: native model runtime', input.nativeAiConfigured,
      'A private local Ollama inference endpoint is configured', 'The WMPC AI runtime endpoint is not configured',
      'Set WMPC_AI_PROVIDER and WMPC_AI_BASE_URL to the platform-managed inference service'),
    row('platform.stream_ingest', 'Live streaming: ingest endpoint', input.streamIngestConfigured,
      'STREAM_INGEST_BASE_URL is set', 'No ingest provider configured — streams cannot be published',
      'Provision an RTMP ingest provider and set STREAM_INGEST_BASE_URL'),
    row('platform.object_storage', 'Object storage', input.objectStorageConfigured,
      'Remote object storage is configured', 'Uploads are written to local disk',
      'Configure S3/R2 credentials before multi-node deployment'),
    row('platform.tenant_backfill', 'Legacy tenant backfill', input.tenantBackfillExecuted,
      'Backfill classification has been executed', 'Existing rows have no tenant attribution',
      'Run scripts/pg-evidence/backfill-classify.mjs against the production copy and sign off per table'),
    row('platform.staging_migrations', 'Staging migration run', input.stagingMigrationsVerified,
      'Migrations verified on a provisioned staging database', 'Migrations have never been applied to provisioned staging',
      'Provision staging PostgreSQL and run prisma migrate deploy + the negative tests'),
  ];
}

/** Overall readiness: BLOCKED wins over ATTENTION wins over READY. */
export function certificationSummary(checks: CertificationCheck[]): {
  status: CheckStatus; ready: number; attention: number; blocked: number; total: number;
} {
  const ready = checks.filter((check) => check.status === 'READY').length;
  const attention = checks.filter((check) => check.status === 'ATTENTION').length;
  const blocked = checks.filter((check) => check.status === 'BLOCKED').length;
  return {
    status: blocked > 0 ? 'BLOCKED' : attention > 0 ? 'ATTENTION' : 'READY',
    ready,
    attention,
    blocked,
    total: checks.length,
  };
}
