import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from './user.entity.js';

/** One support thread per customer; staff pick it up and close it when done (a new message reopens it). */
@Entity('conversations')
@Index(['status', 'lastMessageAt'])
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'customer_id', type: 'varchar', length: 36 })
  customerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer?: User;

  @Column({
    name: 'assigned_staff_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  assignedStaffId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_staff_id' })
  assignedStaff?: User | null;

  @Column({ type: 'varchar', length: 10, default: 'open' })
  status: 'open' | 'closed';

  @Column({
    name: 'last_message_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  lastMessageAt: Date | null;

  @Column({
    name: 'customer_read_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  customerReadAt: Date | null;

  @Column({
    name: 'staff_read_at',
    type: 'datetime',
    precision: 3,
    nullable: true,
  })
  staffReadAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('chat_messages')
@Index(['conversationId', 'id'])
export class ChatMessage {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'conversation_id', type: 'varchar', length: 36 })
  conversationId: string;

  @ManyToOne(() => Conversation, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: Conversation;

  @Column({ name: 'sender_id', type: 'varchar', length: 36 })
  senderId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sender_id' })
  sender?: User;

  /** `customer` or `staff`: which side of the thread wrote it. */
  @Column({ name: 'sender_side', type: 'varchar', length: 10 })
  senderSide: 'customer' | 'staff';

  @Column({ type: 'text' })
  body: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
