'use client';

import { io, type Socket } from 'socket.io-client';
import { API_BASE } from './api';

let socket: Socket | null = null;
let socketToken: string | null = null;

/** Socket.IO is disabled when the API is deployed as Vercel Functions; REST polling takes over. */
const SOCKET_ENABLED = process.env.NEXT_PUBLIC_SOCKET_ENABLED !== 'false';

export function getSocket(token: string): Socket {
  if (socket && socketToken === token) {
    if (SOCKET_ENABLED && !socket.connected) socket.connect();
    return socket;
  }
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }
  socketToken = token;
  socket = io(API_BASE, {
    auth: { token },
    transports: ['websocket', 'polling'],
    autoConnect: SOCKET_ENABLED,
    reconnection: SOCKET_ENABLED,
    reconnectionDelay: 1500,
    reconnectionAttempts: SOCKET_ENABLED ? Infinity : 0,
  });
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }
  socket = null;
  socketToken = null;
}
