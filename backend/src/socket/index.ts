import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/token.js';
import * as chatService from '../services/chat.service.js';

// ---- Step 19 — Socket.io real-time layer ----
// Events:
//   client → server:  conversation:join, message:send, typing:start,
//                     typing:stop, message:read, message:flag
//   server → client:  message:new, typing, message:read, error
// Auth: JWT from handshake auth.token (or query).

interface ClientAuth {
  token?: string;
}

const userSockets = new Map<number, Set<string>>();
let ioInstance: Server | null = null;

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: true, credentials: true },
  });

  io.use((socket: Socket, next) => {
    try {
      const auth = socket.handshake.auth as ClientAuth;
      const token = auth.token || (socket.handshake.query.token as string | undefined);
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.userId;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId: number = socket.data.userId;

    // Track socket per user for cross-socket targeting
    if (!userSockets.has(userId)) userSockets.set(userId, new Set());
    userSockets.get(userId)!.add(socket.id);

    // ---- Join a conversation room ----
    socket.on('conversation:join', async (conversationId: number, ack?: (res: { ok: boolean; error?: string }) => void) => {
      try {
        const conv = await chatService.getConversationForUser(Number(conversationId), userId);
        socket.join(`conv:${conversationId}`);
        ack?.({ ok: true });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    // ---- Send a message ----
    socket.on('message:send', async (payload: { conversationId: number; body?: string; type?: string; attachmentUrl?: string; attachmentName?: string; attachmentSize?: number }, ack) => {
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
      socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId, typing: true });
    });
    socket.on('typing:stop', (conversationId: number) => {
      socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId, typing: false });
    });

    // ---- Read receipts ----
    socket.on('message:read', async (conversationId: number, ack) => {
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
      try {
        const message = await chatService.flagMessage(Number(messageId), userId, reason);
        ack?.({ ok: true, message });
      } catch (error: any) {
        ack?.({ ok: false, error: error.message });
      }
    });

    socket.on('disconnect', () => {
      const sockets = userSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) userSockets.delete(userId);
      }
    });
  });

  ioInstance = io;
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
