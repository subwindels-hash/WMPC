import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, LiveStreamStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createHmac } from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import { notify } from './notification.service.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { withLiveStreamThumbnail } from '../utils/liveStreamThumbnail.js';
import { authIdentityContext } from './auth.service.js';
import { emitToRoom, streamRoom } from '../socket/index.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 42 (2026-08-12) — Livestream read posture.
// listStreams / getStream are PUBLIC mall surfaces
// (GET /livestreams, GET /livestreams/:id). vendorStreams is the
// VENDOR's OWN console (record-derived tenant). Product stream
// sessions were already wrapped in module 21.
// ------------------------------------------------------------------
export function livestreamPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'livestream.public',
    requestId: undefined,
  };
}

export function livestreamUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'livestream.user',
    requestId: undefined,
  };
}

export async function resolveLivestreamUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Step 20 — Vendor live streaming ----
// Streams with scheduling, featured placement, product carousels shown
// during the stream ("buy during live stream"), and optional recording.
// In dev the player consumes STREAM_PLACEHOLDER_URL; production wires a
// real HLS/RTMP ingest URL here.

/**
 * Resolve the ingest/playback endpoints for a stream.
 *
 * Previously every stream was written with the same `STREAM_PLACEHOLDER_URL`,
 * so two concurrent streams were indistinguishable and no stream key was ever
 * issued. This mints per-stream URLs and a stream key when an ingest base is
 * configured, and degrades to the dev placeholder otherwise — the provider is
 * reported so callers/UI can tell a real stream from a placeholder.
 *
 * Pure and unit-tested: config is injected, so URL shape is fully determined.
 */
export interface StreamEndpoints {
  provider: string;
  /** RTMP publish key. SECRET — vendor/owner only, never in a public payload. */
  streamKey: string | null;
  /** RTMP publish URL. SECRET — embeds the publish key. */
  ingestUrl: string | null;
  /** Public HLS playback URL. Safe to expose to viewers. */
  playbackUrl: string | null;
  isPlaceholder: boolean;
}

/**
 * Public subset of the endpoints — everything a viewer legitimately needs and
 * nothing that lets them publish. Use this for any non-owner response.
 */
export type PublicStreamEndpoints = Omit<StreamEndpoints, 'streamKey' | 'ingestUrl'>;

export function publicStreamEndpoints(e: StreamEndpoints): PublicStreamEndpoints {
  const { streamKey: _k, ingestUrl: _i, ...rest } = e;
  return rest;
}

/**
 * Derive the per-stream publish key.
 *
 * The ingest URL is a *publish credential*: whoever holds it can broadcast as
 * the vendor. Deriving it as `wmpc_<streamId>` made it trivially guessable
 * from a public stream page, so any viewer could compute a vendor's publish
 * URL and hijack the broadcast. When STREAM_INGEST_SECRET is configured the
 * key gets an HMAC tag over the stream ref, which is unguessable without the
 * secret while staying deterministic (no schema column needed, and the same
 * stream always resolves to the same key).
 *
 * Without a secret we keep the legacy id-based key for backwards
 * compatibility, but callers are warned once — see `assertIngestSecret`.
 */
export function deriveStreamKey(ref: string, secret?: string): string {
  if (!secret) return `wmpc_${ref}`;
  const tag = createHmac('sha256', secret).update(`livestream:${ref}`).digest('hex').slice(0, 32);
  return `wmpc_${ref}_${tag}`;
}

export function resolveStreamEndpoints(
  streamRef: string,
  config: { ingestBase?: string; playbackBase?: string; provider?: string; placeholder?: string; ingestSecret?: string } = {},
): StreamEndpoints {
  const trimEnd = (u: string) => u.replace(/\/+$/, '');
  const ref = String(streamRef).trim();

  if (config.ingestBase && ref) {
    const streamKey = deriveStreamKey(ref, config.ingestSecret);
    const playbackBase = config.playbackBase ? trimEnd(config.playbackBase) : trimEnd(config.ingestBase);
    return {
      provider: config.provider ?? 'generic-rtmp',
      streamKey,
      ingestUrl: `${trimEnd(config.ingestBase)}/${streamKey}`,
      // Playback is keyed by the stream ref, NOT the publish key — otherwise
      // handing a viewer the player URL would hand them the credential too.
      playbackUrl: `${playbackBase}/wmpc_${ref}/index.m3u8`,
      isPlaceholder: false,
    };
  }

  return {
    provider: 'placeholder',
    streamKey: null,
    ingestUrl: null,
    playbackUrl: config.placeholder ?? null,
    isPlaceholder: true,
  };
}

