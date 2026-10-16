import { PrismaClient, ApplauseTargetType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import type { AppError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import { assertFeatureEnabled, FEATURE_KEYS } from './platformFeatureControl.service.js';
import { getPagination } from '../utils/pagination.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Marketplace Applause — Live Clap-to-Engage
//
// Viewers tap a floating applause button on eligible live streams, product
// showcase sessions and product pages. The client batches those taps and
// submits DELTAS; the server owns the total.
//
// Three properties the whole module is built around:
//
//  1. SERVER-AUTHORITATIVE COUNTS. A client never submits a total, only "I
//     tapped N more times", and N is clamped server-side. There is no code
//     path that lets a caller set a count.
//  2. IDEMPOTENT SUBMISSIONS. Every accepted submission carries a client
//     ref; the increment is a conditional UPDATE guarded on the previous
//     ref, so a retried or replayed request matches zero rows and adds
//     nothing. The counter therefore cannot drift after a network retry.
//  3. AGGREGATED WRITES. Taps are folded into one row per (content, user)
//     at write time — there is no per-tap row and no write per animation
//     frame.
//
// Applause is engagement, not money. Nothing in this module touches wallets,
// wallet_transactions, escrow, commissions or payment_transactions, and no
// applause value is readable by any settlement or ranking path here.
// ============================================================

// ------------------------------------------------------------------
// Tenant contexts
//
// Applause is a cross-tenant mall surface: anyone can applaud any vendor's
// stream. That splits into three read/write postures, following the doctrine
// already established for the other engagement surfaces:
//
//   • public reads (the counter a viewer sees) run under the platform
//     context, because the row may belong to any tenant — same posture as
//     `showLovePlatformContext` / `catalogPlatformContext`;
//   • writes are attributed to the CONTENT's own tenant (record-derived),
//     exactly like `recordProductView` (module 13). Attributing them to the
//     applauding viewer's tenant instead would split one stream's counter
//     across every tenant whose viewers watched it, and a viewer whose
//     tenant differed from the row's would silently fail the RLS WITH CHECK
//     and drop the engagement;
//   • admin/moderation reads span all tenants, so they use the platform
//     context.
//
// Every scoped call below uses `withFreshTenantContext`, never
// `withTenantContext`. The two differ exactly where it matters here:
// `withTenantContext` REUSES an enclosing transaction, and an enclosing
// transaction carries the CALLER's tenant GUC — so a platform-scoped read or
// a content-tenant write nested inside someone else's scope would silently
// run under the wrong `app.tenant_id`, and RLS would hide or reject the row.
// A fresh context guarantees the GUC matches the scope each call declares.
// ------------------------------------------------------------------

/** Public cross-tenant read posture — the mall-wide applause counter. */
export function applausePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'applause.public',
    requestId: undefined,
  };
}

/**
 * Write / owner-read posture for one piece of content. Engagement rows are
 * attributed to the content's own tenant so every applauding viewer — from
 * any tenant, or none — writes to the same row under one GUC scope.
 */
export function applauseWriteContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'applause.write',
    requestId: undefined,
  };
}

