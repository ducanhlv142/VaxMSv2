import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { ChatGateway } from '../src/modules/chat/chat.gateway.js';
import { createApp, ORIGIN, seedUser, type TestApp } from './helpers.js';

let t: TestApp;
let base: string;
const sockets: Socket[] = [];

beforeAll(async () => {
  t = await createApp();
  await t.app.listen(0);
  base = `http://127.0.0.1:${(t.app.getHttpServer().address() as AddressInfo).port}`;
});
afterAll(async () => {
  for (const s of sockets) s.disconnect();
  await t.app.close();
});

/** Signs in over HTTP and returns the session cookie, as a browser would hold it. */
async function cookieFor(email: string): Promise<string> {
  const res = await t
    .http()
    .post('/api/auth/login')
    .set('Origin', ORIGIN)
    .send({ email, password: 'Passw0rd!' })
    .expect(200);
  return (res.headers['set-cookie'] as unknown as string[])
    .map((c) => c.split(';')[0])
    .join('; ');
}

/** Connects like the web app; resolves 'connected' or 'rejected'. */
function connect(
  cookie: string | null,
  origin = ORIGIN,
): Promise<{ socket: Socket; state: 'connected' | 'rejected' }> {
  const socket = io(base, {
    path: '/api/socket.io',
    transports: ['websocket'],
    reconnection: false,
    extraHeaders: { origin, ...(cookie ? { cookie } : {}) },
  });
  sockets.push(socket);
  return new Promise((resolve) => {
    let connected = false;
    socket.on('connect', () => {
      connected = true;
      // The server decides after the handshake: wait a moment for a disconnect.
      setTimeout(
        () =>
          resolve({
            socket,
            state: socket.connected ? 'connected' : 'rejected',
          }),
        300,
      );
    });
    socket.on(
      'disconnect',
      () => connected && resolve({ socket, state: 'rejected' }),
    );
    socket.on('connect_error', () => resolve({ socket, state: 'rejected' }));
  });
}

function next(socket: Socket, event: string, ms = 2000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`no ${event} within ${ms}ms`)),
      ms,
    );
    socket.once(event, (e: unknown) => {
      clearTimeout(timer);
      resolve(e);
    });
  });
}

function nothing(socket: Socket, event: string, ms = 500): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(true), ms);
    socket.once(event, () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

describe('chat', () => {
  let customerCookie: string;
  let staffCookie: string;
  let otherCookie: string;
  beforeAll(async () => {
    await seedUser(t, 'customer', 'hoi@example.com');
    await seedUser(t, 'customer', 'nguoi.khac@example.com');
    await seedUser(t, 'staff', 'tu.van@vaxms.vn');
    customerCookie = await cookieFor('hoi@example.com');
    staffCookie = await cookieFor('tu.van@vaxms.vn');
    otherCookie = await cookieFor('nguoi.khac@example.com');
  });

  it('refuses sockets without a session, and from another site', async () => {
    expect((await connect(null)).state).toBe('rejected');
    expect((await connect(customerCookie, 'https://evil.example')).state).toBe(
      'rejected',
    );
  });

  it('delivers a customer message to staff and to that customer only; the staff reply comes back', async () => {
    const me = (await connect(customerCookie)).socket;
    const desk = (await connect(staffCookie)).socket;
    const stranger = (await connect(otherCookie)).socket;
    expect(me.connected && desk.connected && stranger.connected).toBe(true);

    const atDesk = next(desk, 'chat:message');
    const atMe = next(me, 'chat:message');
    const notStranger = nothing(stranger, 'chat:message');
    const sent = await t
      .http()
      .post('/api/chat/messages')
      .set('Origin', ORIGIN)
      .set('Cookie', customerCookie)
      .send({ body: '  Bé 2 tháng tiêm 6in1 được chưa ạ?  ' })
      .expect(201);
    expect(sent.body).toMatchObject({
      body: 'Bé 2 tháng tiêm 6in1 được chưa ạ?',
      senderSide: 'customer',
    });
    expect(await atDesk).toMatchObject({
      type: 'message',
      message: { body: 'Bé 2 tháng tiêm 6in1 được chưa ạ?' },
    });
    await atMe;
    expect(await notStranger).toBe(true);

    const inbox = await t
      .http()
      .get('/api/staff/chat')
      .set('Cookie', staffCookie)
      .expect(200);
    const thread = inbox.body.items[0];
    expect(thread).toMatchObject({
      unread: true,
      lastMessage: 'Bé 2 tháng tiêm 6in1 được chưa ạ?',
      customer: { email: 'hoi@example.com' },
    });

    const reply = next(me, 'chat:message');
    await t
      .http()
      .post(`/api/staff/chat/${thread.id}/messages`)
      .set('Origin', ORIGIN)
      .set('Cookie', staffCookie)
      .send({ body: 'Dạ được ạ.' })
      .expect(201);
    expect(await reply).toMatchObject({
      message: { senderSide: 'staff', body: 'Dạ được ạ.' },
    });
    const after = await t
      .http()
      .get('/api/staff/chat')
      .set('Cookie', staffCookie)
      .expect(200);
    expect(after.body.items[0]).toMatchObject({
      unread: false,
      assignedStaffId: expect.any(String),
    });

    const mine = await t
      .http()
      .get('/api/chat')
      .set('Cookie', customerCookie)
      .expect(200);
    expect(mine.body.messages.map((m: { body: string }) => m.body)).toEqual([
      'Bé 2 tháng tiêm 6in1 được chưa ạ?',
      'Dạ được ạ.',
    ]);
  });

  it('keeps customers out of the staff inbox and validates messages', async () => {
    await t
      .http()
      .get('/api/staff/chat')
      .set('Cookie', customerCookie)
      .expect(403);
    await t
      .http()
      .post('/api/chat/messages')
      .set('Origin', ORIGIN)
      .set('Cookie', customerCookie)
      .send({ body: '   ' })
      .expect(400);
    await t
      .http()
      .post('/api/chat/messages')
      .set('Origin', ORIGIN)
      .set('Cookie', customerCookie)
      .send({ body: 'x'.repeat(2001) })
      .expect(400);
  });

  it('a socket whose session ended is cut off at the next check', async () => {
    const cookie = await cookieFor('hoi@example.com');
    const { socket } = await connect(cookie);
    expect(socket.connected).toBe(true);
    await t
      .http()
      .post('/api/auth/logout')
      .set('Origin', ORIGIN)
      .set('Cookie', cookie)
      .expect(204);
    const dropped = next(socket, 'disconnect');
    await t.app.get(ChatGateway).recheckAll();
    await dropped;
    expect(socket.connected).toBe(false);
  });
});