/** Endpoints for a stream id using the process environment. */
export function streamEndpointsFor(streamId: number | string): StreamEndpoints {
  return resolveStreamEndpoints(String(streamId), {
    ingestBase: env.STREAM_INGEST_BASE_URL,
    playbackBase: env.STREAM_PLAYBACK_BASE_URL,
    provider: env.STREAM_PROVIDER,
    placeholder: env.STREAM_PLACEHOLDER_URL,
    ingestSecret: env.STREAM_INGEST_SECRET,
  });
}

/**
 * Owner-only ingest credentials for a stream.
 *
 * Vendors need to re-fetch their publish URL after the create response is
 * gone (new encoder, new machine, page refresh). This is the only read path
 * that returns the publish key, and it hard-checks ownership first — the
 * public `getStream` deliberately never exposes it.
 */
export async function getStreamIngestCredentials(streamId: number, vendorId: number) {
  return withTenantContext(getServiceContext('livestream.service'), async (dbtx) => {
    const stream = await dbtx.liveStream.findUnique({ where: { id: streamId } });
    if (!stream) throw createError(404, 'NOT_FOUND', 'Live stream not found');
    if (stream.vendor_id !== vendorId) {
      throw createError(403, 'FORBIDDEN', 'You can only view ingest credentials for your own streams');
    }
    return streamEndpointsFor(stream.id);
  });
}

export interface CreateStreamInput {
  vendorId: number;
  title: string;
  description?: string;
  scheduledAt?: Date;
  goLiveNow?: boolean;
  streamUrl?: string;
  recordingUrl?: string;
  isFeatured?: boolean;
  isRecorded?: boolean;
  productIds?: number[];
}

export async function createStream(input: CreateStreamInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('livestream.service'), async (dbtx) => {
  const prisma = dbtx;

  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const vendor = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: input.vendorId, role: { name: 'VENDOR' } } }),
  );
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can create live streams');

  const goLiveImmediately =
    input.goLiveNow !== undefined
      ? input.goLiveNow
      : !(input.scheduledAt && input.scheduledAt > new Date());
  const stream = await prisma.liveStream.create({
    data: withTenantId({
      vendor_id: input.vendorId,
      title: input.title,
      description: input.description,
      scheduled_at:
        input.scheduledAt ?? (!goLiveImmediately ? new Date(Date.now() + 3_600_000) : null),
      started_at: goLiveImmediately ? new Date() : null,
      is_featured: input.isFeatured ?? false,
      is_recorded: input.isRecorded ?? Boolean(input.recordingUrl),
      // Explicit stream source wins; otherwise falls back to placeholder at
      // insert time and is replaced below when a real RTMP/HLS provider exists.
      stream_url: input.streamUrl ?? env.STREAM_PLACEHOLDER_URL,
      recording_url: input.recordingUrl ?? null,
      status: goLiveImmediately ? 'LIVE' : 'SCHEDULED',
    }),
  });

  // Create product links separately so each record gets tenant_id stamped
  // by withTenantId. Prisma's nested `create` bypasses withTenantId for
  // child rows, violating RLS on live_stream_products.
  if (input.productIds?.length) {
    await prisma.liveStreamProduct.createMany({
      data: input.productIds.map((productId, i) =>
        withTenantId({ stream_id: stream.id, product_id: productId, position: i }),
      ),
    });
  }

  // Re-fetch with products included
  const streamWithProducts = await prisma.liveStream.findUniqueOrThrow({
    where: { id: stream.id },
    include: { products: { include: { product: true } } },
  });

  // Mint per-stream endpoints now that we have an id. Falls back to the dev
  // placeholder when no ingest provider is configured.
  const endpoints = streamEndpointsFor(stream.id);
  if (!input.streamUrl && !endpoints.isPlaceholder && endpoints.playbackUrl) {
    const updated = await prisma.liveStream.update({
      where: { id: stream.id },
      data: { stream_url: endpoints.playbackUrl },
      include: { products: { include: { product: true } } },
    });
    return { ...updated, endpoints };
  }

  return { ...streamWithProducts, endpoints };
  });}

