import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, PlatformFeatureStatus, PlatformFeatureLevel } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { FEATURE_CATALOG, FEATURE_KEYS, type CatalogEntry, type FeatureLevel, type FeatureStatus } from './platformFeatureControl.catalog.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Platform Feature Control System — central service
// ONE governance layer consumed by all modules:
//   if (await featureEnabled('vendor_settlement.automatic_bank_transfer')) { … }
//
// Design guarantees:
//  • Safe disable (§19): toggles stop NEW usage only — never mutate,
//    delete or back-date existing data (payments, wallets, ledger,
//    escrow, settlements stay intact).
//  • Financial safety (§20): financial features require reason +
//    explicit confirmation; every change writes an immutable audit row.
//  • Environments (§26): independent state per environment; production
//    writes require the override permission (route layer).
//  • Fail-open for UNREGISTERED keys at enforcement time (a typo in
//    consuming code must never break checkout), fail-closed (404) for
//    admin operations on unknown keys.
// ============================================================

// ------------------------------------------------------------
// Pure helpers (unit-tested, no DB)
// ------------------------------------------------------------

export const ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export function isEnvironment(v: unknown): v is Environment {
  return typeof v === 'string' && (ENVIRONMENTS as readonly string[]).includes(v);
}

/** Map NODE_ENV → control environment ('test' maps to development). */
export function currentEnvironment(nodeEnv: string | undefined = process.env.NODE_ENV): Environment {
  if (nodeEnv === 'production') return 'production';
  if (nodeEnv === 'staging') return 'staging';
  return 'development';
}

/** §19 — which statuses allow NEW usage of a capability. BETA is usable (limited rollout). */
export function usableForNewTransactions(status: FeatureStatus): boolean {
  return status === 'ENABLED' || status === 'BETA';
}

/** Depth-derived level unless explicitly overridden (INTEGRATION / SUB_FUNCTION). */
export function levelForKey(entry: { key: string; level?: FeatureLevel | string }): FeatureLevel {
  if (entry.level) return entry.level as FeatureLevel;
  const depth = entry.key.split('.').length;
  if (depth === 1) return 'MODULE';
  if (depth === 2) return 'FEATURE';
  if (depth === 3) return 'FUNCTION';
  return 'SUB_FUNCTION';
}

/** Parent key = longest existing prefix of the key within the catalog. */
export function parentKeyOf(key: string, catalogKeys: Set<string>): string | null {
  const parts = key.split('.');
  for (let i = parts.length - 1; i >= 1; i--) {
    const candidate = parts.slice(0, i).join('.');
    if (catalogKeys.has(candidate)) return candidate;
  }
  return null;
}

/**
 * Validate the catalog: unique keys, parents exist, explicit deps exist,
 * no dependency cycles (parent chain counts as a dependency edge).
 */
export function validateCatalog(entries: CatalogEntry[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const keys = new Set<string>();
  for (const e of entries) {
    if (keys.has(e.key)) errors.push(`duplicate key: ${e.key}`);
    keys.add(e.key);
    if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(e.key)) errors.push(`invalid key format: ${e.key}`);
  }
  const edges = new Map<string, string[]>();
  for (const e of entries) {
    const deps = [...(e.deps ?? [])];
    for (const d of deps) if (!keys.has(d)) errors.push(`${e.key} depends on unknown key: ${d}`);
    if (e.key.split('.').length > 1 && !parentKeyOf(e.key, keys)) errors.push(`orphan key (no parent in catalog): ${e.key}`);
    const parent = parentKeyOf(e.key, keys);
    edges.set(e.key, [...new Set([...(parent ? [parent] : []), ...deps])]);
  }
  // Cycle detection (DFS over dependency edges)
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (k: string, path: string[]): void => {
    if (done.has(k)) return;
    if (visiting.has(k)) {
      errors.push(`dependency cycle: ${[...path, k].join(' → ')}`);
      return;
    }
    visiting.add(k);
    for (const d of edges.get(k) ?? []) visit(d, [...path, k]);
    visiting.delete(k);
    done.add(k);
  };
  for (const k of keys) visit(k, []);
  return { valid: errors.length === 0, errors };
}

/**
 * Resolve schedule windows against `now`. Pure (unit-tested).
 * A past enable/disable event takes effect (latest past event wins over the
 * stored base status); the earliest future event is the pending change.
 */