export async function resolveApplauseUserTenant(userId: number): Promise<number | null> {
  const u = await withFreshTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ------------------------------------------------------------------
// Targets
// ------------------------------------------------------------------

export const APPLAUSE_TARGET_TYPES = ['LIVE_STREAM', 'STREAM_SESSION', 'PRODUCT'] as const;
export type ApplauseTarget = (typeof APPLAUSE_TARGET_TYPES)[number];

export function isApplauseTarget(value: unknown): value is ApplauseTarget {
  return typeof value === 'string' && (APPLAUSE_TARGET_TYPES as readonly string[]).includes(value);
}

/**
 * Which content types currently accept applause.
 *
 * Configurable (APPLAUSE_ENABLED_TARGETS) so an operator can pull applause
 * off, say, product pages without a deploy. An unknown entry is rejected
 * rather than ignored: a typo'd target list that silently enabled nothing
 * would look identical to applause being turned off.
 */
export function configuredApplauseTargets(raw?: string): ApplauseTarget[] {
  const source = (raw ?? env.APPLAUSE_ENABLED_TARGETS ?? '').trim();
  if (!source) return [];
  const out: ApplauseTarget[] = [];
  for (const part of source.split(',')) {
    const value = part.trim().toUpperCase();
    if (!value) continue;
    if (!isApplauseTarget(value)) {
      throw createError(500, 'APPLAUSE_CONFIG_INVALID', `APPLAUSE_ENABLED_TARGETS contains unknown target "${part.trim()}"`);
    }
    if (!out.includes(value)) out.push(value);
  }
  return out;
}

// ------------------------------------------------------------------
// Rate limits
// ------------------------------------------------------------------

export interface ApplauseLimits {
  /** Hard ceiling on claps accepted from one submission. */
  maxPerRequest: number;
  /** Claps accepted per (content, user) per rolling window. */
  maxPerWindow: number;
  /** Rolling window length, ms. */
  windowMs: number;
}

/**
 * Clamp a limit triple to sane bounds.
 *
 * The bounds exist because these values come from the environment: a zero or
 * negative window would make every submission "outside the window" and reset
 * the budget forever (no rate limit at all), and a negative cap would make
 * `Math.min` accept nothing. Misconfiguration must not silently disable the
 * abuse control.
 */
export function resolveApplauseLimits(input: Partial<ApplauseLimits> = {}): ApplauseLimits {
  const num = (v: unknown, fallback: number) => {
    const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
    return Number.isFinite(n) ? n : fallback;
  };
  return {
    maxPerRequest: Math.min(200, Math.max(1, Math.floor(num(input.maxPerRequest, env.APPLAUSE_MAX_PER_REQUEST)))),
    maxPerWindow: Math.min(100_000, Math.max(1, Math.floor(num(input.maxPerWindow, env.APPLAUSE_MAX_PER_WINDOW)))),
    windowMs: Math.min(3_600_000, Math.max(1_000, Math.floor(num(input.windowMs, env.APPLAUSE_WINDOW_MS)))),
  };
}

export function applauseLimitsFromEnv(): ApplauseLimits {
  return resolveApplauseLimits();
}

// ------------------------------------------------------------------
// Pure request validation
// ------------------------------------------------------------------

/**
 * Client-supplied idempotency ref shape.
 *
 * Length-bounded and restricted to URL-safe characters: the ref is stored and
 * compared verbatim, and an unbounded free-text ref would let a caller fill
 * the column with megabytes or smuggle control characters into logs.
 */
export const CLIENT_REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;

export type ClapRequestOutcome =
  | { ok: true; count: number; clientRef: string; clamped: boolean }
  | { ok: false; code: 'INVALID_COUNT' | 'INVALID_CLIENT_REF'; reason: string };

/**
 * Validate and clamp one submission.
 *
 * The count is a DELTA, never a total — clamping it is what stops a caller
 * from posting `count: 1000000` to a public counter. Anything over the cap is
 * clamped (not rejected): a client that batches aggressively should still get
 * its engagement recorded up to the limit, and the response reports what was
 * actually accepted so the UI can reconcile.
 */
export function normalizeClapRequest(rawCount: unknown, rawRef: unknown, limits: ApplauseLimits): ClapRequestOutcome {
  const count = typeof rawCount === 'string' ? Number(rawCount) : rawCount;
  if (typeof count !== 'number' || !Number.isFinite(count) || !Number.isInteger(count) || count < 1) {
    return { ok: false, code: 'INVALID_COUNT', reason: 'count must be a positive whole number of claps' };
  }
  if (typeof rawRef !== 'string' || !CLIENT_REF_PATTERN.test(rawRef)) {
    return { ok: false, code: 'INVALID_CLIENT_REF', reason: 'clientRef must be 8-64 characters of [A-Za-z0-9_-] starting with a letter or digit' };
  }
  const clamped = count > limits.maxPerRequest;
  return { ok: true, count: Math.min(count, limits.maxPerRequest), clientRef: rawRef, clamped };
}

// ------------------------------------------------------------------
// Pure sliding-window budget
// ------------------------------------------------------------------

export interface RateBudgetInput {
  windowStart: Date | null;
  windowCount: number;
  now: Date;
  windowMs: number;
  maxPerWindow: number;
  requested: number;
}

export interface RateBudgetDecision {
  /** Whether anything at all was admitted. */
  allowed: boolean;
  /** How many of the requested claps fit in the remaining budget. */
  accepted: number;
  /** Window start to persist. */
  windowStart: Date;
  /** Window count to persist after accepting. */
  windowCount: number;
  /** Seconds until the window frees up (0 when admitted). */
  retryAfterSec: number;
}

/**
 * Fixed-window budget over the persisted (window_start, window_count) pair.
 *
 * The window lives on the row, not in process memory: an in-memory limiter
 * would reset on every deploy, on every horizontal scale-out, and for every
 * reconnecting client, which is exactly when a bot would retry. Storing it
 * also means a retried request re-enters the SAME window rather than getting
 * a fresh budget.
 *
 * Partial acceptance is deliberate. If a client batches 20 taps and 5 fit,
 * the honest answer is "5 recorded, total is now X" — dropping the whole
 * batch would lose confirmed engagement, and accepting all 20 would defeat
 * the limit.
 */
export function resolveRateBudget(input: RateBudgetInput): RateBudgetDecision {
  const nowMs = input.now.getTime();
  const startMs = input.windowStart ? input.windowStart.getTime() : NaN;
  const fresh = !Number.isFinite(startMs) || nowMs - startMs >= input.windowMs;
  const windowStart = fresh ? input.now : (input.windowStart as Date);
  const used = fresh ? 0 : Math.max(0, Math.floor(input.windowCount) || 0);
  const room = Math.max(0, input.maxPerWindow - used);
  const accepted = Math.min(Math.max(0, input.requested), room);

  if (accepted <= 0) {
    const elapsed = Math.max(0, nowMs - windowStart.getTime());
    return {
      allowed: false,
      accepted: 0,
      windowStart,
      windowCount: used,
      retryAfterSec: Math.max(1, Math.ceil((input.windowMs - elapsed) / 1000)),
    };
  }

  return { allowed: true, accepted, windowStart, windowCount: used + accepted, retryAfterSec: 0 };
}

/**
 * Normalise a window's tally to claps/minute.
 *
 * Reported alongside the accepted count so an admin can see the rate a
 * viewer is sustaining, not just their lifetime total.
 *
 * A fresh window has an elapsed time near zero, and extrapolating a short
 * burst across a full minute produces an absurd number — a first tap of 3
 * claps 1 ms into a window would otherwise read as 180 000/min. The result is
 * therefore clamped to the rate the budget can actually sustain
 * (maxPerWindow per windowMs), so the reported `ratePerMinute` — surfaced in
 * the response and stored as the per-content peak — never exceeds the ceiling
 * the limiter itself enforces. Flagging no longer reads this value (see
 * `shouldFlagApplause`); the clamp is purely to keep the reported figure sane.
 */
export function clapsPerMinute(
  windowCount: number,
  windowStart: Date,
  now: Date,
  windowMs: number,
  maxRatePerMinute?: number,
): number {
  if (!Number.isFinite(windowMs) || windowMs <= 0) return 0;
  const elapsed = Math.max(1, now.getTime() - windowStart.getTime());
  const effectiveWindow = Math.min(windowMs, elapsed);
  const raw = Math.round((Math.max(0, windowCount) / effectiveWindow) * 60_000);
  const ceiling = Number.isFinite(maxRatePerMinute) ? Math.max(0, maxRatePerMinute as number) : Infinity;
  return Math.min(raw, ceiling);
}

/** The fastest rate the configured budget can possibly sustain, in claps/minute. */
export function applauseRateCeiling(maxPerWindow: number, windowMs: number): number {
  if (!Number.isFinite(windowMs) || windowMs <= 0 || !Number.isFinite(maxPerWindow) || maxPerWindow <= 0) return 0;
  return (maxPerWindow / windowMs) * 60_000;
}

/**
 * Flag a viewer who has saturated their per-window clap budget.
 *
 * The budget is the most a single viewer may contribute inside one window, so
 * spending all of it is the machine-like signal worth surfacing to moderation
 * while an ordinary viewer leaves most of it unused. Flagging is idempotent —
 * once set it is not silently cleared when activity later drops — so repeated
 * breaches do not spam the queue.
 *
 * Deliberately keyed on the accumulated window tally rather than an
 * extrapolated per-minute rate: a fresh window has an elapsed time near zero,
 * so extrapolating even a couple of claps across a full minute reports the
 * ceiling and would flag every ordinary first tap. Counting against the budget
 * a viewer has actually consumed has no such degenerate case.
 */
export function shouldFlagApplause(input: {
  windowCount: number;
  maxPerWindow: number;
  alreadyFlagged: boolean;
}): { flagged: boolean; reason: string | null } {
  if (input.maxPerWindow > 0 && input.windowCount >= input.maxPerWindow) {
    return { flagged: true, reason: `budget_saturated_${input.windowCount}_of_${input.maxPerWindow}_per_window` };
  }
  return { flagged: input.alreadyFlagged, reason: null };
}

// ------------------------------------------------------------------
// Content eligibility
// ------------------------------------------------------------------

export type ApplauseContentSnapshot =
  | { targetType: 'LIVE_STREAM'; id: number; tenantId: number | null; vendorId: number; title: string; status: string }
  | { targetType: 'STREAM_SESSION'; id: number; tenantId: number | null; vendorId: number; title: string; startedAt: Date | null; endedAt: Date | null }
  | { targetType: 'PRODUCT'; id: number; tenantId: number | null; vendorId: number; title: string; status: string };

export type ApplauseBlockReason =
  | 'STREAM_NOT_LIVE'
  | 'SESSION_NOT_LIVE'
  | 'PRODUCT_NOT_AVAILABLE'
  | 'TARGET_TYPE_DISABLED';

export const APPLAUSE_BLOCK_MESSAGES: Record<ApplauseBlockReason, string> = {
  STREAM_NOT_LIVE: 'Applause is only available while this stream is live',
  SESSION_NOT_LIVE: 'Applause is only available while this showcase session is live',
  PRODUCT_NOT_AVAILABLE: 'Applause is not available for this product right now',
  TARGET_TYPE_DISABLED: 'Applause is not enabled for this content type',
};

/** Product statuses that are live on the storefront and therefore applaudable. */
const APPLAUDABLE_PRODUCT_STATUSES = ['ACTIVE', 'PUBLISHED'];

/**
 * Can this content be applauded right now?
 *
 * Engagement must be closable for content that is unavailable, removed,
 * restricted or no longer live — otherwise a replay, a draft or a suspended
 * listing keeps accumulating popularity it can no longer earn.
 */
export function contentAcceptsApplause(
  content: ApplauseContentSnapshot,
  enabledTargets: ApplauseTarget[] = APPLAUSE_TARGET_TYPES.slice(),
): { ok: boolean; reason?: ApplauseBlockReason } {
  if (!enabledTargets.includes(content.targetType)) return { ok: false, reason: 'TARGET_TYPE_DISABLED' };
  switch (content.targetType) {
    case 'LIVE_STREAM':
      return content.status === 'LIVE' ? { ok: true } : { ok: false, reason: 'STREAM_NOT_LIVE' };
    case 'STREAM_SESSION':
      return content.startedAt && !content.endedAt
        ? { ok: true }
        : { ok: false, reason: 'SESSION_NOT_LIVE' };
    case 'PRODUCT':
      return APPLAUDABLE_PRODUCT_STATUSES.includes(content.status)
        ? { ok: true }
        : { ok: false, reason: 'PRODUCT_NOT_AVAILABLE' };
    default:
      return { ok: false, reason: 'TARGET_TYPE_DISABLED' };
  }
}

/**
 * Resolve one applaudable piece of content, cross-tenant.
 *
 * Runs under the platform context because a viewer applauds content they do
 * not own and generally not in their own tenant.
 */
export async function resolveApplauseContent(
  targetType: ApplauseTarget,
  targetId: number,
): Promise<ApplauseContentSnapshot> {
  return withFreshTenantContext(applausePlatformContext(), async (dbtx) => {
    if (targetType === 'LIVE_STREAM') {
      const stream = await dbtx.liveStream.findUnique({
        where: { id: targetId },
        select: { id: true, tenant_id: true, vendor_id: true, title: true, status: true },
      });
      if (!stream) throw createError(404, 'STREAM_NOT_FOUND', 'Live stream not found');
      return {
        targetType: 'LIVE_STREAM' as const,
        id: stream.id,
        tenantId: stream.tenant_id ?? null,
        vendorId: stream.vendor_id,
        title: stream.title,
        status: stream.status,
      };
    }

    if (targetType === 'STREAM_SESSION') {
      const session = await dbtx.streamSession.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          tenant_id: true,
          title: true,
          started_at: true,
          ended_at: true,
          product: { select: { vendor_id: true } },
        },
      });
      if (!session) throw createError(404, 'SESSION_NOT_FOUND', 'Stream session not found');
      return {
        targetType: 'STREAM_SESSION' as const,
        id: session.id,
        tenantId: session.tenant_id ?? null,
        vendorId: session.product?.vendor_id ?? 0,
        title: session.title ?? 'Product showcase',
        startedAt: session.started_at,
        endedAt: session.ended_at,
      };
    }

    const product = await dbtx.product.findUnique({
      where: { id: targetId },
      select: { id: true, tenant_id: true, vendor_id: true, name: true, status: true },
    });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    return {
      targetType: 'PRODUCT' as const,
      id: product.id,
      tenantId: product.tenant_id ?? null,
      vendorId: product.vendor_id,
      title: product.name,
      status: product.status,
    };
  });
}

