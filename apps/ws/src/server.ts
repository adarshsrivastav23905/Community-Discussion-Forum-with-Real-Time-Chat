import 'dotenv/config';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import jwt from 'jsonwebtoken';
import { createServer } from 'node:http';
import { Server, Socket } from 'socket.io';

const PORT = Number(process.env.WS_PORT ?? 4001);
const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';
const JWT_SECRET = process.env.JWT_SECRET ?? 'change-me';
const API_URL = process.env.API_URL ?? 'http://localhost:3001';
const ORIGINS = (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((s) => s.trim());

type Presence = { userId: string; username: string };

const httpServer = createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', service: 'websocket' }));
    return;
  }
  res.writeHead(404);
  res.end();
});
const io = new Server(httpServer, { cors: { origin: ORIGINS, credentials: true } });

// Redis pub/sub adapter: any number of WS nodes can serve the same rooms.
const pub = new Redis(REDIS_URL);
const sub = pub.duplicate();
io.adapter(createAdapter(pub, sub));

// The API publishes persisted notifications here; we fan them out to the user's sockets.
const notifySub = pub.duplicate();
notifySub.subscribe('notify');
notifySub.on('message', (_channel, raw) => {
  try {
    const { userId, notification } = JSON.parse(raw);
    io.to(`user:${userId}`).emit('notification', notification);
  } catch { /* ignore malformed */ }
});

const kickSub = pub.duplicate();
kickSub.subscribe('socket-kick');
kickSub.on('message', (_channel, raw) => {
  try {
    const { userId, reason } = JSON.parse(raw);
    const room = `user:${userId}`;
    io.to(room).emit('session:revoked', { reason });
    io.in(room).disconnectSockets(true);
  } catch { /* ignore malformed */ }
});

const eventSub = pub.duplicate();
eventSub.subscribe('socket-broadcast');
eventSub.on('message', (_channel, raw) => {
  try {
    const { event, roomId, data } = JSON.parse(raw);
    if (typeof event === 'string' && typeof roomId === 'string') io.to(roomId).emit(event, data);
  } catch { /* ignore malformed */ }
});

/** Authenticate every connection. The user id comes from the verified JWT, never from client-supplied fields. */
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('unauthorized'));
  try {
    const p = jwt.verify(token, JWT_SECRET) as { sub: string; username: string };
    socket.data.userId = p.sub;
    socket.data.username = p.username;
    socket.data.token = token;
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

async function api(path: string, token: string, init: RequestInit = {}) {
  const res = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
  });
  const body: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.message ? [].concat(body.message).join(', ') : `API ${res.status}`);
  return body;
}

/** Who is currently in a room, across all WS nodes. */
async function broadcastPresence(roomId: string, excludeSocketId?: string) {
  const sockets = await io.in(roomId).fetchSockets();
  const seen = new Map<string, Presence>();
  for (const s of sockets) {
    if (s.id === excludeSocketId) continue;
    seen.set(s.data.userId, { userId: s.data.userId, username: s.data.username });
  }
  io.to(roomId).emit('presence:update', { roomId, users: [...seen.values()] });
}

const isChatRoom = (socket: Socket, room: string) => room !== socket.id && !room.startsWith('user:');

io.on('connection', (socket) => {
  const { userId, username, token } = socket.data as { userId: string; username: string; token: string };
  const typingTimers = new Map<string, NodeJS.Timeout>();
  const messageTimes: number[] = [];
  socket.join(`user:${userId}`); // personal room for notifications

  // Join a room (the API decides whether this user may: public channel or DM member).
  socket.on('room:join', async (roomId: string, ack?: (r: any) => void) => {
    try {
      await api(`/chat/rooms/${encodeURIComponent(roomId)}`, token);
      await socket.join(roomId);
      await broadcastPresence(roomId);
      ack?.({ ok: true });
    } catch (e: any) {
      ack?.({ error: e.message });
    }
  });

  socket.on('room:leave', async (roomId: string) => {
    await socket.leave(roomId);
    await broadcastPresence(roomId);
    socket.to(roomId).emit('typing', { roomId, userId, username, isTyping: false });
  });

  socket.on('typing', (payload: { roomId?: string; isTyping?: boolean } = {}) => {
    const { roomId, isTyping } = payload;
    if (!roomId || !socket.rooms.has(roomId)) return;
    const key = roomId;
    const timer = typingTimers.get(key);
    if (timer) clearTimeout(timer);
    socket.to(roomId).emit('typing', { roomId, userId, username, isTyping: !!isTyping });
    if (isTyping) {
      typingTimers.set(key, setTimeout(() => {
        socket.to(roomId).emit('typing', { roomId, userId, username, isTyping: false });
        typingTimers.delete(key);
      }, 5000));
    } else {
      typingTimers.delete(key);
    }
  });

  // Persist via the API (auth, membership, validation, notifications), then broadcast the saved row.
  socket.on('message:send', async (data: { roomId: string; text?: string; type?: string; fileUrl?: string; clientId?: string }, ack?: (r: any) => void) => {
    try {
      const now = Date.now();
      while (messageTimes.length && now - messageTimes[0] >= 10_000) messageTimes.shift();
      if (messageTimes.length >= 8) throw new Error('You are sending messages too quickly');
      messageTimes.push(now);
      if (!data?.roomId) throw new Error('A room is required');
      if (!socket.rooms.has(data.roomId)) throw new Error('Join the room first');
      const message = await api(`/chat/rooms/${encodeURIComponent(data.roomId)}/messages`, token, {
        method: 'POST',
        body: JSON.stringify({ text: data.text, type: data.type, fileUrl: data.fileUrl, clientId: data.clientId }),
      });
      io.to(data.roomId).emit('message:new', message);
      ack?.({ ok: true, id: message.id });
    } catch (e: any) {
      ack?.({ error: e.message });
    }
  });

  socket.on('disconnecting', () => {
    for (const timer of typingTimers.values()) clearTimeout(timer);
    typingTimers.clear();
    for (const room of socket.rooms) {
      if (!isChatRoom(socket, room)) continue;
      socket.to(room).emit('typing', { roomId: room, userId, username, isTyping: false });
      broadcastPresence(room, socket.id).catch(() => undefined);
    }
  });
});

httpServer.listen(PORT, () => console.log(`WS gateway listening on :${PORT}`));