export function applySchedule(
  baseStatus: FeatureStatus,
  scheduledEnableAt: Date | null,
  scheduledDisableAt: Date | null,
  now: Date
): { effective: FeatureStatus; pending: { status: FeatureStatus; at: Date } | null } {
  const events: Array<{ status: FeatureStatus; at: Date }> = [];
  if (scheduledEnableAt) events.push({ status: 'ENABLED', at: scheduledEnableAt });
  if (scheduledDisableAt) events.push({ status: 'DISABLED', at: scheduledDisableAt });
  const past = events.filter((e) => e.at.getTime() <= now.getTime()).sort((a, b) => b.at.getTime() - a.at.getTime());
  const future = events.filter((e) => e.at.getTime() > now.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime());
  return {
    effective: past.length > 0 ? past[0].status : baseStatus,
    pending: future.length > 0 ? future[0] : null,
  };
}

/** Validate a schedule request: at least one window, must be in the future (UTC). */
export function validateSchedule(
  enableAt: Date | null,
  disableAt: Date | null,
  now: Date
): { ok: boolean; message?: string } {
  if (!enableAt && !disableAt) return { ok: false, message: 'Provide enableAt, disableAt, or both' };
  if (enableAt && enableAt.getTime() <= now.getTime()) return { ok: false, message: 'enableAt must be in the future (UTC)' };
  if (disableAt && disableAt.getTime() <= now.getTime()) return { ok: false, message: 'disableAt must be in the future (UTC)' };
  if (enableAt && disableAt && enableAt.getTime() === disableAt.getTime()) {
    return { ok: false, message: 'enableAt and disableAt must differ' };
  }
  return { ok: true };
}

/**
 * §20 — financial safeguard gate for control-plane actions that reduce
 * availability of a financial capability. Requires reason + confirmation.
 */
export function financialGuardDecision(input: {
  isFinancial: boolean;
  action: 'ENABLE' | 'DISABLE' | 'SUSPEND' | 'MAINTENANCE' | 'SCHEDULE' | 'RESTORE' | 'BETA' | 'COMING_SOON';
  reason?: string | null;
  confirmation?: boolean;
  scheduledDisableAt?: Date | null;
}): { ok: boolean; message?: string } {
  const restrictive =
    input.action === 'DISABLE' ||
    input.action === 'SUSPEND' ||
    input.action === 'MAINTENANCE' ||
    (input.action === 'SCHEDULE' && Boolean(input.scheduledDisableAt));
  if (!input.isFinancial || !restrictive) return { ok: true };
  if (!input.reason || input.reason.trim().length < 3) {
    return { ok: false, message: 'Financial feature changes require a recorded reason (min 3 characters)' };
  }
  if (input.confirmation !== true) {
    return { ok: false, message: 'Financial feature changes require explicit confirmation (confirmation: true)' };
  }
  return { ok: true };
}

/**
 * Ancestor cascade: effective status of a key = its own scheduled-adjusted
 * status, unless the nearest non-usable ancestor blocks it. Precedence is
 * "first blocking ancestor walking up" — the closest control point wins.
 */
export function computeEffectiveStatus(
  key: string,
  parentOf: (k: string) => string | null,
  ownStatus: (k: string) => FeatureStatus | null
): { status: FeatureStatus; blockedBy: string | null } {
  const own = ownStatus(key);
  let cursor = parentOf(key);
  while (cursor) {
    const ancestor = ownStatus(cursor);
    if (ancestor && !usableForNewTransactions(ancestor)) {
      // A blocking ancestor outranks a deeper block but not a DISABLE/SUSPEND
      // at the feature itself — own non-usable status takes precedence for display.
      if (own && !usableForNewTransactions(own)) return { status: own, blockedBy: null };
      return { status: ancestor, blockedBy: cursor };
    }
    cursor = parentOf(cursor);
  }
  return { status: own ?? 'ENABLED', blockedBy: null };
}

/** All explicit + implicit (parent chain) dependencies of a catalog entry. */
export function dependencyClosureOf(key: string, entries: CatalogEntry[]): string[] {
  const keys = new Set(entries.map((e) => e.key));
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const result: string[] = [];
  const visit = (k: string): void => {
    const e = byKey.get(k);
    if (!e) return;
    const parent = parentKeyOf(k, keys);
    const deps = [...(parent ? [parent] : []), ...(e.deps ?? [])];
    for (const d of deps) {
      if (!result.includes(d)) {
        result.push(d);
        visit(d);
      }
    }
  };
  visit(key);
  return result.filter((d) => d !== key);
}

/** Keys that (transitively) depend on `key` — used for §18 dependency warnings. */
export function findDependents(key: string, entries: CatalogEntry[]): string[] {
  return entries.filter((e) => e.key !== key && dependencyClosureOf(e.key, entries).includes(key)).map((e) => e.key);
}

/** Allowed direct status writes (SCHEDULED is derived, never set directly). */
export function assertDirectStatus(v: unknown): FeatureStatus {
  const allowed = ['ENABLED', 'DISABLED', 'SUSPENDED', 'MAINTENANCE', 'BETA', 'COMING_SOON'];
  if (typeof v !== 'string' || !allowed.includes(v)) {
    throw createError(400, 'INVALID_STATUS', `status must be one of: ${allowed.join(', ')} (SCHEDULED is derived from schedule windows)`);
  }
  return v as FeatureStatus;
}

