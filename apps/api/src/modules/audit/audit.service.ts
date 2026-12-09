import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AuditLog } from '../../entities/index.js';

@Injectable()
export class AuditService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  async record(
    entry: {
      actorId: string | null;
      action: string;
      targetType: string;
      targetId: string;
      data?: Record<string, unknown>;
    },
    em: EntityManager = this.db.manager,
  ): Promise<void> {
    const repo = em.getRepository(AuditLog);
    await repo.save(repo.create({ ...entry, data: entry.data ?? null }));
  }
}
