import { Inject, Injectable } from '@nestjs/common';
import { Between, DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import {
  addDays,
  isoWeekday,
  vnInstant,
  vnToday,
} from '../../common/utils/vn-time.js';
import { Center, Slot } from '../../entities/index.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  GenerateSlotsDto,
  ListSlotsQuery,
  UpdateSlotDto,
} from './booking.schemas.js';

/** Customers can't book a slot that starts sooner than this. */
export const MIN_LEAD_MINUTES = 60;

export type SlotView = Slot & { available: number };

@Injectable()
export class SlotsService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** Bookable slots of a center (open, not started, not full), for the booking page. */
  async listAvailable(q: ListSlotsQuery): Promise<SlotView[]> {
    const from = q.from && q.from > vnToday() ? q.from : vnToday();
    const to = q.to ?? addDays(from, 14);
    if (to < from || (Date.parse(to) - Date.parse(from)) / 86_400_000 > 62) {
      throw new AppError(400, 'BAD_RANGE', 'Khoảng ngày tối đa 62 ngày');
    }
    const rows = await this.db
      .getRepository(Slot)
      .createQueryBuilder('s')
      .where(
        "s.centerId = :c AND s.status = 'open' AND s.date BETWEEN :from AND :to AND s.bookedCount < s.capacity",
        { c: q.centerId, from, to },
      )
      .orderBy('s.date')
      .addOrderBy('s.startTime')
      .getMany();
    const earliest = Date.now() + MIN_LEAD_MINUTES * 60_000;
    return rows
      .filter((s) => vnInstant(s.date, s.startTime).getTime() >= earliest)
      .map(view);
  }

  async listForStaff(q: ListSlotsQuery): Promise<SlotView[]> {
    const from = q.from ?? vnToday();
    const to = q.to ?? addDays(from, 14);
    const rows = await this.db.getRepository(Slot).find({
      where: { centerId: q.centerId, date: Between(from, to) },
      order: { date: 'ASC', startTime: 'ASC' },
    });
    return rows.map(view);
  }

  /** Creates the windows on the chosen weekdays between two dates; existing slots are left as they are. */
  async generate(
    actorId: string,
    dto: GenerateSlotsDto,
  ): Promise<{ created: number }> {
    const center = await this.db
      .getRepository(Center)
      .findOneBy({ id: dto.centerId });
    if (!center) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy cơ sở');
    const rows: Partial<Slot>[] = [];
    for (let d = dto.from; d <= dto.to; d = addDays(d, 1)) {
      if (!dto.weekdays.includes(isoWeekday(d))) continue;
      for (const w of dto.windows) {
        rows.push({
          centerId: dto.centerId,
          date: d,
          startTime: `${w.start}:00`,
          endTime: `${w.end}:00`,
          capacity: w.capacity,
          bookedCount: 0,
          status: 'open',
        });
      }
    }
    if (!rows.length) return { created: 0 };
    const res = await this.db
      .createQueryBuilder()
      .insert()
      .into(Slot)
      .values(rows)
      .orIgnore()
      .execute();
    const created = res.raw?.affectedRows ?? rows.length;
    await this.audit.record({
      actorId,
      action: 'slots.generate',
      targetType: 'center',
      targetId: dto.centerId,
      data: { from: dto.from, to: dto.to, created },
    });
    return { created };
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateSlotDto,
  ): Promise<SlotView> {
    return this.db.transaction(async (em) => {
      const slot = await em
        .getRepository(Slot)
        .createQueryBuilder('s')
        .setLock('pessimistic_write')
        .where('s.id = :id', { id })
        .getOne();
      if (!slot) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy ca tiêm');
      if (dto.capacity !== undefined && dto.capacity < slot.bookedCount) {
        throw new AppError(
          409,
          'CAPACITY_TOO_LOW',
          `Ca đã có ${slot.bookedCount} lượt đặt`,
        );
      }
      Object.assign(slot, dto);
      await em.getRepository(Slot).save(slot);
      await this.audit.record(
        {
          actorId,
          action: 'slot.update',
          targetType: 'slot',
          targetId: id,
          data: { ...dto },
        },
        em,
      );
      return view(slot);
    });
  }

  /** Takes a seat, if the slot is open and not full: one conditional UPDATE, safe under concurrency. */
  async takeSeat(em: EntityManager, slotId: string): Promise<boolean> {
    const res = await em
      .createQueryBuilder()
      .update(Slot)
      .set({ bookedCount: () => 'booked_count + 1' })
      .where("id = :id AND status = 'open' AND booked_count < capacity", {
        id: slotId,
      })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  async releaseSeat(em: EntityManager, slotId: string): Promise<void> {
    await em
      .createQueryBuilder()
      .update(Slot)
      .set({ bookedCount: () => 'booked_count - 1' })
      .where('id = :id AND booked_count > 0', { id: slotId })
      .execute();
  }
}

function view(s: Slot): SlotView {
  return Object.assign(s, {
    available: Math.max(0, s.capacity - s.bookedCount),
  });
}