// ------------------------------------------------------------
// Types for DB reads/writes
// ------------------------------------------------------------

export interface FeatureStatusView {
  key: string;
  name: string;
  description: string | null;
  module: string;
  parentKey: string | null;
  level: FeatureLevel;
  isFinancial: boolean;
  dependencies: string[];
  dependents: string[];
  environment: Environment;
  status: FeatureStatus;            // stored (base) status
  effectiveStatus: FeatureStatus;   // after schedule + ancestor cascade
  displayStatus: FeatureStatus;     // SCHEDULED when a window is pending
  blockedBy: string | null;
  pendingSchedule: { status: FeatureStatus; at: Date } | null;
  scheduledEnableAt: Date | null;
  scheduledDisableAt: Date | null;
  previousStatus: FeatureStatus | null;
  reason: string | null;
  notes: string | null;
  changedBy: number | null;
  changedByName: string | null;
  changedAt: Date | null;
}

export interface ControlContext {
  adminId?: number | null;
  adminName?: string | null;
  reason?: string | null;
  notes?: string | null;
  ip?: string | null;
  device?: string | null;
  ticket?: string | null;
  confirmation?: boolean;      // §20 financial explicit confirmation
  confirmDependents?: boolean; // §18 critical-dependency confirmation
  source?: string;             // 'admin_ui' | 'api' | 'scheduler' | 'seed'
}

// ------------------------------------------------------------
// Short-TTL read cache (invalidated on every control-plane write)
// ------------------------------------------------------------

const CACHE_TTL_MS = 15_000;
let cache: { at: number; rows: Map<string, Map<Environment, { status: FeatureStatus; enableAt: Date | null; disableAt: Date | null }>> } | null = null;

export function clearFeatureControlCache(): void {
  cache = null;
}

type RegistryRow = {
  id: number;
  key: string;
  name: string;
  description: string | null;
  module: string;
  parent_key: string | null;
  level: PlatformFeatureLevel;
  is_financial: boolean;
  dependencies: unknown;
  default_status: PlatformFeatureStatus;
  states: Array<{ environment: string; status: PlatformFeatureStatus; scheduled_enable_at: Date | null; scheduled_disable_at: Date | null }>;
};

async function loadRegistry(): Promise<RegistryRow[]> {
  return prisma.platformFeature.findMany({
    include: {
      states: {
        select: { environment: true, status: true, scheduled_enable_at: true, scheduled_disable_at: true },
      },
    },
  }) as unknown as RegistryRow[];
}

async function stateSnapshot(): Promise<Map<string, Map<Environment, { status: FeatureStatus; enableAt: Date | null; disableAt: Date | null }>>> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.rows;
  const rows = await loadRegistry();
  const map = new Map<string, Map<Environment, { status: FeatureStatus; enableAt: Date | null; disableAt: Date | null }>>();
  for (const r of rows) {
    const envMap = new Map<Environment, { status: FeatureStatus; enableAt: Date | null; disableAt: Date | null }>();
    for (const env of ENVIRONMENTS) {
      const st = r.states.find((s) => s.environment === env);
      envMap.set(env, {
        status: (st?.status ?? r.default_status) as FeatureStatus,
        enableAt: st?.scheduled_enable_at ?? null,
        disableAt: st?.scheduled_disable_at ?? null,
      });
    }
    map.set(r.key, envMap);
  }
  cache = { at: Date.now(), rows: map };
  return map;
}

/** Scheduled-adjusted own status for a key in one environment. */
function ownScheduledStatus(
  snapshot: Map<string, Map<Environment, { status: FeatureStatus; enableAt: Date | null; disableAt: Date | null }>>,
  key: string,
  env: Environment,
  now: Date
): FeatureStatus | null {
  const e = snapshot.get(key)?.get(env);
  if (!e) return null;
  return applySchedule(e.status, e.enableAt, e.disableAt, now).effective;
}

// ------------------------------------------------------------
// Module-facing read API (§24)
// ------------------------------------------------------------

const warnedUnknownKeys = new Set<string>();

/**
 * Is a capability available for NEW usage right now?
 * Unknown (unregistered) keys fail OPEN by design — a missing registry row
 * must never break a running financial flow; control-plane ops fail closed.
 */
