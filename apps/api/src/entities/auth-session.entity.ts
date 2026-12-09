import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** Browser sessions for @nestjs/authentication (id = SHA-256 of the cookie token). */
@Entity('auth_sessions')
export class AuthSession {
  @PrimaryColumn({ type: 'varchar', length: 128 })
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'varchar', length: 64 })
  userId: string;

  @Column({ name: 'created_at', type: 'datetime', precision: 3 })
  createdAt: Date;

  @Index()
  @Column({ name: 'expires_at', type: 'datetime', precision: 3 })
  expiresAt: Date;

  @Column({ name: 'last_active_at', type: 'datetime', precision: 3 })
  lastActiveAt: Date;

  @Column({ type: 'json', nullable: true })
  mfa: Record<string, unknown> | null;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, unknown> | null;
}
