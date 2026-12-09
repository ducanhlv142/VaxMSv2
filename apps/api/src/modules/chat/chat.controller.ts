import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import {
  paginationSchema,
  uuidParam,
} from '../../common/schemas/pagination.js';
import type { User } from '../../entities/index.js';
import { AccessPolicy } from '../auth/access.policy.js';
import { ChatService } from './chat.service.js';

const sendSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Tin nhắn trống')
    .max(2000, 'Tin nhắn tối đa 2000 ký tự'),
});
const pageSchema = z.object({ before: z.string().regex(/^\d+$/).optional() });
const inboxSchema = paginationSchema.extend({
  status: z.enum(['open', 'closed']).optional(),
  search: z.string().trim().max(100).optional(),
});
const statusSchema = z.object({ status: z.enum(['open', 'closed']) });
const SEND_LIMIT = { default: { limit: 30, ttl: 60_000 } };

/** The signed-in customer's own support thread. */
@Controller('chat')
export class ChatController {
  constructor(@Inject(ChatService) private readonly chat: ChatService) {}

  @Can.Anyone()
  @Get()
  async thread(
    @CurrentUser() u: User,
    @Query({ schema: pageSchema }) q: z.infer<typeof pageSchema>,
  ) {
    const c = await this.chat.mine(u);
    return {
      conversation: c,
      messages: await this.chat.messages(c.id, q.before),
    };
  }

  @Can.Anyone()
  @Throttle(SEND_LIMIT)
  @Post('messages')
  async send(
    @CurrentUser() u: User,
    @Body({ schema: sendSchema }) dto: z.infer<typeof sendSchema>,
  ) {
    return this.chat.send(u, await this.chat.mine(u), 'customer', dto.body);
  }

  @Can.Anyone()
  @Post('read')
  @HttpCode(204)
  async read(@CurrentUser() u: User) {
    await this.chat.markRead(await this.chat.mine(u), 'customer');
  }
}

@Controller('staff/chat')
export class StaffChatController {
  constructor(@Inject(ChatService) private readonly chat: ChatService) {}

  @Can(AccessPolicy, 'clinic')
  @Get()
  inbox(@Query({ schema: inboxSchema }) q: z.infer<typeof inboxSchema>) {
    return this.chat.inbox(q);
  }

  @Can(AccessPolicy, 'clinic')
  @Get(':id')
  async thread(
    @Param('id', { schema: uuidParam }) id: string,
    @Query({ schema: pageSchema }) q: z.infer<typeof pageSchema>,
  ) {
    return {
      conversation: await this.chat.get(id),
      messages: await this.chat.messages(id, q.before),
    };
  }

  @Can(AccessPolicy, 'clinic')
  @Throttle(SEND_LIMIT)
  @Post(':id/messages')
  async send(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: sendSchema }) dto: z.infer<typeof sendSchema>,
  ) {
    return this.chat.send(u, await this.chat.get(id), 'staff', dto.body);
  }

  @Can(AccessPolicy, 'clinic')
  @Post(':id/read')
  @HttpCode(204)
  async read(@Param('id', { schema: uuidParam }) id: string) {
    await this.chat.markRead(await this.chat.get(id), 'staff');
  }

  @Can(AccessPolicy, 'clinic')
  @Post(':id/status')
  @HttpCode(200)
  async status(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: statusSchema }) dto: z.infer<typeof statusSchema>,
  ) {
    return this.chat.setStatus(await this.chat.get(id), dto.status, u.id);
  }
}
