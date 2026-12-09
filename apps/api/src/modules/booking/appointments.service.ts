import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
  DataSource,
  In,
  LessThan,
  type EntityManager,
  type FindOptionsWhere,
} from 'typeorm';
import { AppError } from '../../common/app-error.js';
import type { Paginated } from '../../common/schemas/pagination.js';
import { randomCode } from '../../common/utils/codes.js';
import {
  addDays,
  ageInMonths,
  vnInstant,
  vnToday,
} from '../../common/utils/vn-time.js';
import {
  Appointment,
  Center,
  Patient,
  Slot,
  VaccinationRecord,
  Vaccine,
  VaccineDose,
  type AppointmentStatus,
  type OnlineProvider,
  type User,
} from '../../entities/index.js';
import { PaymentConfig } from '../payments/payment-config.js';
import { PaymentsService } from '../payments/payments.service.js';
import { AppointmentNotifier } from './appointment-notifier.js';
import type {
  CreateAppointmentDto,
  ListMyAppointmentsQuery,
} from './booking.schemas.js';
import { MIN_LEAD_MINUTES, SlotsService } from './slots.service.js';

/** Statuses of a booking that is still going to happen. */
export const ACTIVE: AppointmentStatus[] = [
  'pending_payment',
  'confirmed',
  'checked_in',
];
export const MAX_RESCHEDULES = 3;
/** Customers can change or cancel until this long before the slot starts. */
export const CHANGE_CUTOFF_HOURS = 2;

