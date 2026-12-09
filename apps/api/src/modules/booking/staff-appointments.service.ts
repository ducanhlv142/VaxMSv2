import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import type { Paginated } from '../../common/schemas/pagination.js';
import { containsPattern } from '../../common/utils/like.js';
import { vnInstant, vnToday } from '../../common/utils/vn-time.js';
import { Appointment, Slot, VaccinationRecord } from '../../entities/index.js';
import { AuditService } from '../audit/audit.service.js';
import { InventoryService } from '../catalog/inventory.service.js';
import { AppointmentsService } from './appointments.service.js';
import type {
  CheckInDto,
  CompleteDto,
  StaffListQuery,
} from './booking.schemas.js';

/** The front desk and the injection room. */
@Injectable()
export class StaffAppointmentsService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AppointmentsService)
    private readonly appointments: AppointmentsService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(q: StaffListQuery): Promise<Paginated<Appointment>> {
    const qb = this.db
      .getRepository(Appointment)
      .createQueryBuilder('a')
      .innerJoinAndSelect('a.slot', 's')
      .innerJoinAndSelect('s.center', 'c')
      .innerJoinAndSelect('a.vaccine', 'v')
      .innerJoinAndSelect('a.patient', 'p')
      .withDeleted()
      .orderBy('s.date', 'ASC')
      .addOrderBy('s.startTime', 'ASC')
      .addOrderBy('a.createdAt', 'ASC');
    if (q.centerId) qb.andWhere('s.centerId = :c', { c: q.centerId });
    if (q.date) qb.andWhere('s.date = :d', { d: q.date });
    if (q.status) qb.andWhere('a.status = :st', { st: q.status });
    if (q.paymentStatus)
      qb.andWhere('a.paymentStatus = :ps', { ps: q.paymentStatus });
    if (q.search) {
      qb.andWhere('(a.code = :code OR p.fullName LIKE :s OR p.phone LIKE :s)', {
        code: q.search.toUpperCase(),
        s: containsPattern(q.search),
      });
    }
    const [items, total] = await qb
      .skip((q.page - 1) * q.pageSize)
      .take(q.pageSize)
      .getManyAndCount();
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  byCode(code: string): Promise<Appointment> {
    return this.appointments.getDetailed({ code: code.toUpperCase() });
  }

  async get(id: string): Promise<Appointment> {
    return this.appointments.getDetailed({ id });
  }

  /** The person arrived. Collects payment at the desk when it isn't paid yet. */
  async checkIn(
    actorId: string,
    id: string,
    dto: CheckInDto,
  ): Promise<Appointment> {
    await this.db.transaction(async (em) => {
      const a = await em
        .getRepository(Appointment)
        .createQueryBuilder('a')
        .setLock('pessimistic_write')
        .where('a.id = :id', { id })
        .getOne();
      if (!a) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch hẹn');
      if (a.status !== 'confirmed' && a.status !== 'pending_payment')
        throw new AppError(
          409,
          'BAD_STATUS',
          'Lịch hẹn không ở trạng thái chờ tiêm',
        );
      const slot = await em
        .getRepository(Slot)
        .findOneByOrFail({ id: a.slotId });
      if (slot.date !== vnToday())
        throw new AppError(
          409,
          'NOT_TODAY',
          `Lịch hẹn của ngày ${slot.date.split('-').reverse().join('/')}`,
        );
      const patch: Partial<Appointment> = {
        status: 'checked_in',
        checkedInAt: new Date(),
        paymentDeadline: null,
      };
      if (a.paymentStatus === 'unpaid') {
        if (!dto.collectPayment)
          throw new AppError(
            409,
            'UNPAID',
            'Lịch hẹn chưa thanh toán: thu tiền tại quầy trước khi check-in',
          );
        Object.assign(patch, {
          paymentStatus: 'paid',
          paymentMethod: 'at_center',
          paidAt: new Date(),
        });
      }
      await em.getRepository(Appointment).update({ id }, patch);
      await this.audit.record(
        {
          actorId,
          action: 'appointment.check_in',
          targetType: 'appointment',
          targetId: id,
          data: { collected: patch.paymentStatus === 'paid' ? a.price : 0 },
        },
        em,
      );
    });
    return this.get(id);
  }

  /** The dose was given: takes it from stock and writes it in the vaccination book. */
  async complete(
    actorId: string,
    id: string,
    dto: CompleteDto,
  ): Promise<Appointment> {
    await this.db.transaction(async (em) => {
      const a = await em
        .getRepository(Appointment)
        .createQueryBuilder('a')
        .setLock('pessimistic_write')
        .where('a.id = :id', { id })
        .getOne();
      if (!a) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch hẹn');
      if (a.status !== 'checked_in')
        throw new AppError(409, 'BAD_STATUS', 'Cần check-in trước khi tiêm');
      const slot = await em
        .getRepository(Slot)
        .findOneByOrFail({ id: a.slotId });
      const lot = await this.inventory.takeDose(
        em,
        a.vaccineId,
        slot.centerId,
        dto.lotId,
      );
      await em.getRepository(VaccinationRecord).insert({
        patientId: a.patientId,
        vaccineId: a.vaccineId,
        doseNumber: a.doseNumber,
        administeredAt: new Date(),
        appointmentId: a.id,
        lotId: lot.id,
        centerId: slot.centerId,
        administeredById: actorId,
        notes: dto.notes ?? null,
      });
      await em
        .getRepository(Appointment)
        .update({ id }, { status: 'completed' });
      await this.audit.record(
        {
          actorId,
          action: 'appointment.complete',
          targetType: 'appointment',
          targetId: id,
          data: { lot: lot.lotNumber },
        },
        em,
      );
    });
    return this.get(id);
  }

  async noShow(actorId: string, id: string): Promise<Appointment> {
    const a = await this.get(id);
    if (a.status !== 'confirmed')
      throw new AppError(
        409,
        'BAD_STATUS',
        'Chỉ đánh dấu vắng mặt cho lịch đã xác nhận',
      );
    if (vnInstant(a.slot!.date, a.slot!.endTime).getTime() > Date.now())
      throw new AppError(409, 'NOT_YET', 'Ca tiêm chưa kết thúc');
    await this.db
      .getRepository(Appointment)
      .update({ id, status: 'confirmed' }, { status: 'no_show' });
    await this.audit.record({
      actorId,
      action: 'appointment.no_show',
      targetType: 'appointment',
      targetId: id,
    });
    return this.get(id);
  }

  async cancel(
    actorId: string,
    id: string,
    reason: string,
  ): Promise<Appointment> {
    await this.appointments.cancelInternal(id, `Cơ sở hủy: ${reason}`);
    await this.audit.record({
      actorId,
      action: 'appointment.cancel',
      targetType: 'appointment',
      targetId: id,
      data: { reason },
    });
    return this.get(id);
  }

  /** Admin confirms the refund was made in the gateway's merchant portal. */
  async markRefunded(actorId: string, id: string): Promise<Appointment> {
    const res = await this.db
      .getRepository(Appointment)
      .update(
        { id, paymentStatus: 'refund_pending' },
        { paymentStatus: 'refunded' },
      );
    if (!res.affected)
      throw new AppError(409, 'BAD_STATUS', 'Lịch hẹn không chờ hoàn tiền');
    await this.audit.record({
      actorId,
      action: 'appointment.refunded',
      targetType: 'appointment',
      targetId: id,
    });
    return this.get(id);
  }
}
