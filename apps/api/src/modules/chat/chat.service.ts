import { Inject, Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import { DataSource, LessThan } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import type { Paginated } from '../../common/schemas/pagination.js';
import { containsPattern } from '../../common/utils/like.js';
import { ChatMessage, Conversation, type User } from '../../entities/index.js';

export interface ChatEvent {
  type: 'message' | 'read' | 'status';
  conversationId: string;
  customerId: string;
  message?: ChatMessageView;
  conversation?: Partial<Conversation>;
}

export interface ChatMessageView {
  id: string;
  conversationId: string;
  senderSide: 'customer' | 'staff';
  senderName: string;
  body: string;
  createdAt: Date;
}

export const MESSAGE_PAGE = 50;

@Injectable()
export class ChatService {
  /** What happened, for the gateway to push to the people in the thread. */
  readonly events$ = new Subject<ChatEvent>();

  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  /** The customer's thread, created on first use. */
  async mine(customer: User): Promise<Conversation> {
    const repo = this.db.getRepository(Conversation);
    await repo
      .createQueryBuilder()
      .insert()
      .into(Conversation)
      .values({ customerId: customer.id, status: 'open' })
      .orIgnore()
      .execute();
    return repo.findOneByOrFail({ customerId: customer.id });
  }

  async get(id: string): Promise<Conversation> {
    const c = await this.db
      .getRepository(Conversation)
      .findOne({
        where: { id },
        relations: { customer: true, assignedStaff: true },
      });
    if (!c)
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy cuộc trò chuyện');
    return c;
  }

  /** Newest page, or the page before message `before`; returned oldest first. */
  async messages(
    conversationId: string,
    before?: string,
  ): Promise<ChatMessageView[]> {
    const rows = await this.db.getRepository(ChatMessage).find({
      where: before
        ? { conversationId, id: LessThan(before) }
        : { conversationId },
      relations: { sender: true },
      order: { id: 'DESC' },
      take: MESSAGE_PAGE,
    });
    return rows.reverse().map(view);
  }

  async send(
    sender: User,
    conversation: Conversation,
    side: 'customer' | 'staff',
    body: string,
  ): Promise<ChatMessageView> {
    const now = new Date();
    const msg = await this.db.transaction(async (em) => {
      const repo = em.getRepository(ChatMessage);
      const m = await repo.save(
        repo.create({
          conversationId: conversation.id,
          senderId: sender.id,
          senderSide: side,
          body,
        }),
      );
      const patch: Partial<Conversation> = {
        lastMessageAt: now,
        status: 'open',
      };
      if (side === 'staff') {
        patch.staffReadAt = now;
        if (!conversation.assignedStaffId) patch.assignedStaffId = sender.id;
      } else {
        patch.customerReadAt = now;
      }
      await em
        .getRepository(Conversation)
        .update({ id: conversation.id }, patch);
      return m;
    });
    const v = view(Object.assign(msg, { sender }));
    this.events$.next({
      type: 'message',
      conversationId: conversation.id,
      customerId: conversation.customerId,
      message: v,
    });
    return v;
  }

  async markRead(
    conversation: Conversation,
    side: 'customer' | 'staff',
  ): Promise<void> {
    const at = new Date();
    await this.db
      .getRepository(Conversation)
      .update(
        { id: conversation.id },
        side === 'staff' ? { staffReadAt: at } : { customerReadAt: at },
      );
    this.events$.next({
      type: 'read',
      conversationId: conversation.id,
      customerId: conversation.customerId,
      conversation:
        side === 'staff' ? { staffReadAt: at } : { customerReadAt: at },
    });
  }

  async setStatus(
    conversation: Conversation,
    status: 'open' | 'closed',
    staffId: string,
  ): Promise<Conversation> {
    await this.db
      .getRepository(Conversation)
      .update(
        { id: conversation.id },
        { status, assignedStaffId: conversation.assignedStaffId ?? staffId },
      );
    this.events$.next({
      type: 'status',
      conversationId: conversation.id,
      customerId: conversation.customerId,
      conversation: { status },
    });
    return this.get(conversation.id);
  }

  /** Staff inbox: unread first, then most recent. */
  async inbox(q: {
    status?: 'open' | 'closed';
    search?: string;
    page: number;
    pageSize: number;
  }): Promise<
    Paginated<Conversation & { unread: boolean; lastMessage: string | null }>
  > {
    const qb = this.db
      .getRepository(Conversation)
      .createQueryBuilder('c')
      .innerJoinAndSelect('c.customer', 'u')
      .leftJoinAndSelect('c.assignedStaff', 's')
      .where('c.lastMessageAt IS NOT NULL')
      .addSelect(
        'CASE WHEN c.staff_read_at IS NULL OR c.staff_read_at < c.last_message_at THEN 0 ELSE 1 END',
        'read_rank',
      )
      .orderBy('read_rank', 'ASC')
      .addOrderBy('c.lastMessageAt', 'DESC');
    if (q.status) qb.andWhere('c.status = :st', { st: q.status });
    if (q.search)
      qb.andWhere(
        '(u.fullName LIKE :s OR u.email LIKE :s OR u.phone LIKE :s)',
        { s: containsPattern(q.search) },
      );
    // Only many-to-one joins, so plain OFFSET/LIMIT pages correctly.
    const [rows, total] = await qb
      .offset((q.page - 1) * q.pageSize)
      .limit(q.pageSize)
      .getManyAndCount();
    const last = rows.length
      ? ((await this.db.query(
          `SELECT m.conversation_id AS cid, m.body FROM chat_messages m
           JOIN (SELECT conversation_id, MAX(id) AS id FROM chat_messages WHERE conversation_id IN (?) GROUP BY conversation_id) x ON x.id = m.id`,
          [rows.map((r) => r.id)],
        )) as { cid: string; body: string }[])
      : [];
    const byId = new Map(last.map((l) => [l.cid, l.body]));
    return {
      items: rows.map((c) =>
        Object.assign(c, {
          unread:
            !!c.lastMessageAt &&
            (!c.staffReadAt || c.staffReadAt < c.lastMessageAt),
          lastMessage: byId.get(c.id)?.slice(0, 160) ?? null,
        }),
      ),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }
}

function view(m: ChatMessage): ChatMessageView {
  return {
    id: String(m.id),
    conversationId: m.conversationId,
    senderSide: m.senderSide,
    // Customers see "Nhân viên VaxMS" plus the first name, not the staff member's full identity.
    senderName:
      m.senderSide === 'staff'
        ? `Nhân viên ${m.sender?.fullName.split(' ').at(-1) ?? ''}`.trim()
        : (m.sender?.fullName ?? ''),
    body: m.body,
    createdAt: m.createdAt,
  };
}
