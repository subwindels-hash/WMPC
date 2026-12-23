import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { getRedisConnection } from '../queue/queueConnection.js';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../utils/token.js';
import { authIdentityContext } from '../services/auth.service.js';
import { withTenantContext } from '../config/database.js';
import { startRealtimeOutbox } from './realtimeOutbox.js';
import * as chatService from '../services/chat.service.js';

// ---- Step 19 — Socket.io real-time layer ----
// Events:
//   client → server:  conversation:join, message:send, typing:start,
//                     typing:stop, message:read, message:flag
//   server → client:  message:new, typing, message:read, error
// Auth: JWT from handshake auth.token (or query).

interface ClientAuth {
  token?: string;
  viewerOnly?: boolean;
}

const userSockets = new Map<number, Set<string>>();
/** Active owner socket broadcasting live WebRTC media for a stream id. */
const streamBroadcasters = new Map<number, string>();
let ioInstance: Server | null = null;

export function getActiveBroadcasterSocketId(streamId: number): string | null {
  return streamBroadcasters.get(streamId) ?? null;
}

/** Room name for a live stream's viewers (Marketplace Applause broadcast). */
export function streamRoom(streamId: number): string {
  return `stream:${streamId}`;
}

/** Room name for everyone watching one auction (Session 37 — live bidding). */
export function auctionRoom(auctionId: number): string {
  return `auction:${auctionId}`;
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
  });
  if (env.REDIS_URL) {
    const baseConnection = getRedisConnection();
    const pubClient = baseConnection.duplicate();
    const subClient = baseConnection.duplicate();
    pubClient.on('error', (error) => console.warn('[realtime] Redis pub adapter error:', error.message));
    subClient.on('error', (error) => console.warn('[realtime] Redis sub adapter error:', error.message));
    io.adapter(createAdapter(pubClient, subClient));
  }

  io.use((socket: Socket, next) => {
    void (async () => {
      try {
        const auth = socket.handshake.auth as ClientAuth;
        const token = auth?.token || (socket.handshake.query.token as string | undefined);
        if (!token) {
          if (auth?.viewerOnly) {
            socket.data.userId = null;
            socket.data.viewerOnly = true;
            return next();
          }
          return next(new Error('Authentication required'));
        }
        const payload = verifyAccessToken(token);
        const identity = await withTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({
          where: { id: payload.userId },
          select: { id: true, account_status: true, email_verified: true, auth_token_version: true, tenant_id: true, role: { select: { name: true } } },
        }));
        if (!identity || identity.account_status !== 'ACTIVE') return next(new Error('Account inactive'));
        // Same boundary as the HTTP middleware: a revoked token version or an
        // unverified address must not open private rooms (user/tenant/role,
        // conversations, notifications) over the realtime layer either.
        if (payload.tokenVersion !== identity.auth_token_version) return next(new Error('Session revoked'));
        if (!identity.email_verified) return next(new Error('Email verification required'));
        // Resolve roles/tenant from the database on every handshake. JWT claims
        // alone can outlive a role change or suspension and must not authorize rooms.
        socket.data.userId = identity.id;
        socket.data.roleName = identity.role.name;
        socket.data.tenantId = identity.tenant_id ?? null;
        socket.data.accessToken = token;
        next();
      } catch {
        next(new Error('Invalid or expired token'));
      }
    })();
  });

  io.on('connection', (socket: Socket) => {
    const userId: number | null = socket.data.userId ?? null;
    const accessToken: string | undefined = socket.data.accessToken;
    const roleName: string | undefined = socket.data.roleName;
    const tenantId: number | null = socket.data.tenantId ?? null;
    void socket.join('audience:public');

    // Private rooms are server-assigned only; clients cannot request arbitrary
    // user, tenant or role rooms. The shared mobile/web stream uses these rooms.
    if (userId) {
      void socket.join(`user:${userId}`);
      if (tenantId !== null) void socket.join(`tenant:${tenantId}`);
      if (roleName) {
        // A global role room receives only platform-scoped events (tenant_id NULL).
        // Tenant-specific admin events use the tenant-qualified room below.
        void socket.join(`role:${roleName}`);
        if (tenantId !== null) void socket.join(`tenant:${tenantId}:role:${roleName}`);
      }
      if (!userSockets.has(userId)) userSockets.set(userId, new Set());
      userSockets.get(userId)!.add(socket.id);
    }

    // Revalidate suspension/role/tenant and token expiry for long-lived sockets.
    // Any security change closes the connection; reconnect authenticates against
    // current server state before room access is restored.
    const identityTimer = userId && accessToken ? setInterval(() => {
      void (async () => {
        try {
          const tokenPayload = verifyAccessToken(accessToken);
          const identity = await withTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({
            where: { id: tokenPayload.userId },
            select: { account_status: true, email_verified: true, auth_token_version: true, tenant_id: true, role: { select: { name: true } } },
          }));
          if (!identity || identity.account_status !== 'ACTIVE' || !identity.email_verified || tokenPayload.tokenVersion !== identity.auth_token_version || identity.role.name !== roleName || (identity.tenant_id ?? null) !== tenantId) socket.disconnect(true);
        } catch {
          socket.disconnect(true);
        }
      })();
    }, 60_000) : null;
    identityTimer?.unref?.();

    // ---- Join a conversation room ----
    socket.on('conversation:join', async (conversationId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        await chatService.getConversationForUser(Number(conversationId), userId);
        socket.join(`conv:${conversationId}`);
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    // ---- Send a message ----
    socket.on('message:send', async (payload: { conversationId: number; body?: string; type?: string; attachmentUrl?: string; attachmentName?: string; attachmentSize?: number }, ack) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        const message = await chatService.sendMessage({
          conversationId: Number(payload.conversationId),
          senderId: userId,
          body: payload.body,
          type: payload.type as never,
          attachmentUrl: payload.attachmentUrl,
          attachmentName: payload.attachmentName,
          attachmentSize: payload.attachmentSize,
        });
        io.to(`conv:${payload.conversationId}`).emit('message:new', message);
        ack?.({ ok: true, message });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
        socket.emit('error', { message: error.message });
      }
    });

    // ---- Typing indicators ----
    socket.on('typing:start', (conversationId: number) => {
      if (!userId) return;
      socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId, typing: true });
    });
    socket.on('typing:stop', (conversationId: number) => {
      if (!userId) return;
      socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId, typing: false });
    });

    // ---- Read receipts ----
    socket.on('message:read', async (conversationId: number, ack) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        await chatService.markConversationRead(Number(conversationId), userId);
        socket.to(`conv:${conversationId}`).emit('message:read', { conversationId, userId });
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    // ---- Moderation ----
    socket.on('message:flag', async (messageId: number, reason: string | undefined, ack) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        const message = await chatService.flagMessage(Number(messageId), userId, reason);
        ack?.({ ok: true, message });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    // ---- WebRTC voice-call signaling (session 35) ----
    // WMPC relays SDP offers/answers and ICE candidates between the two
    // participants; the media itself flows peer-to-peer in the browser.
    socket.on('call:initiate', async (calleeUserId: number, ack?: (res: { ok: boolean; callId?: number; conversationId?: number; error?: string }) => void) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        const { initiateCall } = await import('../services/webrtcCall.service.js');
        const { call, conversationId } = await initiateCall(userId, Number(calleeUserId));
        emitToUser(Number(calleeUserId), 'call:incoming', { callId: call.id, callerId: userId, conversationId });
        ack?.({ ok: true, callId: call.id, conversationId });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    socket.on('call:accept', async (callId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        const { acceptCall } = await import('../services/webrtcCall.service.js');
        const call = await acceptCall(userId, Number(callId));
        emitToUser(call.caller_id, 'call:accepted', { callId: call.id, calleeId: userId });
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    socket.on('call:reject', async (callId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        const { rejectCall } = await import('../services/webrtcCall.service.js');
        const call = await rejectCall(userId, Number(callId));
        emitToUser(call.caller_id, 'call:rejected', { callId: call.id, calleeId: userId });
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    socket.on('call:end', async (callId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      if (!userId) return ack?.({ ok: false, error: 'Authentication required' });
      try {
        const { endCall } = await import('../services/webrtcCall.service.js');
        const call = await endCall(userId, Number(callId));
        emitToUser(call.caller_id, 'call:ended', { callId: call.id });
        emitToUser(call.callee_id, 'call:ended', { callId: call.id });
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    // SDP + ICE relay: tagged with the call id; the recipient socket
    // validates participation before forwarding to its peer connection.
    socket.on('call:offer', (payload: { callId: number; description: unknown }) => {
      if (!userId || !payload?.callId) return;
      import('../services/webrtcCall.service.js').then(({ getCall }) =>
        getCall(Number(payload.callId), userId).then((call) => {
          const target = call.caller_id === userId ? call.callee_id : call.caller_id;
          emitToUser(target, 'call:offer', { callId: payload.callId, description: payload.description, from: userId });
        }).catch(() => undefined)
      );
    });
    socket.on('call:answer', (payload: { callId: number; description: unknown }) => {
      if (!userId || !payload?.callId) return;
      import('../services/webrtcCall.service.js').then(({ getCall }) =>
        getCall(Number(payload.callId), userId).then((call) => {
          const target = call.caller_id === userId ? call.callee_id : call.caller_id;
          emitToUser(target, 'call:answer', { callId: payload.callId, description: payload.description, from: userId });
        }).catch(() => undefined)
      );
    });
    socket.on('call:ice', (payload: { callId: number; candidate: unknown }) => {
      if (!userId || !payload?.callId) return;
      import('../services/webrtcCall.service.js').then(({ getCall }) =>
        getCall(Number(payload.callId), userId).then((call) => {
          const target = call.caller_id === userId ? call.callee_id : call.caller_id;
          emitToUser(target, 'call:ice', { callId: payload.callId, candidate: payload.candidate, from: userId });
        }).catch(() => undefined)
      );
    });

    // ---- Marketplace Applause — live-stream viewing rooms ----
    // Viewers join the room for the stream they are watching so the confirmed
    // applause total can be broadcast to everyone present. The room is a
    // broadcast address only: it grants no read access, and the count it
    // carries is the public counter any viewer could fetch over HTTP anyway.
    socket.on('stream:join', (streamId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const id = Number(streamId);
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid stream id' });
        return;
      }
      void socket.join(streamRoom(id));
      ack?.({ ok: true });
    });

    socket.on('stream:leave', (streamId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const id = Number(streamId);
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid stream id' });
        return;
      }
      void socket.leave(streamRoom(id));
      ack?.({ ok: true });
    });

    // ---- WebRTC Live Video Broadcast Signaling ----
    // Verified-owner 1-to-N live video/audio relay: only the DB-verified stream
    // owner can register as broadcaster for `streamId`, and viewer SDP/ICE
    // exchanges are strictly bounded to viewer <-> verified broadcaster.
    socket.on('stream:broadcaster:start', async (streamId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const id = Number(streamId);
      if (!userId) {
        ack?.({ ok: false, error: 'Authentication required' });
        return;
      }
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid stream id' });
        return;
      }
      try {
        const { getStream } = await import('../services/livestream.service.js');
        const stream = await getStream(id);
        if (stream.vendor_id !== userId) {
          ack?.({ ok: false, error: 'Only the stream owner can broadcast' });
          return;
        }
        streamBroadcasters.set(id, socket.id);
        void socket.join(streamRoom(id));
        io.to(streamRoom(id)).emit('stream:live-feed', { streamId: id, live: true });
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error?.message || 'Unable to start live broadcast' });
      }
    });

    socket.on('stream:broadcaster:stop', (streamId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const id = Number(streamId);
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid stream id' });
        return;
      }
      if (streamBroadcasters.get(id) === socket.id) {
        streamBroadcasters.delete(id);
        io.to(streamRoom(id)).emit('stream:live-feed', { streamId: id, live: false });
      }
      ack?.({ ok: true });
    });

    socket.on('stream:viewer:watch', (streamId: number, ack?: (res: { ok: boolean; broadcasterOnline?: boolean; error?: string }) => void) => {
      const id = Number(streamId);
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid stream id' });
        return;
      }
      void socket.join(streamRoom(id));
      const broadcasterSocketId = streamBroadcasters.get(id);
      if (broadcasterSocketId && broadcasterSocketId !== socket.id) {
        io.to(broadcasterSocketId).emit('stream:viewer:joined', { streamId: id, viewerSocketId: socket.id });
        ack?.({ ok: true, broadcasterOnline: true });
        return;
      }
      ack?.({ ok: true, broadcasterOnline: false });
    });

    socket.on('stream:webrtc:offer', (payload: { streamId: number; targetSocketId: string; description: unknown }) => {
      const id = Number(payload?.streamId);
      if (!Number.isInteger(id) || id <= 0 || !payload?.targetSocketId || !payload?.description) return;
      if (streamBroadcasters.get(id) !== socket.id) return;
      io.to(payload.targetSocketId).emit('stream:webrtc:offer', {
        streamId: id,
        broadcasterSocketId: socket.id,
        description: payload.description,
      });
    });

    socket.on('stream:webrtc:answer', (payload: { streamId: number; broadcasterSocketId: string; description: unknown }) => {
      const id = Number(payload?.streamId);
      if (!Number.isInteger(id) || id <= 0 || !payload?.broadcasterSocketId || !payload?.description) return;
      if (streamBroadcasters.get(id) !== payload.broadcasterSocketId) return;
      io.to(payload.broadcasterSocketId).emit('stream:webrtc:answer', {
        streamId: id,
        viewerSocketId: socket.id,
        description: payload.description,
      });
    });

    socket.on('stream:webrtc:ice', (payload: { streamId: number; targetSocketId: string; candidate: unknown }) => {
      const id = Number(payload?.streamId);
      if (!Number.isInteger(id) || id <= 0 || !payload?.targetSocketId || !payload?.candidate) return;
      const verifiedBroadcaster = streamBroadcasters.get(id);
      if (!verifiedBroadcaster) return;
      if (socket.id !== verifiedBroadcaster && payload.targetSocketId !== verifiedBroadcaster) return;
      io.to(payload.targetSocketId).emit('stream:webrtc:ice', {
        streamId: id,
        fromSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    // ---- Auction Module (Session 37) — live bidding rooms ----
    // The room is a BROADCAST address only. Joining grants no data
    // access; every payload emitted into an auction room is composed
    // server-side from committed database rows and contains masked
    // bidder labels — never PII, and never an authoritative price a
    // client could act on without re-reading the API.
    socket.on('auction:join', (auctionId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const id = Number(auctionId);
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid auction id' });
        return;
      }
      void socket.join(auctionRoom(id));
      ack?.({ ok: true });
    });

    socket.on('auction:leave', (auctionId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const id = Number(auctionId);
      if (!Number.isInteger(id) || id <= 0) {
        ack?.({ ok: false, error: 'Invalid auction id' });
        return;
      }
      void socket.leave(auctionRoom(id));
      ack?.({ ok: true });
    });

    socket.on('disconnect', () => {
      if (identityTimer) clearInterval(identityTimer);
      if (userId) {
        const sockets = userSockets.get(userId);
        if (sockets) {
          sockets.delete(socket.id);
          if (sockets.size === 0) userSockets.delete(userId);
        }
      }
      for (const [streamId, broadcasterSocketId] of streamBroadcasters.entries()) {
        if (broadcasterSocketId === socket.id) {
          streamBroadcasters.delete(streamId);
          io.to(streamRoom(streamId)).emit('stream:live-feed', { streamId, live: false });
        }
      }
    });
  });

  ioInstance = io;
  startRealtimeOutbox(io);
  return io;
}

// Emit a live event to every socket owned by a user (e.g. notification badge)
export function emitToUser(userId: number, event: string, payload: unknown) {
  if (!ioInstance) return;
  const socketIds = userSockets.get(userId);
  if (!socketIds) return;
  for (const socketId of socketIds) {
    ioInstance.to(socketId).emit(event, payload);
  }
}

/**
 * Broadcast to everyone in a room.
 *
 * Used by Marketplace Applause to push the server-authoritative total to the
 * viewers of a stream. Callers pass the CONFIRMED server total, never a
 * client-supplied delta, so a client cannot inject a number into another
 * viewer's UI — the worst it can do is trigger a broadcast of the real count.
 * No-op before the socket server has been initialised (workers, tests).
 */
export function emitToRoom(room: string, event: string, payload: unknown): boolean {
  if (!ioInstance) return false;
  ioInstance.to(room).emit(event, payload);
  return true;
}

/**
 * Broadcast a committed auction state change to everyone in the
 * auction's room. Called ONLY from auction.service post-commit hooks,
 * so a rolled-back bid can never be broadcast. Payloads are
 * server-composed and privacy-masked.
 */
export function broadcastAuctionEvent(auctionId: number, event: string, payload: unknown): boolean {
  if (!ioInstance) return false;
  ioInstance.to(auctionRoom(auctionId)).emit(event, payload);
  return true;
}
