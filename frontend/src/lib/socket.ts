'use client';

import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

// ---- Socket.io singleton (Step 19 real-time chat) ----
// Lazily connects with the JWT in the handshake; callers import
// getSocket() and attach listeners.

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  if (typeof window === 'undefined') return null;
  if (socket) return socket;

  const baseUrl = ((process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')).replace(/\/api\/v1$/, '');

  socket = io(baseUrl, {
    auth: { token: getAccessToken() },
    transports: ['websocket'],
    reconnectionAttempts: 5,
  });

  socket.on('connect_error', (err) => {
    console.warn('[socket] connect error:', err.message);
  });

  return socket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