// ------------------------------------------------------------------
// Public state
// ------------------------------------------------------------------

export interface ApplauseState {
  targetType: ApplauseTarget;
  targetId: number;
  /** Server-authoritative total. */
  total: number;
  uniqueUsers: number;
  /** Vendor/admin kill switch for this content. */
  enabled: boolean;
  /** Whether the content itself is currently applaudable. */
  eligible: boolean;
  blockReason: ApplauseBlockReason | null;
  /** This viewer's lifetime claps on this content (0 for guests). */
  myTotal: number;
  limits: ApplauseLimits;
}

/**
 * The state a viewer needs before their first tap: the authoritative total,
 * whether applause is on, and the limits the client should pre-throttle to.
 */
export async function getApplauseState(
  targetType: ApplauseTarget,
  targetId: number,
  userId?: number | null,
): Promise<ApplauseState> {
  const content = await resolveApplauseContent(targetType, targetId);
  const enabledTargets = configuredApplauseTargets();
  const eligibility = contentAcceptsApplause(content, enabledTargets);

  const counter = await withFreshTenantContext(applausePlatformContext(), async (dbtx) =>
    dbtx.applauseCounter.findUnique({
      where: { target_type_target_id: { target_type: targetType as ApplauseTargetType, target_id: targetId } },
    }),
  );

  let myTotal = 0;
  if (userId != null) {
    // The user's own row lives in the CONTENT's tenant (see write posture).
    const mine = await withFreshTenantContext(applauseWriteContext(content.tenantId), async (dbtx) =>
      dbtx.contentApplause.findUnique({
        where: {
          target_type_target_id_user_id: {
            target_type: targetType as ApplauseTargetType,
            target_id: targetId,
            user_id: userId,
          },
        },
        select: { clap_count: true },
      }),
    );
    myTotal = mine?.clap_count ?? 0;
  }

  return {
    targetType,
    targetId,
    total: counter?.applause_count ?? 0,
    uniqueUsers: counter?.unique_users ?? 0,
    enabled: counter?.enabled ?? true,
    eligible: eligibility.ok,
    blockReason: eligibility.ok ? null : (eligibility.reason as ApplauseBlockReason),
    myTotal,
    limits: applauseLimitsFromEnv(),
  };
}

