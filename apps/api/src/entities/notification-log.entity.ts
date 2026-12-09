import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/**
 * Reminders already sent, by a key naming what they were about
 * (`due:<patient>:<vaccine>:<dose>`, `appt:<id>`). Inserting the key before
 * sending is what makes each reminder go out once, even with several
 * instances running the daily job.
 */
@Entity('notification_log')
export class NotificationLog {
  @PrimaryColumn({ type: 'varchar', length: 191 })
  key: string;

  @Index()
  @Column({ name: 'user_id', type: 'varchar', length: 36 })
  userId: string;

  @Column({ type: 'varchar', length: 32 })
  kind: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
