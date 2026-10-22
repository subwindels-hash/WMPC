'use client';

import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

// ---- Socket.io singleton (Step 19 real-time chat + live broadcast rooms) ----
// Lazily connects with the JWT in the handshake; callers import
// getSocket() and attach listeners. Public viewers on /live without a JWT
// can connect via getViewerSocket() with `viewerOnly: true`.

let socket: Socket | null = null;
let socketToken: string | null = null;
let viewerSocket: Socket | null = null;

function resolveBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '').replace(/\/api\/v1$/, '');
}

export function getSocket(): Socket | null {
  if (typeof window === 'undefined') return null;
  const currentToken = getAccessToken();
  if (socket && socketToken === currentToken) return socket;

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  socketToken = currentToken;
  socket = io(resolveBaseUrl(), {
    auth: (callback) => callback({ token: getAccessToken() }),
    transports: ['websocket', 'polling'],
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 30000,
  });

  socket.on('connect_error', (err) => {
    console.warn('[socket] connect error:', err.message);
  });

  return socket;
}

export function getViewerSocket(): Socket | null {
  if (typeof window === 'undefined') return null;
  if (getAccessToken()) return getSocket();
  if (viewerSocket) return viewerSocket;

  viewerSocket = io(resolveBaseUrl(), {
    auth: { viewerOnly: true },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
  });

  viewerSocket.on('connect_error', (err) => {
    console.warn('[viewer-socket] connect error:', err.message);
  });

  return viewerSocket;
}

export function disconnectSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
    socketToken = null;
  }
  if (viewerSocket) {
    viewerSocket.disconnect();
    viewerSocket = null;
  }
}
