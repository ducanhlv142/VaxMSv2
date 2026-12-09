import { io, type Socket } from 'socket.io-client';

let socket: Socket | null = null;

/** One socket per tab, authenticated by the session cookie. Push only: messages are sent over HTTP. */
export function getSocket(): Socket {
  socket ??= io({ path: '/api/socket.io', transports: ['websocket'], withCredentials: true });
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}
