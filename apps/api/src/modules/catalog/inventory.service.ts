import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import { addDays, vnToday } from '../../common/utils/vn-time.js';
import { Center, InventoryLot, Vaccine } from '../../entities/index.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  AdjustLotDto,
  ListLotsQuery,
  ReceiveLotDto,
} from './catalog.schemas.js';

/** Lots that expire within this many days are flagged on the stock page. */
export const EXPIRY_WARNING_DAYS = 30;

export type LotView = InventoryLot & {
  expired: boolean;
  expiringSoon: boolean;
};

@Injectable()
export class InventoryService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(q: ListLotsQuery): Promise<LotView[]> {
    const qb = this.db
      .getRepository(InventoryLot)
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.vaccine', 'v')
      .leftJoinAndSelect('l.center', 'c')
      .orderBy('l.expiryDate', 'ASC');
    if (q.vaccineId) qb.andWhere('l.vaccineId = :vid', { vid: q.vaccineId });
    if (q.centerId) qb.andWhere('l.centerId = :cid', { cid: q.centerId });
    if (!q.includeEmpty) qb.andWhere('l.quantity > 0');
    const today = vnToday();
    const warnBefore = addDays(today, EXPIRY_WARNING_DAYS);
    return (await qb.getMany()).map((l) =>
      Object.assign(l, {
        expired: l.expiryDate < today,
        expiringSoon: l.expiryDate >= today && l.expiryDate <= warnBefore,
      }),
    );
  }

  /** Receives doses: a new lot, or more doses of a lot already at this center. */
  async receive(actorId: string, dto: ReceiveLotDto): Promise<InventoryLot> {
    if (dto.expiryDate <= vnToday())
      throw new AppError(400, 'EXPIRED_LOT', 'Lô đã hết hạn, không nhập kho');
    return this.db.transaction(async (em) => {
      if (!(await em.getRepository(Vaccine).existsBy({ id: dto.vaccineId })))
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy vaccine');
      if (!(await em.getRepository(Center).existsBy({ id: dto.centerId })))
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy cơ sở');
      const repo = em.getRepository(InventoryLot);
      const existing = await repo
        .createQueryBuilder('l')
        .setLock('pessimistic_write')
        .where('l.vaccineId = :v AND l.centerId = :c AND l.lotNumber = :n', {
          v: dto.vaccineId,
          c: dto.centerId,
          n: dto.lotNumber,
        })
        .getOne();
      let lot: InventoryLot;
      if (existing) {
        if (existing.expiryDate !== dto.expiryDate) {
          throw new AppError(
            409,
            'LOT_MISMATCH',
            `Lô ${dto.lotNumber} đã có với hạn dùng ${existing.expiryDate}`,
          );
        }
        existing.quantity += dto.quantity;
        existing.receivedQuantity += dto.quantity;
        lot = await repo.save(existing);
      } else {
        lot = await repo.save(
          repo.create({ ...dto, receivedQuantity: dto.quantity }),
        );
      }
      await this.audit.record(
        {
          actorId,
          action: 'inventory.receive',
          targetType: 'lot',
          targetId: lot.id,
          data: { quantity: dto.quantity },
        },
        em,
      );
      return lot;
    });
  }

  /** Corrects a lot's count after a stocktake or a broken vial, with the reason in the audit log. */
  async adjust(
    actorId: string,
    id: string,
    dto: AdjustLotDto,
  ): Promise<InventoryLot> {
    return this.db.transaction(async (em) => {
      const repo = em.getRepository(InventoryLot);
      const lot = await repo
        .createQueryBuilder('l')
        .setLock('pessimistic_write')
        .where('l.id = :id', { id })
        .getOne();
      if (!lot) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lô');
      const from = lot.quantity;
      lot.quantity = dto.quantity;
      await repo.save(lot);
      await this.audit.record(
        {
          actorId,
          action: 'inventory.adjust',
          targetType: 'lot',
          targetId: id,
          data: { from, to: dto.quantity, reason: dto.reason },
        },
        em,
      );
      return lot;
    });
  }

  /**
   * Takes one dose for an injection: the given lot, or the one that expires
   * first (FEFO). One conditional UPDATE, so two nurses never take the last
   * dose twice.
   */
  async takeDose(
    em: EntityManager,
    vaccineId: string,
    centerId: string,
    lotId?: string,
  ): Promise<InventoryLot> {
    const today = vnToday();
    const repo = em.getRepository(InventoryLot);
    const candidates = lotId
      ? await repo.findBy({ id: lotId })
      : await repo
          .createQueryBuilder('l')
          .where(
            'l.vaccineId = :vaccineId AND l.centerId = :centerId AND l.quantity > 0 AND l.expiryDate >= :today',
            { vaccineId, centerId, today },
          )
          .orderBy('l.expiryDate', 'ASC')
          .getMany();
    for (const lot of candidates) {
      if (lot.vaccineId !== vaccineId || lot.centerId !== centerId)
        throw new AppError(
          400,
          'WRONG_LOT',
          'Lô không đúng vaccine hoặc cơ sở',
        );
      if (lot.expiryDate < today)
        throw new AppError(400, 'EXPIRED_LOT', 'Lô đã hết hạn');
      const res = await repo
        .createQueryBuilder()
        .update()
        .set({ quantity: () => 'quantity - 1' })
        .where('id = :id AND quantity > 0', { id: lot.id })
        .execute();
      if (res.affected) return lot;
    }
    throw new AppError(409, 'OUT_OF_STOCK', 'Hết vaccine tại cơ sở này');
  }
}