export async function featureEnabled(key: string, env: Environment = currentEnvironment()): Promise<boolean> {
  const snapshot = await stateSnapshot();
  const byKey = new Map(FEATURE_CATALOG.map((e) => [e.key, e]));
  if (!byKey.has(key)) {
    if (!warnedUnknownKeys.has(key)) {
      warnedUnknownKeys.add(key);
      console.warn(`[feature-control] unknown key queried (fail-open): ${key}`);
    }
    return true;
  }
  const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
  const now = new Date();
  const result = computeEffectiveStatus(
    key,
    (k) => parentKeyOf(k, keys),
    (k) => ownScheduledStatus(snapshot, k, env, now)
  );
  return usableForNewTransactions(result.status);
}

/** Effective status detail for a key (null when unregistered). */
export async function featureStatusDetail(key: string, env: Environment = currentEnvironment()): Promise<{ status: FeatureStatus; blockedBy: string | null } | null> {
  const snapshot = await stateSnapshot();
  const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
  if (!keys.has(key)) return null;
  const now = new Date();
  return computeEffectiveStatus(
    key,
    (k) => parentKeyOf(k, keys),
    (k) => ownScheduledStatus(snapshot, k, env, now)
  );
}

/** Throw 423 FEATURE_DISABLED when a capability is not usable for new transactions. */
export async function assertFeatureEnabled(key: string, env: Environment = currentEnvironment()): Promise<void> {
  const ok = await featureEnabled(key, env);
  if (!ok) {
    const detail = await featureStatusDetail(key, env);
    throw createError(423, 'FEATURE_DISABLED', `Feature '${key}' is currently ${detail?.status ?? 'DISABLED'} — new usage is blocked; existing records are unaffected`, {
      feature: key,
      status: detail?.status ?? 'DISABLED',
      blockedBy: detail?.blockedBy ?? null,
    });
  }
}

// ------------------------------------------------------------
// Registry seeding (idempotent) + lazy state rows
// ------------------------------------------------------------

/** Seed/refresh the registry from the typed catalog. Idempotent; safe at boot. */
export async function seedFeatureRegistry(): Promise<{ created: number; updated: number }> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('platformFeatureControl.service'), async (dbtx) => {
  const prisma = dbtx;

  const check = validateCatalog(FEATURE_CATALOG);
  if (!check.valid) {
    // Never boot a broken governance registry
    throw new Error(`[feature-control] catalog invalid: ${check.errors.join(' | ')}`);
  }
  const catalogKeys = new Set(FEATURE_CATALOG.map((e) => e.key));
  let created = 0;
  let updated = 0;
  for (let i = 0; i < FEATURE_CATALOG.length; i++) {
    const e = FEATURE_CATALOG[i];
    const data = {
      name: e.name,
      description: e.description ?? null,
      module: e.key.split('.')[0],
      parent_key: parentKeyOf(e.key, catalogKeys),
      level: levelForKey(e) as PlatformFeatureLevel,
      is_financial: e.financial ?? false,
      dependencies: (e.deps ?? []) as never,
      sort_order: i,
    };
    const existing = await prisma.platformFeature.findUnique({ where: { key: e.key }, select: { id: true } });
    if (existing) {
      await prisma.platformFeature.update({ where: { key: e.key }, data });
      updated++;
    } else {
      await prisma.platformFeature.create({ data: { key: e.key, ...data } });
      created++;
    }
  }
  return { created, updated };
  });}

/** Ensure a state row exists for (feature, env); defaults from registry. */
async function ensureState(featureId: number, env: Environment) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('platformFeatureControl.service'), async (dbtx) => {
  const prisma = dbtx;

  const feature = await prisma.platformFeature.findUnique({ where: { id: featureId } });
  if (!feature) throw createError(404, 'FEATURE_NOT_FOUND', 'Feature not found in registry');
  return prisma.platformFeatureState.upsert({
    where: { feature_id_environment: { feature_id: featureId, environment: env } },
    update: {},
    create: {
      feature_id: featureId,
      environment: env,
      status: feature.default_status,
    },
  });
  });}

// ------------------------------------------------------------
// Control-plane reads (Super Admin UI)
// ------------------------------------------------------------