// ------------------------------------------------------------------
// Applying applause
// ------------------------------------------------------------------

export interface ApplyApplauseInput {
  targetType: ApplauseTarget;
  targetId: number;
  userId: number;
  /** DELTA of new claps since the last accepted submission. Never a total. */
  count: number;
  /** Caller-generated idempotency ref for this submission. */
  clientRef: string;
  limits?: ApplauseLimits;
}

export interface ApplauseOutcome {
  targetType: ApplauseTarget;
  targetId: number;
  requested: number;
  /** Claps actually recorded this call. */
  accepted: number;
  /** True when this ref had already been accepted (a retry/replay). */
  duplicate: boolean;
  /** True when the rate budget cut the submission short. */
  limited: boolean;
  retryAfterSec: number;
  /** Server-authoritative total after this call. */
  total: number;
  uniqueUsers: number;
  myTotal: number;
  ratePerMinute: number;
  flagged: boolean;
}

export function rateLimitedError(retryAfterSec: number): AppError {
  return createError(429, 'APPLAUSE_RATE_LIMITED', 'You are applauding faster than the platform allows — slow down', {
    retryAfterSec,
  });
}

/** Prisma's code for a unique-constraint violation. */
function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** How many times a losing racer may retry the whole write transaction. */
export const APPLAUSE_ENSURE_RETRIES = 3;

