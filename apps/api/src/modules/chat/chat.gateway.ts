import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common';
import { WsAuthenticator } from '@nestjs/authentication';
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayInit,
} from '@nestjs/websockets';
import type { Subscription } from 'rxjs';
import type { Server, Socket } from 'socket.io';
import { trustedOrigins, validateEnv } from '../../config/env.js';
import type { User } from '../../entities/index.js';
import { ChatService, type ChatEvent } from './chat.service.js';

/** How often open sockets are re-checked, so a sign-out, a lock or a role change cuts them off. */
export const RECHECK_MS = 60_000;

const STAFF_ROLES = new Set(['admin', 'staff', 'doctor']);

/**
 * Server → browser push only. Messages are sent over HTTP (validated,
 * rate-limited, authorized like any route); the socket just tells the
 * people in the thread that something happened.
 * Rooms: `customer:<userId>` for the customer, `staff` for everyone at the center.
 */
@WebSocketGateway({ path: '/api/socket.io', serveClient: false })
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy
{
  private readonly logger = new Logger(ChatGateway.name);
  private readonly origins = new Set(trustedOrigins(validateEnv(process.env)));
  private sub?: Subscription;
  private timer?: NodeJS.Timeout;

  @WebSocketServer() server: Server;

  constructor(
    @Inject(WsAuthenticator) private readonly wsAuth: WsAuthenticator,
    @Inject(ChatService) private readonly chat: ChatService,
  ) {}

  afterInit() {
    this.sub = this.chat.events$.subscribe((e) => this.push(e));
    this.timer = setInterval(() => void this.recheckAll(), RECHECK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    this.sub?.unsubscribe();
    clearInterval(this.timer);
  }

  async handleConnection(client: Socket) {
    // Browsers send cookies on cross-site WebSocket upgrades too: only our own pages may connect.
    const origin = client.handshake.headers.origin;
    if (origin && !this.origins.has(origin)) {
      client.disconnect(true);
      return;
    }
    const result = await this.wsAuth.authenticateConnection(
      client,
      client.request,
    );
    const user = result?.user as User | undefined;
    if (!user) {
      client.disconnect(true);
      return;
    }
    this.join(client, user);
  }

  private join(client: Socket, user: User) {
    client.data.userId = user.id;
    void client.join(`customer:${user.id}`);
    if (STAFF_ROLES.has(user.role)) void client.join('staff');
    else void client.leave('staff');
  }

  /** Re-authenticates every socket: revoked sessions and locked users are dropped, role changes applied. */
  async recheckAll(): Promise<void> {
    const sockets = await this.server.fetchSockets();
    for (const remote of sockets) {
      const client = this.server.sockets.sockets.get(remote.id);
      if (!client) continue;
      const result = await this.wsAuth.authenticateConnection(
        client,
        client.request,
      );
      const user = result?.user as User | undefined;
      if (!user || user.id !== client.data.userId) client.disconnect(true);
      else this.join(client, user);
    }
  }

  private push(e: ChatEvent) {
    this.server
      .to(`customer:${e.customerId}`)
      .to('staff')
      .emit(`chat:${e.type}`, e);
  }
}