function toView(
  feature: {
    id: number; key: string; name: string; description: string | null; module: string;
    parent_key: string | null; level: PlatformFeatureLevel; is_financial: boolean;
    dependencies: unknown; default_status: PlatformFeatureStatus;
    states: Array<{
      environment: string; status: PlatformFeatureStatus; previous_status: PlatformFeatureStatus | null;
      reason: string | null; notes: string | null; scheduled_enable_at: Date | null; scheduled_disable_at: Date | null;
      changed_by: number | null; changed_by_name: string | null; changed_at: Date;
    }>;
  },
  env: Environment,
  snapshot: Map<string, Map<Environment, { status: FeatureStatus; enableAt: Date | null; disableAt: Date | null }>>,
  keys: Set<string>,
  now: Date
): FeatureStatusView {
  const st = feature.states.find((s) => s.environment === env) ?? null;
  const base = (st?.status ?? feature.default_status) as FeatureStatus;
  const sched = applySchedule(base, st?.scheduled_enable_at ?? null, st?.scheduled_disable_at ?? null, now);
  const eff = computeEffectiveStatus(
    feature.key,
    (k) => parentKeyOf(k, keys),
    (k) => ownScheduledStatus(snapshot, k, env, now)
  );
  const explicitDeps = (feature.dependencies as string[] | null) ?? [];
  const deps = dependencyClosureOf(feature.key, FEATURE_CATALOG);
  return {
    key: feature.key,
    name: feature.name,
    description: feature.description,
    module: feature.module,
    parentKey: feature.parent_key,
    level: feature.level as FeatureLevel,
    isFinancial: feature.is_financial,
    dependencies: [...new Set([...explicitDeps, ...(feature.parent_key ? [feature.parent_key] : [])])].filter(Boolean),
    dependents: findDependents(feature.key, FEATURE_CATALOG),
    environment: env,
    status: base,
    effectiveStatus: eff.status,
    displayStatus: sched.pending ? 'SCHEDULED' : eff.status,
    blockedBy: eff.blockedBy,
    pendingSchedule: sched.pending,
    scheduledEnableAt: st?.scheduled_enable_at ?? null,
    scheduledDisableAt: st?.scheduled_disable_at ?? null,
    previousStatus: (st?.previous_status ?? null) as FeatureStatus | null,
    reason: st?.reason ?? null,
    notes: st?.notes ?? null,
    changedBy: st?.changed_by ?? null,
    changedByName: st?.changed_by_name ?? null,
    changedAt: st?.changed_at ?? null,
  };
}

export async function listFeatures(
  env: Environment,
  filter: { module?: string; status?: string; q?: string } = {}
): Promise<FeatureStatusView[]> {
  const rows = await prisma.platformFeature.findMany({
    include: { states: true },
    orderBy: { sort_order: 'asc' },
  });
  const snapshot = await stateSnapshot();
  const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
  const now = new Date();
  let views = rows.map((r) => toView(r as never, env, snapshot, keys, now));
  if (filter.module) views = views.filter((v) => v.module === filter.module);
  if (filter.status) views = views.filter((v) => v.displayStatus === filter.status || v.effectiveStatus === filter.status);
  if (filter.q) {
    const q = filter.q.toLowerCase();
    views = views.filter((v) => v.key.toLowerCase().includes(q) || v.name.toLowerCase().includes(q));
  }
  return views;
}

export async function getFeature(key: string, env: Environment): Promise<FeatureStatusView> {
  const row = await prisma.platformFeature.findUnique({ where: { key }, include: { states: true } });
  if (!row) throw createError(404, 'FEATURE_NOT_FOUND', `Feature '${key}' is not registered in the platform catalog`);
  const snapshot = await stateSnapshot();
  const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
  return toView(row as never, env, snapshot, keys, new Date());
}

export function listModules(): Array<{ key: string; name: string }> {
  return FEATURE_CATALOG.filter((e) => !e.key.includes('.')).map((e) => ({ key: e.key, name: e.name }));
}

// ------------------------------------------------------------
// Control-plane writes (audited, safeguarded)
// ------------------------------------------------------------

/** Compute effective usability for every catalog key in one environment. */
async function usabilityMap(env: Environment): Promise<Map<string, boolean>> {
  const snapshot = await stateSnapshot();
  const keys = new Set(FEATURE_CATALOG.map((e) => e.key));
  const now = new Date();
  const map = new Map<string, boolean>();
  for (const e of FEATURE_CATALOG) {
    const eff = computeEffectiveStatus(
      e.key,
      (k) => parentKeyOf(k, keys),
      (k) => ownScheduledStatus(snapshot, k, env, now)
    );
    map.set(e.key, usableForNewTransactions(eff.status));
  }
  return map;
}

/**
 * Set a feature status in one environment. Validations:
 *  §2/§18 hierarchy + dependencies; §20 financial safeguard;
 *  §19 safe-disable (state-only write, no data mutation possible).
 */