/**
 * Run an applause write in the content's tenant scope, retrying the "ensure
 * the row exists" race.
 *
 * The counter and viewer rows are shared, so the very first applause on a
 * piece of content has to create them. Prisma's `upsert` is a read-then-write
 * on this runtime rather than a single `INSERT … ON CONFLICT`, so two viewers
 * applauding a never-yet-applauded stream at the same instant can both decide
 * to INSERT and one loses on the unique index — surfaced to the loser as a
 * 500, which is a real bug on the hottest path in the feature.
 *
 * Retrying the whole transaction is safe here precisely because the write is
 * idempotent: the loser re-reads the row the winner created, the ensure step
 * becomes a no-op, and the clientRef guard still decides whether the claps
 * are counted. A rolled-back transaction cannot have committed anything, so
 * nothing is double counted.
 */
export async function withApplauseWrite<T>(
  tenantId: number | null,
  fn: (dbtx: Parameters<Parameters<typeof withFreshTenantContext>[1]>[0]) => Promise<T>,
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await withFreshTenantContext(applauseWriteContext(tenantId), fn);
    } catch (error) {
      if (!isUniqueViolation(error) || attempt >= APPLAUSE_ENSURE_RETRIES) throw error;
      attempt += 1;
      // Short, staggered: the winner commits in microseconds, so this is a
      // yield, not a wait.
      await sleep(attempt * 15);
    }
  }
}

