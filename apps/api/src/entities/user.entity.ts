import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Role, UserStatus } from './enums.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Stored trimmed, lowercased, NFC. */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified: boolean;

  /** Null for accounts that only sign in with Google (until they set a password). */
  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
    select: false,
  })
  passwordHash: string | null;

  @Index({ unique: true })
  @Column({ name: 'google_sub', type: 'varchar', length: 64, nullable: true })
  googleSub: string | null;

  @Column({ name: 'full_name', type: 'varchar', length: 120 })
  fullName: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 20, default: 'customer' })
  role: Role;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: UserStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

export type PublicUser = Pick<
  User,
  | 'id'
  | 'email'
  | 'emailVerified'
  | 'fullName'
  | 'phone'
  | 'role'
  | 'status'
  | 'createdAt'
> & { hasPassword?: boolean; googleLinked: boolean };

export function toPublicUser(
  u: User,
  extra: { hasPassword?: boolean } = {},
): PublicUser {
  return {
    id: u.id,
    email: u.email,
    emailVerified: u.emailVerified,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
    googleLinked: !!u.googleSub,
    ...extra,
  };
}