export async function setFeatureStatus(
  key: string,
  env: Environment,
  statusInput: unknown,
  ctx: ControlContext
): Promise<FeatureStatusView> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const writtenKey = await withTenantContext(getServiceContext('platformFeatureControl.service'), async (dbtx) => {
  const prisma = dbtx;

  const status = assertDirectStatus(statusInput);
  if (!isEnvironment(env)) throw createError(400, 'INVALID_ENVIRONMENT', `environment must be one of: ${ENVIRONMENTS.join(', ')}`);
  const feature = await prisma.platformFeature.findUnique({ where: { key } });
  if (!feature) throw createError(404, 'FEATURE_NOT_FOUND', `Feature '${key}' is not registered in the platform catalog`);

  const action =
    status === 'ENABLED' ? 'ENABLE'
    : status === 'DISABLED' ? 'DISABLE'
    : status === 'SUSPENDED' ? 'SUSPEND'
    : status === 'MAINTENANCE' ? 'MAINTENANCE'
    : status === 'BETA' ? 'BETA'
    : 'COMING_SOON';

  // §20 financial safeguard
  const guard = financialGuardDecision({ isFinancial: feature.is_financial, action, reason: ctx.reason, confirmation: ctx.confirmation });
  if (!guard.ok) throw createError(400, 'FINANCIAL_CONFIRMATION_REQUIRED', guard.message!);

  const usable = await usabilityMap(env);

  // §18 enabling: every dependency must currently be usable
  if (action === 'ENABLE' || action === 'BETA') {
    const deps = dependencyClosureOf(key, FEATURE_CATALOG);
    const disabledDeps = deps.filter((d) => usable.get(d) === false);
    if (disabledDeps.length > 0) {
      throw createError(409, 'FEATURE_DEPENDENCY_DISABLED', `Cannot enable '${key}' — it depends on disabled features`, {
        feature: key,
        disabledDependencies: disabledDeps,
      });
    }
  }

  // §18 disabling: warn on active dependents, require explicit confirmation
  if (action === 'DISABLE' || action === 'SUSPEND' || action === 'MAINTENANCE') {
    const activeDependents = findDependents(key, FEATURE_CATALOG).filter((d) => usable.get(d) === true);
    if (activeDependents.length > 0 && ctx.confirmDependents !== true) {
      throw createError(409, 'FEATURE_HAS_DEPENDENTS', `'${key}' has active dependents — confirm to proceed (no silent broken configurations)`, {
        feature: key,
        activeDependents,
        requiresConfirmation: true,
      });
    }
  }

  const previous = await ensureState(feature.id, env);
  // Sequential on the tenant-scoped tx (was array-form $transaction).

  await prisma.platformFeatureState.update({
      where: { feature_id_environment: { feature_id: feature.id, environment: env } },
      data: {
        status: status as PlatformFeatureStatus,
        previous_status: previous.status,
        reason: ctx.reason ?? null,
        notes: ctx.notes ?? null,
        changed_by: ctx.adminId ?? null,
        changed_by_name: ctx.adminName ?? null,
        changed_at: new Date(),
        scheduled_enable_at: null, // manual change wins over pending schedule
        scheduled_disable_at: null,
      },
    });

  await appendRealtimeEvent(prisma, {
    eventType: 'settings.updated', entityType: 'feature_flag', entityId: feature.id,
    roles: ['SUPER_ADMIN'], publicAudience: false,
    payload: { key, environment: env, status },
  });
  await prisma.platformFeatureAudit.create({
      data: {
        feature_id: feature.id,
        environment: env,
        action,
        previous_status: previous.status,
        new_status: status,
        admin_id: ctx.adminId ?? null,
        admin_name: ctx.adminName ?? null,
        reason: ctx.reason ?? null,
        notes: ctx.notes ?? null,
        ip_address: ctx.ip ?? null,
        device_info: ctx.device ?? null,
        ticket_ref: ctx.ticket ?? null,
      },
    });
  return key;
  });
  // The read cache must be dropped AFTER the transaction commits. `getFeature`
  // reads through the module-level client, i.e. a different connection from
  // `dbtx`, so a post-write read issued inside the still-open transaction saw
  // the OLD row and then cached it for CACHE_TTL_MS. The admin toggled a
  // control and the API answered "ENABLED" (and every read for the next 15s
  // agreed) while enforcement kept honouring the stale snapshot too.
  clearFeatureControlCache();
  return getFeature(writtenKey, env);
}