/**
 * Record one batched applause submission.
 *
 * Everything after eligibility runs inside ONE transaction scoped to the
 * content's tenant, so the viewer's row and the shared counter move together:
 * a failure rolls both back, which is why a failed request can never leave the
 * counter permanently inconsistent with the recorded claps.
 */
export async function applyApplause(input: ApplyApplauseInput): Promise<ApplauseOutcome> {
  await assertFeatureEnabled(FEATURE_KEYS.STREAMING_APPLAUSE);

  const limits = input.limits ?? applauseLimitsFromEnv();
  const normalized = normalizeClapRequest(input.count, input.clientRef, limits);
  if (!normalized.ok) throw createError(400, normalized.code, normalized.reason);

  const content = await resolveApplauseContent(input.targetType, input.targetId);
  const eligibility = contentAcceptsApplause(content, configuredApplauseTargets());
  if (!eligibility.ok) {
    const reason = eligibility.reason as ApplauseBlockReason;
    throw createError(409, reason, APPLAUSE_BLOCK_MESSAGES[reason]);
  }

  const now = new Date();
  const target = { target_type: input.targetType as ApplauseTargetType, target_id: input.targetId };
  const userKey = { ...target, user_id: input.userId };

  return withApplauseWrite(content.tenantId, async (dbtx) => {
    // 1. Ensure the counter exists so the kill switch can be read atomically.
    //    `createMany({ skipDuplicates })` is a single
    //    INSERT ... ON CONFLICT DO NOTHING, so two viewers applauding a
    //    never-yet-applauded stream at the same instant cannot both try to
    //    create it. Prisma's `upsert` is a read-then-write on this runtime and
    //    lost that race under load.
    await dbtx.applauseCounter.createMany({
      data: [withTenantId({ ...target, applause_count: 0, unique_users: 0 })],
      skipDuplicates: true,
    });

    const counter = await dbtx.applauseCounter.findUniqueOrThrow({
      where: { target_type_target_id: target },
    });
    if (!counter.enabled) {
      throw createError(403, 'APPLAUSE_DISABLED', 'Applause has been turned off for this content');
    }

    // 2. Ensure the viewer's row exists. `clap_count === 0` on a freshly
    //    created row is the "first accepted claps" signal used for
    //    unique_users below (an accepted submission always adds >= 1).
    await dbtx.contentApplause.createMany({
      data: [withTenantId({ ...userKey, clap_count: 0, window_count: 0, burst_peak: 0 })],
      skipDuplicates: true,
    });
    const row = await dbtx.contentApplause.findUniqueOrThrow({
      where: { target_type_target_id_user_id: userKey },
    });

    // 3. Exact replay of an already-accepted submission: report the current
    //    state and change nothing.
    if (row.last_client_ref === normalized.clientRef) {
      return {
        targetType: input.targetType,
        targetId: input.targetId,
        requested: normalized.count,
        accepted: 0,
        duplicate: true,
        limited: false,
        retryAfterSec: 0,
        total: counter.applause_count,
        uniqueUsers: counter.unique_users,
        myTotal: row.clap_count,
        ratePerMinute: row.window_start
          ? clapsPerMinute(
              row.window_count,
              row.window_start,
              now,
              limits.windowMs,
              applauseRateCeiling(limits.maxPerWindow, limits.windowMs),
            )
          : 0,
        flagged: row.flagged,
      };
    }

    const decision = resolveRateBudget({
      windowStart: row.window_start,
      windowCount: row.window_count,
      now,
      windowMs: limits.windowMs,
      maxPerWindow: limits.maxPerWindow,
      requested: normalized.count,
    });
    if (!decision.allowed) throw rateLimitedError(decision.retryAfterSec);

    const ratePerMinute = clapsPerMinute(
      decision.windowCount,
      decision.windowStart,
      now,
      limits.windowMs,
      applauseRateCeiling(limits.maxPerWindow, limits.windowMs),
    );
    const flag = shouldFlagApplause({
      windowCount: decision.windowCount,
      maxPerWindow: limits.maxPerWindow,
      alreadyFlagged: row.flagged,
    });

    // 4. The conditional guard IS the idempotency mechanism. Two concurrent
    //    submissions carrying the same ref: exactly one satisfies it, the
    //    other matches zero rows and is reported as a duplicate.
    const bumped = await dbtx.contentApplause.updateMany({
      where: {
        id: row.id,
        OR: [{ last_client_ref: null }, { last_client_ref: { not: normalized.clientRef } }],
      },
      data: {
        clap_count: { increment: decision.accepted },
        last_client_ref: normalized.clientRef,
        window_start: decision.windowStart,
        window_count: decision.windowCount,
        burst_peak: Math.max(row.burst_peak, ratePerMinute),
        last_clap_at: now,
        ...(flag.flagged !== row.flagged || flag.reason
          ? { flagged: flag.flagged, flag_reason: flag.reason ?? row.flag_reason }
          : {}),
      },
    });
    if (bumped.count === 0) {
      return {
        targetType: input.targetType,
        targetId: input.targetId,
        requested: normalized.count,
        accepted: 0,
        duplicate: true,
        limited: false,
        retryAfterSec: 0,
        total: counter.applause_count,
        uniqueUsers: counter.unique_users,
        myTotal: row.clap_count,
        ratePerMinute,
        flagged: row.flagged,
      };
    }

    // 5. Move the shared counter — guarded on `enabled: true` so a concurrent
    //    vendor/admin disable wins instead of being overwritten.
    const counted = await dbtx.applauseCounter.updateMany({
      where: { ...target, enabled: true },
      data: {
        applause_count: { increment: decision.accepted },
        ...(row.clap_count === 0 ? { unique_users: { increment: 1 } } : {}),
        last_activity_at: now,
      },
    });
    if (counted.count === 0) {
      throw createError(403, 'APPLAUSE_DISABLED', 'Applause has been turned off for this content');
    }

    // Conditional max — no `GREATEST` needed, and it stays atomic.
    await dbtx.applauseCounter.updateMany({
      where: { ...target, peak_per_minute: { lt: ratePerMinute } },
      data: { peak_per_minute: ratePerMinute },
    });

    const fresh = await dbtx.applauseCounter.findUniqueOrThrow({
      where: { target_type_target_id: target },
    });
    const mine = await dbtx.contentApplause.findUniqueOrThrow({
      where: { target_type_target_id_user_id: userKey },
      select: { clap_count: true, flagged: true },
    });

    return {
      targetType: input.targetType,
      targetId: input.targetId,
      requested: normalized.count,
      accepted: decision.accepted,
      duplicate: false,
      limited: decision.accepted < normalized.count,
      retryAfterSec: decision.retryAfterSec,
      total: fresh.applause_count,
      uniqueUsers: fresh.unique_users,
      myTotal: mine.clap_count,
      ratePerMinute,
      flagged: mine.flagged,
    };
  });
}

