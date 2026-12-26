'use client';

import { io, Socket } from 'socket.io-client';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';

let socket: Socket | null = null;

export function getSocket(matchId: string, since = -1, token?: string): Socket {
  if (socket?.connected) return socket;

  socket = io(WS_URL, {
    path: '/ws',
    transports: ['websocket', 'polling'],
    query: { matchId, since, ...(token ? { token } : {}) },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