/** §17 schedule enable/disable windows (UTC, server-side). */
export async function scheduleFeature(
  key: string,
  env: Environment,
  input: { enableAt?: Date | null; disableAt?: Date | null },
  ctx: ControlContext
): Promise<FeatureStatusView> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const writtenKey = await withTenantContext(getServiceContext('platformFeatureControl.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!isEnvironment(env)) throw createError(400, 'INVALID_ENVIRONMENT', `environment must be one of: ${ENVIRONMENTS.join(', ')}`);
  const feature = await prisma.platformFeature.findUnique({ where: { key } });
  if (!feature) throw createError(404, 'FEATURE_NOT_FOUND', `Feature '${key}' is not registered in the platform catalog`);

  const enableAt = input.enableAt ?? null;
  const disableAt = input.disableAt ?? null;
  const check = validateSchedule(enableAt, disableAt, new Date());
  if (!check.ok) throw createError(400, 'INVALID_SCHEDULE', check.message!);

  const guard = financialGuardDecision({
    isFinancial: feature.is_financial,
    action: 'SCHEDULE',
    reason: ctx.reason,
    confirmation: ctx.confirmation,
    scheduledDisableAt: disableAt,
  });
  if (!guard.ok) throw createError(400, 'FINANCIAL_CONFIRMATION_REQUIRED', guard.message!);

  if (disableAt) {
    const usable = await usabilityMap(env);
    const activeDependents = findDependents(key, FEATURE_CATALOG).filter((d) => usable.get(d) === true);
    if (activeDependents.length > 0 && ctx.confirmDependents !== true) {
      throw createError(409, 'FEATURE_HAS_DEPENDENTS', `'${key}' has active dependents — confirm to schedule its deactivation`, {
        feature: key,
        activeDependents,
        requiresConfirmation: true,
      });
    }
  }

  const previous = await ensureState(feature.id, env);
  // Sequential on the tenant-scoped tx (was array-form $transaction).

  await prisma.platformFeatureState.update({
      where: { feature_id_environment: { feature_id: feature.id, environment: env } },
      data: {
        scheduled_enable_at: enableAt,
        scheduled_disable_at: disableAt,
        reason: ctx.reason ?? null,
        notes: ctx.notes ?? null,
        changed_by: ctx.adminId ?? null,
        changed_by_name: ctx.adminName ?? null,
        changed_at: new Date(),
      },
    });

  await prisma.platformFeatureAudit.create({
      data: {
        feature_id: feature.id,
        environment: env,
        action: 'SCHEDULE',
        previous_status: previous.status,
        new_status: 'SCHEDULED',
        admin_id: ctx.adminId ?? null,
        admin_name: ctx.adminName ?? null,
        reason: ctx.reason ?? null,
        notes: ctx.notes ?? null,
        ip_address: ctx.ip ?? null,
        device_info: ctx.device ?? null,
        ticket_ref: ctx.ticket ?? null,
      },
    });
  return key;
  });
  // The read cache must be dropped AFTER the transaction commits. `getFeature`
  // reads through the module-level client, i.e. a different connection from
  // `dbtx`, so a post-write read issued inside the still-open transaction saw
  // the OLD row and then cached it for CACHE_TTL_MS. The admin toggled a
  // control and the API answered "ENABLED" (and every read for the next 15s
  // agreed) while enforcement kept honouring the stale snapshot too.
  clearFeatureControlCache();
  return getFeature(writtenKey, env);
}

/** Restore the previous configuration (one-step rollback). */
export async function restoreFeature(key: string, env: Environment, ctx: ControlContext): Promise<FeatureStatusView> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const writtenKey = await withTenantContext(getServiceContext('platformFeatureControl.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!isEnvironment(env)) throw createError(400, 'INVALID_ENVIRONMENT', `environment must be one of: ${ENVIRONMENTS.join(', ')}`);
  const feature = await prisma.platformFeature.findUnique({ where: { key } });
  if (!feature) throw createError(404, 'FEATURE_NOT_FOUND', `Feature '${key}' is not registered in the platform catalog`);
  const current = await ensureState(feature.id, env);
  if (!current.previous_status) {
    throw createError(409, 'NOTHING_TO_RESTORE', `Feature '${key}' has no previous configuration to restore`);
  }
  // Sequential on the tenant-scoped tx (was array-form $transaction).

  await prisma.platformFeatureState.update({
      where: { feature_id_environment: { feature_id: feature.id, environment: env } },
      data: {
        status: current.previous_status,
        previous_status: current.status,
        reason: ctx.reason ?? 'Restored previous configuration',
        notes: ctx.notes ?? null,
        changed_by: ctx.adminId ?? null,
        changed_by_name: ctx.adminName ?? null,
        changed_at: new Date(),
        scheduled_enable_at: null,
        scheduled_disable_at: null,
      },
    });

  await prisma.platformFeatureAudit.create({
      data: {
        feature_id: feature.id,
        environment: env,
        action: 'RESTORE',
        previous_status: current.status,
        new_status: current.previous_status,
        admin_id: ctx.adminId ?? null,
        admin_name: ctx.adminName ?? null,
        reason: ctx.reason ?? 'Restored previous configuration',
        notes: ctx.notes ?? null,
        ip_address: ctx.ip ?? null,
        device_info: ctx.device ?? null,
        ticket_ref: ctx.ticket ?? null,
      },
    });
  return key;
  });
  // The read cache must be dropped AFTER the transaction commits. `getFeature`
  // reads through the module-level client, i.e. a different connection from
  // `dbtx`, so a post-write read issued inside the still-open transaction saw
  // the OLD row and then cached it for CACHE_TTL_MS. The admin toggled a
  // control and the API answered "ENABLED" (and every read for the next 15s
  // agreed) while enforcement kept honouring the stale snapshot too.
  clearFeatureControlCache();
  return getFeature(writtenKey, env);
}