// ------------------------------------------------------------------
// Vendor + admin controls
// ------------------------------------------------------------------

const APPLAUSE_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'];

/**
 * Turn applause on or off for one piece of content.
 *
 * Permitted for the content's own vendor and for platform moderators. A vendor
 * must not be able to reach another vendor's counter, so ownership is checked
 * against the resolved content, not against a caller-supplied vendor id.
 */
export async function setApplauseEnabled(
  targetType: ApplauseTarget,
  targetId: number,
  enabled: boolean,
  actor: { userId: number; role?: string | null },
): Promise<{ targetType: ApplauseTarget; targetId: number; enabled: boolean }> {
  await assertFeatureEnabled(FEATURE_KEYS.STREAMING_APPLAUSE);

  const content = await resolveApplauseContent(targetType, targetId);
  const isAdmin = APPLAUSE_ADMIN_ROLES.includes((actor.role ?? '').toUpperCase());
  if (!isAdmin && content.vendorId !== actor.userId) {
    throw createError(403, 'FORBIDDEN', 'You can only manage applause on your own content');
  }

  const key = { target_type: targetType as ApplauseTargetType, target_id: targetId };
  const at = new Date();

  await withApplauseWrite(content.tenantId, async (dbtx) => {
    // Ensure-then-update rather than upsert: `createMany({ skipDuplicates })`
    // is one atomic INSERT ... ON CONFLICT DO NOTHING, so this cannot lose the
    // same read-then-write race an upsert would (see applyApplause).
    await dbtx.applauseCounter.createMany({
      data: [
        withTenantId({
          ...key,
          applause_count: 0,
          unique_users: 0,
          enabled,
          disabled_by: enabled ? null : actor.userId,
          disabled_at: enabled ? null : at,
        }),
      ],
      skipDuplicates: true,
    });
    await dbtx.applauseCounter.updateMany({
      // Plain field filter: updateMany takes a filter, not a compound-unique
      // selector. (target_type, target_id) is unique, so this hits one row.
      where: { target_type: key.target_type, target_id: key.target_id },
      data: {
        enabled,
        disabled_by: enabled ? null : actor.userId,
        disabled_at: enabled ? null : at,
      },
    });
  });

  return { targetType, targetId, enabled };
}