export async function updateStream(streamId: number, vendorId: number, data: {
  title?: string;
  description?: string;
  scheduledAt?: Date;
  isFeatured?: boolean;
  isRecorded?: boolean;
  status?: LiveStreamStatus;
  streamUrl?: string;
  productIds?: number[];
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('livestream.service'), async (dbtx) => {
  const prisma = dbtx;

  const stream = await prisma.liveStream.findUnique({ where: { id: streamId } });
  if (!stream) throw createError(404, 'NOT_FOUND', 'Live stream not found');
  if (stream.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own streams');

  // Update stream fields first (without touching products)
  await prisma.liveStream.update({
    where: { id: streamId },
    data: {
      ...(data.title ? { title: data.title } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.scheduledAt !== undefined ? { scheduled_at: data.scheduledAt } : {}),
      ...(data.isFeatured !== undefined ? { is_featured: data.isFeatured } : {}),
      ...(data.isRecorded !== undefined ? { is_recorded: data.isRecorded } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.streamUrl !== undefined ? { stream_url: data.streamUrl } : {}),
    },
  });

  // Product-link replacement: separate steps so each new record gets
  // tenant_id stamped by withTenantId (Prisma's nested create skips it).
  if (data.productIds !== undefined) {
    await prisma.liveStreamProduct.deleteMany({ where: { stream_id: streamId } });
    if (data.productIds.length) {
      await prisma.liveStreamProduct.createMany({
        data: data.productIds.map((productId, i) =>
          withTenantId({ stream_id: streamId, product_id: productId, position: i }),
        ),
      });
    }
  }

  // Re-fetch with products
  const result = await prisma.liveStream.findUniqueOrThrow({
    where: { id: streamId },
    include: { products: { include: { product: true } } },
  });
  return result;
  });}

export async function startStream(streamId: number, vendorId: number, streamUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('livestream.service'), async (dbtx) => {
  const prisma = dbtx;

  const stream = await prisma.liveStream.findUnique({ where: { id: streamId } });
  if (!stream) throw createError(404, 'NOT_FOUND', 'Live stream not found');
  if (stream.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own streams');

  const updated = await prisma.liveStream.update({
    where: { id: streamId },
    data: {
      status: 'LIVE',
      started_at: new Date(),
      ended_at: null,
      ...(streamUrl
        ? { stream_url: streamUrl }
        : !stream.stream_url && env.STREAM_PLACEHOLDER_URL
          ? { stream_url: env.STREAM_PLACEHOLDER_URL }
          : {}),
    },
    include: {
      vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, is_verified: true } } } },
      products: { include: { product: true } },
    },
  });

  // Notify followers/customers with wishlist items of stream products
  const productIds = updated.products.map((p) => p.product_id);
  if (productIds.length) {
    const interested = await prisma.wishlistItem.findMany({
      where: { product_id: { in: productIds } },
      distinct: ['user_id'],
      select: { user_id: true },
    });
    for (const w of interested) {
      await notify(w.user_id, {
        type: 'PROMOTION',
        title: `🔴 Live now: ${updated.title}`,
        body: `A product in your wishlist is being shown live right now.`,
        data: { streamId: updated.id },
      });
    }
  }

  emitToRoom(streamRoom(streamId), 'stream:status', { streamId, status: 'LIVE', startedAt: updated.started_at });
  return updated;
  });}

