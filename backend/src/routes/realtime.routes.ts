/**
 * Real-time sync endpoints.
 *
 *   GET /realtime/events?since=<cursor>   replay/catch-up (works without WebSockets)
 *   GET /realtime/stream?since=<cursor>   Server-Sent Events push
 *   GET /realtime/health                  outbox + dispatcher state
 *
 * Both transports apply `canReceiveEvent` to every row, so a client can never
 * replay someone else's private events by knowing a cursor.
 */
import { Router, type Request, type Response } from 'express';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { canReceiveEvent, type Audience, type Principal } from '../realtime/eventCatalog.js';
import { filterReplayForPrincipal } from '../realtime/dispatcher.js';
import { listEventsSince, outboxHealth } from '../realtime/outbox.service.js';
import { dispatcherStats } from '../realtime/index.js';

const router = Router();

function principalFrom(req: Request): Principal {
  const user = (req as Request & { user?: { userId: number; role?: string; tenantId?: number | null } }).user;
  if (!user) return { userId: null, role: null, tenantId: null, anonymous: true };
  const role = (user.role ?? 'CUSTOMER').toUpperCase();
  return {
    userId: user.userId,
    role: role as Principal['role'],
    tenantId: user.tenantId ?? null,
    vendorId: role === 'VENDOR' ? user.userId : null,
  };
}

function envelope(row: {
  id: bigint | number;
  type: string;
  tenant_id: number | null;
  aggregate_type: string | null;
  aggregate_id: string | null;
  payload: unknown;
  created_at?: Date | null;
}) {
  return {
    id: String(row.id),
    type: row.type,
    at: new Date(row.created_at ?? Date.now()).toISOString(),
    aggregateType: row.aggregate_type,
    aggregateId: row.aggregate_id,
    payload: row.payload ?? {},
  };
}

/** Replay / catch-up. Public events need no auth; private events require it. */
router.get('/events', optionalAuthenticate, async (req: Request, res: Response, next) => {
  try {
    const principal = principalFrom(req);
    const since = BigInt(String(req.query.since ?? '0').replace(/[^0-9]/g, '') || '0');
    const limit = Number(req.query.limit ?? 200);
    type Row = {
      id: bigint | number;
      type: string;
      tenant_id: number | null;
      aggregate_type: string | null;
      aggregate_id: string | null;
      payload: unknown;
      audience: unknown;
      created_at?: Date | null;
    };
    const rows = (await listEventsSince(since, limit)) as unknown as Row[];
    const visible = filterReplayForPrincipal(rows, principal, since);
    const latest = rows.length ? String(rows[rows.length - 1].id) : String(since);
    res.json({
      success: true,
      data: visible.map((row) => envelope(row as never)),
      meta: {
        since: String(since),
        latest,
        nextCursor: latest,
        returned: visible.length,
        // Full sync is requested when the caller has been away too long or the
        // cursor is older than the retention floor.
        fullSyncRequired: visible.length >= limit,
      },
    });
  } catch (error) {
    next(error);
  }
});

/** Server-Sent Events push — one-way fallback where WebSockets are blocked. */
router.get('/stream', optionalAuthenticate, async (req: Request, res: Response) => {
  const principal = principalFrom(req);
  let cursor = BigInt(String(req.query.since ?? '0').replace(/[^0-9]/g, '') || '0');

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`retry: 3000\n\n`);
  res.write(`event: ready\ndata: ${JSON.stringify({ cursor: String(cursor) })}\n\n`);

  let closed = false;
  const close = () => {
    closed = true;
    clearInterval(poll);
    clearInterval(beat);
    res.end();
  };
  req.on('close', close);

  const poll = setInterval(async () => {
    if (closed) return;
    try {
      const rows = (await listEventsSince(cursor, 100)) as unknown as Array<{
        id: bigint | number;
        type: string;
        tenant_id: number | null;
        aggregate_type: string | null;
        aggregate_id: string | null;
        payload: unknown;
        audience: unknown;
        created_at?: Date | null;
      }>;
      const visible = filterReplayForPrincipal(rows, principal, cursor);
      for (const row of visible) {
        res.write(`id: ${row.id}\nevent: realtime\ndata: ${JSON.stringify(envelope(row as never))}\n\n`);
        cursor = BigInt(String(row.id));
      }
      if (visible.length) res.write(': batch\n\n');
    } catch {
      /* keep the stream open; the client also polls after reconnects */
    }
  }, 1_500);

  const beat = setInterval(() => {
    if (!closed) res.write(': heartbeat\n\n');
  }, 20_000);
});

router.get('/health', authenticate, async (_req, res, next) => {
  try {
    res.json({ success: true, data: { outbox: await outboxHealth(), dispatcher: dispatcherStats() } });
  } catch (error) {
    next(error);
  }
});

export { router as realtimeRoutes, canReceiveEvent, type Audience };