export interface VendorApplauseStat {
  targetType: ApplauseTarget;
  targetId: number;
  title: string;
  applauseCount: number;
  uniqueUsers: number;
  peakPerMinute: number;
  enabled: boolean;
}

/**
 * A vendor's applause totals across their own content.
 *
 * Read under the platform context because the vendor's content spans the
 * mall and the counters carry the content's tenant attribution; the vendor
 * scoping is applied to the CONTENT query, so a vendor can only ever see
 * their own rows.
 */
export async function vendorApplauseStats(vendorId: number): Promise<{
  totals: { applauseCount: number; uniqueUsers: number; contents: number };
  items: VendorApplauseStat[];
}> {
  await assertFeatureEnabled(FEATURE_KEYS.STREAMING_APPLAUSE);

  const owned = await withFreshTenantContext(applausePlatformContext(), async (dbtx) => {
    const [streams, products] = await Promise.all([
      dbtx.liveStream.findMany({ where: { vendor_id: vendorId }, select: { id: true, title: true } }),
      dbtx.product.findMany({ where: { vendor_id: vendorId }, select: { id: true, name: true } }),
    ]);
    return [
      ...streams.map((s) => ({
        targetType: 'LIVE_STREAM' as ApplauseTarget,
        targetId: s.id,
        title: s.title,
      })),
      ...products.map((p) => ({
        targetType: 'PRODUCT' as ApplauseTarget,
        targetId: p.id,
        title: p.name,
      })),
    ];
  });

  if (owned.length === 0) {
    return { totals: { applauseCount: 0, uniqueUsers: 0, contents: 0 }, items: [] };
  }

  const targets = [...new Set(owned.map((o) => `${o.targetType}:${o.targetId}`))];
  const counters = await withFreshTenantContext(applausePlatformContext(), async (dbtx) =>
    dbtx.applauseCounter.findMany({
      where: {
        OR: [...new Set(owned.map((o) => o.targetType))].map((targetType) => ({
          target_type: targetType as ApplauseTargetType,
          target_id: { in: owned.filter((o) => o.targetType === targetType).map((o) => o.targetId) },
        })),
      },
    }),
  );

  const byKey = new Map(counters.map((c) => [`${c.target_type}:${c.target_id}`, c]));
  const items: VendorApplauseStat[] = targets
    .map((key) => {
      const owner = owned.find((o) => `${o.targetType}:${o.targetId}` === key)!;
      const counter = byKey.get(key);
      return {
        targetType: owner.targetType,
        targetId: owner.targetId,
        title: owner.title,
        applauseCount: counter?.applause_count ?? 0,
        uniqueUsers: counter?.unique_users ?? 0,
        peakPerMinute: counter?.peak_per_minute ?? 0,
        enabled: counter?.enabled ?? true,
      };
    })
    .filter((item) => item.applauseCount > 0 || !item.enabled)
    .sort((a, b) => b.applauseCount - a.applauseCount);

  return {
    totals: {
      applauseCount: items.reduce((sum, i) => sum + i.applauseCount, 0),
      uniqueUsers: items.reduce((sum, i) => sum + i.uniqueUsers, 0),
      contents: items.length,
    },
    items,
  };
}

/**
 * Suspicious engagement, for the admin console.
 *
 * Surfaces the viewers who tripped the burst heuristic, with the content they
 * were applauding. Moderation acts on this through the existing content and
 * account controls — this endpoint only makes the activity visible.
 */
export async function listSuspiciousApplause(query: { page?: number; limit?: number } = {}) {
  await assertFeatureEnabled(FEATURE_KEYS.STREAMING_APPLAUSE);
  const { page, limit, skip } = getPagination(query);

  return withFreshTenantContext(applausePlatformContext(), async (dbtx) => {
    const [items, total] = await Promise.all([
      dbtx.contentApplause.findMany({
        where: { flagged: true },
        orderBy: [{ burst_peak: 'desc' }, { clap_count: 'desc' }],
        skip,
        take: limit,
      }),
      dbtx.contentApplause.count({ where: { flagged: true } }),
    ]);
    return {
      items,
      total,
      page,
      limit,
    };
  });
}