// ------------------------------------------------------------
// Audit reads (immutable — read-only by design)
// ------------------------------------------------------------

export async function auditForFeature(key: string, env: Environment, limit = 100) {
  const feature = await prisma.platformFeature.findUnique({ where: { key }, select: { id: true } });
  if (!feature) throw createError(404, 'FEATURE_NOT_FOUND', `Feature '${key}' is not registered in the platform catalog`);
  return prisma.platformFeatureAudit.findMany({
    where: { feature_id: feature.id, environment: env },
    orderBy: { created_at: 'desc' },
    take: Math.min(limit, 500),
  });
}

export async function auditFeed(env: Environment, limit = 200) {
  return prisma.platformFeatureAudit.findMany({
    where: { environment: env },
    include: { feature: { select: { key: true, name: true, module: true } } },
    orderBy: { created_at: 'desc' },
    take: Math.min(limit, 500),
  });
}

// ------------------------------------------------------------
// §17 scheduler materialization — flip due schedules, audited
// (lazy evaluation already protects reads; this keeps stored truth
//  and the audit trail complete)
// ------------------------------------------------------------

export async function materializeScheduledFeatures(now = new Date()): Promise<number> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('platformFeatureControl.service'), async (dbtx) => {
  const prisma = dbtx;

  const due = await prisma.platformFeatureState.findMany({
    where: {
      OR: [{ scheduled_enable_at: { lte: now } }, { scheduled_disable_at: { lte: now } }],
    },
    include: { feature: { select: { key: true } } },
  });
  let processed = 0;
  for (const st of due) {
    const events: Array<{ status: FeatureStatus; at: Date }> = [];
    if (st.scheduled_enable_at && st.scheduled_enable_at.getTime() <= now.getTime()) events.push({ status: 'ENABLED', at: st.scheduled_enable_at });
    if (st.scheduled_disable_at && st.scheduled_disable_at.getTime() <= now.getTime()) events.push({ status: 'DISABLED', at: st.scheduled_disable_at });
    if (events.length === 0) continue;
    events.sort((a, b) => b.at.getTime() - a.at.getTime());
    const target = events[0].status;
    const pastEnable = st.scheduled_enable_at && st.scheduled_enable_at.getTime() <= now.getTime();
    const pastDisable = st.scheduled_disable_at && st.scheduled_disable_at.getTime() <= now.getTime();
    if ((st.status as FeatureStatus) !== target) {
      // Sequential on the tenant-scoped tx (was array-form $transaction).

      await prisma.platformFeatureState.update({
          where: { id: st.id },
          data: {
            status: target as PlatformFeatureStatus,
            previous_status: st.status,
            changed_by: null,
            changed_by_name: 'system:scheduler',
            changed_at: now,
            scheduled_enable_at: pastEnable ? null : st.scheduled_enable_at,
            scheduled_disable_at: pastDisable ? null : st.scheduled_disable_at,
          },
        });

      await prisma.platformFeatureAudit.create({
          data: {
            feature_id: st.feature_id,
            environment: st.environment,
            action: target === 'ENABLED' ? 'SCHEDULER_ENABLE' : 'SCHEDULER_DISABLE',
            previous_status: st.status,
            new_status: target,
            admin_name: 'system:scheduler',
            reason: 'Scheduled change became effective (UTC)',
          },
        });
      processed++;
    } else {
      // Same status — just consume the past window(s)
      await prisma.platformFeatureState.update({
        where: { id: st.id },
        data: {
          scheduled_enable_at: pastEnable ? null : st.scheduled_enable_at,
          scheduled_disable_at: pastDisable ? null : st.scheduled_disable_at,
        },
      });
    }
  }
  if (processed > 0) clearFeatureControlCache();
  return processed;
  });}

/** Boot hook: validate + seed registry, never crash the server. */
export async function initPlatformFeatureControl(): Promise<void> {
  try {
    const check = validateCatalog(FEATURE_CATALOG);
    if (!check.valid) {
      console.error(`[feature-control] catalog invalid: ${check.errors.join(' | ')}`);
      return;
    }
    const r = await seedFeatureRegistry();
    if (r.created > 0 || r.updated > 0) {
      console.log(`[feature-control] registry synced — ${FEATURE_CATALOG.length} features (${r.created} new, ${r.updated} refreshed)`);
    }
  } catch (err) {
    console.error('[feature-control] init failed (non-fatal):', (err as Error).message);
  }
}

export { FEATURE_KEYS };