export async function endStream(streamId: number, vendorId: number, recordingUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('livestream.service'), async (dbtx) => {
  const prisma = dbtx;

  const stream = await prisma.liveStream.findUnique({ where: { id: streamId } });
  if (!stream) throw createError(404, 'NOT_FOUND', 'Live stream not found');
  if (stream.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own streams');
  const ended = await prisma.liveStream.update({
    where: { id: streamId },
    data: {
      status: 'ENDED',
      ended_at: new Date(),
      ...(recordingUrl !== undefined ? { recording_url: recordingUrl } : {}),
      ...(recordingUrl && !stream.stream_url ? { stream_url: recordingUrl } : {}),
    },
    include: {
      vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, is_verified: true } } } },
      products: { include: { product: true } },
    },
  });
  emitToRoom(streamRoom(streamId), 'stream:status', {
    streamId,
    status: 'ENDED',
    endedAt: ended.ended_at,
    recordingUrl: ended.recording_url,
  });
  return ended;
  });}

export async function listStreams(query: { page?: number; limit?: number; status?: LiveStreamStatus; featuredOnly?: boolean; vendorId?: number }) {
  // Module 42 — public livestream catalog (any tenant's stream must show).
  return withTenantContext(livestreamPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const { page, limit, skip } = getPagination(query);
  const where: Record<string, unknown> = {};
  if (query.status) where.status = query.status;
  if (query.featuredOnly) where.is_featured = true;
  if (query.vendorId) where.vendor_id = query.vendorId;

  const [items, total] = await Promise.all([
    prisma.liveStream.findMany({
      where,
      include: {
        vendor: { select: { id: true, vendor_profile: { select: { business_name: true, logo_url: true, cover_image_url: true, is_verified: true } } } },
        products: { include: { product: { include: { category: { select: { id: true, name: true } } } } } },
      },
      orderBy: [{ is_featured: 'desc' }, { scheduled_at: 'asc' }],
      skip,
      take: limit,
    }),
    prisma.liveStream.count({ where }),
  ]);
  // Live cards render `thumbnail_url`; derive it from the vendor's imagery.
  return { items: items.map(withLiveStreamThumbnail), meta: paginationMeta(page, limit, total) };
  });
}

export async function getStream(streamId: number) {
  // Module 42 — public by-id livestream detail (id is the credential).
  return withTenantContext(livestreamPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const stream = await prisma.liveStream.findFirst({
    where: { id: streamId },
    include: {
      vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, logo_url: true, cover_image_url: true, is_verified: true } } } },
      products: { include: { product: true } },
    },
  });
  if (!stream) throw createError(404, 'NOT_FOUND', 'Live stream not found');
  return withLiveStreamThumbnail(stream);
  });
}

export async function incrementViewerCount(streamId: number) {
  // Module 42 — public viewer presence across the mall: unauthenticated
  // and cross-tenant viewers have no matching tenant GUC, so running under
  // getServiceContext() hid the row under PostgreSQL RLS and returned 404.
  return withTenantContext(livestreamPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  // Deep Batch 2 (Session 5) — count only LIVE-stream joins; missing streams
  // 404 cleanly (unconditional update previously 500'd via P2025).
  const updated = await prisma.liveStream.updateMany({
    where: { id: streamId, status: 'LIVE' },
    data: { viewer_count: { increment: 1 } },
  });
  if (updated.count === 0) {
    const stream = await prisma.liveStream.findUnique({
      where: { id: streamId },
      select: { id: true, viewer_count: true },
    });
    if (!stream) throw createError(404, 'STREAM_NOT_FOUND', 'Live stream not found');
    return stream; // not LIVE — presence not counted
  }
  const fresh = await prisma.liveStream.findUniqueOrThrow({ where: { id: streamId } });
  emitToRoom(streamRoom(streamId), 'stream:viewers', { streamId, viewerCount: fresh.viewer_count });
  return fresh;
  });
}

export async function vendorStreams(vendorId: number) {
  // Module 42 — the vendor's OWN streams under the vendor's OWN tenant.
  return withTenantContext(livestreamUserContext(await resolveLivestreamUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.liveStream.findMany({
      where: { vendor_id: vendorId },
      include: { products: { include: { product: { select: { id: true, name: true, price: true } } } } },
      orderBy: { created_at: 'desc' },
    });
  });
}