export const DETAIL_RELATIONS = {
  patient: true,
  vaccine: true,
  slot: { center: true },
} as const;

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(SlotsService) private readonly slots: SlotsService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(PaymentConfig) private readonly payCfg: PaymentConfig,
    @Inject(AppointmentNotifier) private readonly notifier: AppointmentNotifier,
  ) {}

  /**
   * Books a dose for one of the user's patients. Checks the dose order and
   * interval, age, duplicates and stock, then takes a seat with a conditional
   * UPDATE. Online payment: the seat is held until `paymentDeadline`, and the
   * response carries the gateway URL.
   */
  async create(
    user: User,
    dto: CreateAppointmentDto,
    clientIp: string,
  ): Promise<{ appointment: Appointment; payUrl: string | null }> {
    if (
      dto.paymentMethod !== 'at_center' &&
      !this.payCfg.providers.includes(dto.paymentMethod)
    ) {
      throw new AppError(
        400,
        'PAYMENT_UNAVAILABLE',
        'Phương thức thanh toán này đang tạm ngưng',
      );
    }
    const id = await this.db.transaction(async (em) => {
      // Locking the patient serializes bookings for one person (no double booking by double click).
      const patient = await em
        .getRepository(Patient)
        .createQueryBuilder('p')
        .setLock('pessimistic_write')
        .where('p.id = :id AND p.ownerId = :owner AND p.deletedAt IS NULL', {
          id: dto.patientId,
          owner: user.id,
        })
        .getOne();
      if (!patient)
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ');

      const vaccine = await em
        .getRepository(Vaccine)
        .findOneBy({ id: dto.vaccineId, status: 'active' });
      if (!vaccine)
        throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy vaccine');

      const slot = await em.getRepository(Slot).findOneBy({ id: dto.slotId });
      if (!slot || slot.status !== 'open')
        throw new AppError(
          404,
          'SLOT_UNAVAILABLE',
          'Ca tiêm không còn nhận đặt',
        );
      const center = await em
        .getRepository(Center)
        .findOneBy({ id: slot.centerId, active: true });
      if (!center)
        throw new AppError(
          404,
          'SLOT_UNAVAILABLE',
          'Cơ sở tạm ngưng nhận lịch',
        );
      this.assertBookableTime(slot);

      const doseNumber = await this.checkDose(
        em,
        patient,
        vaccine,
        slot,
        dto.doseNumber,
      );
      await this.assertInStock(em, vaccine.id, slot);

      if (!(await this.slots.takeSeat(em, slot.id)))
        throw new AppError(
          409,
          'SLOT_FULL',
          'Ca tiêm vừa hết chỗ, vui lòng chọn ca khác',
        );

      const online = dto.paymentMethod !== 'at_center';
      const repo = em.getRepository(Appointment);
      const a = await repo.save(
        repo.create({
          code: `VX${randomCode(8)}`,
          patientId: patient.id,
          bookedById: user.id,
          vaccineId: vaccine.id,
          doseNumber,
          slotId: slot.id,
          status: online ? 'pending_payment' : 'confirmed',
          paymentMethod: dto.paymentMethod,
          paymentStatus: 'unpaid',
          price: vaccine.price,
          paymentDeadline: online
            ? new Date(Date.now() + this.payCfg.timeoutMinutes * 60_000)
            : null,
        }),
      );
      return a.id;
    });

    const appointment = await this.getDetailed({ id });
    if (appointment.paymentMethod === 'at_center') {
      void this.notifier.send(id, 'booked');
      return { appointment, payUrl: null };
    }
    const payUrl = await this.payments.initiate(
      appointment,
      appointment.paymentMethod as OnlineProvider,
      clientIp,
    );
    return { appointment, payUrl };
  }

  /** The dose to book: given or the next one; in order, after the previous one's minimum interval. */
  private async checkDose(
    em: EntityManager,
    patient: Patient,
    vaccine: Vaccine,
    slot: Slot,
    requested?: number,
  ): Promise<number> {
    const doses = await em
      .getRepository(VaccineDose)
      .find({ where: { vaccineId: vaccine.id }, order: { doseNumber: 'ASC' } });
    const records = await em.getRepository(VaccinationRecord).find({
      where: { patientId: patient.id, vaccineId: vaccine.id },
      order: { doseNumber: 'ASC' },
    });
    const taken = new Set(records.map((r) => r.doseNumber));
    const next = doses.find((d) => !taken.has(d.doseNumber))?.doseNumber;
    const doseNumber = requested ?? next;
    if (doseNumber === undefined)
      throw new AppError(
        409,
        'SCHEDULE_DONE',
        'Đã tiêm đủ các mũi của vaccine này',
      );
    const dose = doses.find((d) => d.doseNumber === doseNumber);
    if (!dose)
      throw new AppError(
        400,
        'BAD_DOSE',
        `Vaccine này chỉ có ${doses.length} mũi`,
      );
    if (taken.has(doseNumber))
      throw new AppError(409, 'DOSE_TAKEN', `Đã tiêm mũi ${doseNumber}`);

    const active = await em.getRepository(Appointment).findOneBy({
      patientId: patient.id,
      vaccineId: vaccine.id,
      status: In(ACTIVE),
    });
    if (active)
      throw new AppError(
        409,
        'ALREADY_BOOKED',
        `Đã có lịch hẹn ${active.code} cho vaccine này`,
      );

    if (doseNumber > 1) {
      const prev = records.find((r) => r.doseNumber === doseNumber - 1);
      if (!prev)
        throw new AppError(
          400,
          'PREVIOUS_DOSE_MISSING',
          `Cần tiêm mũi ${doseNumber - 1} trước`,
        );
      const earliest = addDays(prevDate(prev), dose.minDaysAfterPrevious);
      if (slot.date < earliest) {
        throw new AppError(
          400,
          'TOO_EARLY',
          `Mũi ${doseNumber} phải tiêm từ ngày ${earliest.split('-').reverse().join('/')}`,
        );
      }
    }
    if (patient.dateOfBirth) {
      const months = ageInMonths(patient.dateOfBirth, slot.date);
      if (
        (vaccine.minAgeMonths != null && months < vaccine.minAgeMonths) ||
        (vaccine.maxAgeMonths != null && months > vaccine.maxAgeMonths)
      ) {
        throw new AppError(
          400,
          'AGE_NOT_ELIGIBLE',
          'Độ tuổi của người tiêm không phù hợp với vaccine này',
        );
      }
    }
    return doseNumber;
  }

  /** Doses on the shelf (not expired by the slot's date) minus seats already promised for this vaccine there. */
  private async assertInStock(
    em: EntityManager,
    vaccineId: string,
    slot: Slot,
  ): Promise<void> {
    const [{ stock }] = await em.query(
      'SELECT COALESCE(SUM(quantity), 0) AS stock FROM inventory_lots WHERE vaccine_id = ? AND center_id = ? AND expiry_date >= ?',
      [vaccineId, slot.centerId, slot.date],
    );
    const [{ promised }] = await em.query(
      `SELECT COUNT(*) AS promised FROM appointments a JOIN slots s ON s.id = a.slot_id
       WHERE a.vaccine_id = ? AND s.center_id = ? AND a.status IN (?) AND s.date >= ?`,
      [vaccineId, slot.centerId, ACTIVE, vnToday()],
    );
    if (Number(stock) - Number(promised) <= 0)
      throw new AppError(
        409,
        'OUT_OF_STOCK',
        'Cơ sở này tạm hết vaccine, vui lòng chọn cơ sở khác',
      );
  }

  private assertBookableTime(slot: Slot) {
    if (
      vnInstant(slot.date, slot.startTime).getTime() <
      Date.now() + MIN_LEAD_MINUTES * 60_000
    ) {
      throw new AppError(
        400,
        'SLOT_TOO_SOON',
        `Chỉ đặt được ca bắt đầu sau ít nhất ${MIN_LEAD_MINUTES} phút`,
      );
    }
  }

  async listMine(
    user: User,
    q: ListMyAppointmentsQuery,
  ): Promise<Paginated<Appointment>> {
    const where: FindOptionsWhere<Appointment> = { bookedById: user.id };
    if (q.patientId) where.patientId = q.patientId;
    if (q.status) where.status = q.status;
    const [items, total] = await this.db
      .getRepository(Appointment)
      .findAndCount({
        where,
        relations: DETAIL_RELATIONS,
        order: { createdAt: 'DESC' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        withDeleted: true,
      });
    return { items, total, page: q.page, pageSize: q.pageSize };
  }

  async getMine(user: User, id: string): Promise<Appointment> {
    return this.getDetailed({ id, bookedById: user.id });
  }

  async getDetailed(
    where: FindOptionsWhere<Appointment>,
  ): Promise<Appointment> {
    const a = await this.db
      .getRepository(Appointment)
      .findOne({ where, relations: DETAIL_RELATIONS, withDeleted: true });
    if (!a) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch hẹn');
    return a;
  }

  /** A new payment link for a booking waiting for payment (another try, or the other gateway). */
  async pay(
    user: User,
    id: string,
    provider: OnlineProvider | undefined,
    clientIp: string,
  ): Promise<{ payUrl: string }> {
    const a = await this.getMine(user, id);
    if (a.status !== 'pending_payment')
      throw new AppError(
        409,
        'NOT_PAYABLE',
        'Lịch hẹn này không chờ thanh toán',
      );
    if (!a.paymentDeadline || a.paymentDeadline.getTime() <= Date.now())
      throw new AppError(409, 'PAYMENT_EXPIRED', 'Đã hết hạn thanh toán');
    const chosen = provider ?? (a.paymentMethod as OnlineProvider);
    if (!this.payCfg.providers.includes(chosen))
      throw new AppError(
        400,
        'PAYMENT_UNAVAILABLE',
        'Phương thức thanh toán này đang tạm ngưng',
      );
    if (chosen !== a.paymentMethod) {
      await this.db
        .getRepository(Appointment)
        .update({ id, status: 'pending_payment' }, { paymentMethod: chosen });
      a.paymentMethod = chosen;
    }
    return { payUrl: await this.payments.initiate(a, chosen, clientIp) };
  }

  /** Customer cancels. A paid booking goes to refund. */
  async cancel(user: User, id: string, reason?: string): Promise<Appointment> {
    const a = await this.getMine(user, id);
    if (a.status !== 'pending_payment' && a.status !== 'confirmed')
      throw new AppError(
        409,
        'NOT_CANCELLABLE',
        'Không thể hủy lịch hẹn ở trạng thái này',
      );
    this.assertChangeWindow(a.slot!);
    await this.cancelInternal(id, reason ?? 'Khách hủy');
    return this.getMine(user, id);
  }

  /** Cancels from any active status and frees the seat. Used by customers and staff. */
  async cancelInternal(
    id: string,
    reason: string,
    em?: EntityManager,
  ): Promise<void> {
    const run = async (m: EntityManager) => {
      const a = await m
        .getRepository(Appointment)
        .createQueryBuilder('a')
        .setLock('pessimistic_write')
        .where('a.id = :id', { id })
        .getOne();
      if (!a || !ACTIVE.includes(a.status))
        throw new AppError(
          409,
          'NOT_CANCELLABLE',
          'Không thể hủy lịch hẹn ở trạng thái này',
        );
      await m.getRepository(Appointment).update(
        { id },
        {
          status: 'cancelled',
          cancelReason: reason.slice(0, 255),
          cancelledAt: new Date(),
          paymentDeadline: null,
          paymentStatus:
            a.paymentStatus === 'paid' ? 'refund_pending' : a.paymentStatus,
        },
      );
      await this.slots.releaseSeat(m, a.slotId);
      return a.paymentStatus === 'paid';
    };
    const refund = em ? await run(em) : await this.db.transaction(run);
    void this.notifier.send(id, refund ? 'refund' : 'cancelled');
  }

  /** Moves a booking to another slot, at most MAX_RESCHEDULES times. The new seat is taken before the old one is freed. */
  async reschedule(
    user: User,
    id: string,
    slotId: string,
  ): Promise<Appointment> {
    await this.db.transaction(async (em) => {
      const a = await em
        .getRepository(Appointment)
        .createQueryBuilder('a')
        .setLock('pessimistic_write')
        .where('a.id = :id AND a.bookedById = :u', { id, u: user.id })
        .getOne();
      if (!a) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy lịch hẹn');
      if (a.status !== 'confirmed' && a.status !== 'pending_payment')
        throw new AppError(
          409,
          'NOT_RESCHEDULABLE',
          'Không thể đổi lịch hẹn ở trạng thái này',
        );
      if (a.rescheduleCount >= MAX_RESCHEDULES)
        throw new AppError(
          409,
          'RESCHEDULE_LIMIT',
          `Mỗi lịch hẹn chỉ được đổi tối đa ${MAX_RESCHEDULES} lần`,
        );
      if (slotId === a.slotId)
        throw new AppError(400, 'SAME_SLOT', 'Đây đã là ca hiện tại');
      const oldSlot = await em
        .getRepository(Slot)
        .findOneByOrFail({ id: a.slotId });
      this.assertChangeWindow(oldSlot);
      const slot = await em.getRepository(Slot).findOneBy({ id: slotId });
      if (!slot || slot.status !== 'open')
        throw new AppError(
          404,
          'SLOT_UNAVAILABLE',
          'Ca tiêm không còn nhận đặt',
        );
      if (
        !(await em
          .getRepository(Center)
          .existsBy({ id: slot.centerId, active: true }))
      )
        throw new AppError(
          404,
          'SLOT_UNAVAILABLE',
          'Cơ sở tạm ngưng nhận lịch',
        );
      this.assertBookableTime(slot);
      if (slot.centerId !== oldSlot.centerId)
        await this.assertInStock(em, a.vaccineId, slot);
      if (a.doseNumber > 1) {
        const prev = await em.getRepository(VaccinationRecord).findOneBy({
          patientId: a.patientId,
          vaccineId: a.vaccineId,
          doseNumber: a.doseNumber - 1,
        });
        const dose = await em
          .getRepository(VaccineDose)
          .findOneBy({ vaccineId: a.vaccineId, doseNumber: a.doseNumber });
        if (
          prev &&
          dose &&
          slot.date < addDays(prevDate(prev), dose.minDaysAfterPrevious)
        ) {
          throw new AppError(
            400,
            'TOO_EARLY',
            'Ngày mới sớm hơn khoảng cách tối thiểu giữa hai mũi',
          );
        }
      }
      if (!(await this.slots.takeSeat(em, slot.id)))
        throw new AppError(
          409,
          'SLOT_FULL',
          'Ca tiêm vừa hết chỗ, vui lòng chọn ca khác',
        );
      await this.slots.releaseSeat(em, a.slotId);
      await em
        .getRepository(Appointment)
        .update(
          { id },
          { slotId: slot.id, rescheduleCount: a.rescheduleCount + 1 },
        );
    });
    void this.notifier.send(id, 'rescheduled');
    return this.getMine(user, id);
  }

  private assertChangeWindow(slot: Slot) {
    if (
      vnInstant(slot.date, slot.startTime).getTime() - Date.now() <
      CHANGE_CUTOFF_HOURS * 3600_000
    ) {
      throw new AppError(
        409,
        'TOO_LATE',
        `Chỉ được đổi hoặc hủy trước giờ tiêm ít nhất ${CHANGE_CUTOFF_HOURS} giờ`,
      );
    }
  }

  /** Every minute: bookings not paid in time release their seat. Safe with several instances (conditional updates). */
  @Interval('expire-unpaid', 60_000)
  async expireOverdue(now = new Date()): Promise<number> {
    const overdue = await this.db.getRepository(Appointment).find({
      select: { id: true },
      where: { status: 'pending_payment', paymentDeadline: LessThan(now) },
      take: 500,
    });
    let expired = 0;
    for (const { id } of overdue) {
      const done = await this.db.transaction(async (em) => {
        const a = await em
          .getRepository(Appointment)
          .createQueryBuilder('a')
          .setLock('pessimistic_write')
          .where('a.id = :id', { id })
          .getOne();
        if (
          !a ||
          a.status !== 'pending_payment' ||
          !a.paymentDeadline ||
          a.paymentDeadline >= now
        )
          return false;
        await em
          .getRepository(Appointment)
          .update({ id }, { status: 'expired' });
        await this.slots.releaseSeat(em, a.slotId);
        return true;
      });
      if (done) {
        expired++;
        void this.notifier.send(id, 'expired');
      }
    }
    if (expired) this.logger.log(`expired ${expired} unpaid booking(s)`);
    return expired;
  }
}

function prevDate(r: VaccinationRecord): string {
  return new Date(r.administeredAt.getTime() + 7 * 3600_000)
    .toISOString()
    .slice(0, 10);
}
