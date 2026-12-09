import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { DataSource, LessThan } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import { isLockConflict } from '../../../database/errors.js';
import { AuthSession } from '../../../entities/index.js';

/** `SessionStore` on MySQL. Each method is one statement, as the contract asks. */
@Injectable()
export class TypeOrmSessionStore implements SessionStore {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AuthenticationStorage) storage?: AuthenticationStorage,
  ) {
    storage?.registerSource({ sessions: this });
  }

  private get repo() {
    return this.db.getRepository(AuthSession);
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    const row = await this.repo.findOneBy({ id });
    return row ? toRecord(row) : undefined;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.repo.insert(
      this.repo.create({
        id: record.id,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        lastActiveAt: record.lastActiveAt,
        mfa: (record.mfa as Record<string, unknown> | undefined) ?? null,
        metadata: record.metadata ?? null,
      }) as QueryDeepPartialEntity<AuthSession>,
    );
    // Housekeeping, after the insert and on its own: concurrent sign-ins pruning the same
    // index range can deadlock, and losing a prune is harmless (the next sign-in does it).
    try {
      await this.repo.delete({ expiresAt: LessThan(record.createdAt) });
    } catch (err) {
      if (!isLockConflict(err)) throw err;
    }
  }

  async touchSession(id: string, lastActiveAt: Date): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .update()
      .set({ lastActiveAt })
      .where('id = :id AND last_active_at < :at', { id, at: lastActiveAt })
      .execute();
  }

  async deleteSession(id: string): Promise<boolean> {
    const res = await this.repo.delete({ id });
    return (res.affected ?? 0) > 0;
  }

  async listUserSessions(userId: string): Promise<SessionRecord[]> {
    const rows = await this.repo.findBy({ userId });
    return rows.map(toRecord);
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.repo.delete({ userId });
  }
}

function toRecord(row: AuthSession): SessionRecord {
  const record: SessionRecord = {
    id: row.id,
    userId: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    lastActiveAt: row.lastActiveAt,
  };
  if (row.mfa != null) record.mfa = row.mfa as unknown as SessionRecord['mfa'];
  if (row.metadata != null) record.metadata = row.metadata;
  return record;
}
