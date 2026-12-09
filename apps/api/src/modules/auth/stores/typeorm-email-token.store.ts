import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
} from '@nestjs/authentication';
import { DataSource, LessThanOrEqual } from 'typeorm';
import { isLockConflict } from '../../../database/errors.js';
import { EmailToken } from '../../../entities/index.js';

export const EMAIL_TOKEN_CAP = Symbol('EMAIL_TOKEN_CAP');

/**
 * `EmailTokenStore` on MySQL. MySQL has no `DELETE … RETURNING`, so
 * `consumeEmailToken()` locks the row (`SELECT … FOR UPDATE`) and deletes it
 * in one transaction: of concurrent calls, the others wait and find nothing.
 */
@Injectable()
export class TypeOrmEmailTokenStore implements EmailTokenStore {
  private readonly cap: number;

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AuthenticationStorage) storage?: AuthenticationStorage,
    @Optional() @Inject(EMAIL_TOKEN_CAP) cap?: number,
  ) {
    this.cap = cap ?? 50_000;
    storage?.registerSource({ emailTokens: this });
  }

  private get repo() {
    return this.db.getRepository(EmailToken);
  }

  async saveEmailToken(record: EmailTokenRecord): Promise<void> {
    await this.repo.insert({
      id: record.id,
      purpose: record.purpose,
      userId: record.userId,
      email: record.email,
      fingerprint: record.fingerprint ?? null,
      createdAt: record.createdAt,
      expiresAt: record.expiresAt,
    });
    try {
      await this.prune(record.createdAt);
    } catch (err) {
      // Pruning is housekeeping: a concurrent save that deadlocks on it loses nothing.
      if (!isLockConflict(err)) throw err;
    }
  }

  private async prune(now: Date): Promise<void> {
    await this.repo.delete({ expiresAt: LessThanOrEqual(now) });
    const count = await this.repo.count();
    if (count > this.cap) {
      const excess = await this.repo.find({
        select: { id: true },
        order: { expiresAt: 'ASC' },
        take: count - this.cap,
      });
      if (excess.length) await this.repo.delete(excess.map((e) => e.id));
    }
  }

  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    return this.db.transaction(async (em) => {
      const row = await em
        .getRepository(EmailToken)
        .createQueryBuilder('t')
        .setLock('pessimistic_write')
        .where('t.id = :id AND t.purpose = :purpose', { id, purpose })
        .getOne();
      if (!row) return undefined;
      await em.getRepository(EmailToken).delete({ id });
      const record: EmailTokenRecord = {
        id: row.id,
        purpose: row.purpose as EmailTokenPurpose,
        userId: row.userId,
        email: row.email,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
      };
      if (row.fingerprint != null) record.fingerprint = row.fingerprint;
      return record;
    });
  }

  async deleteUserEmailTokens(
    userId: string,
    purpose: EmailTokenPurpose,
  ): Promise<void> {
    await this.repo.delete({ userId, purpose });
  }
}
