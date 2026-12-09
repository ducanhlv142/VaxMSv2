import { Inject, Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import { vnToday } from '../../common/utils/vn-time.js';
import {
  Appointment,
  Patient,
  VaccinationRecord,
  Vaccine,
  VaccineDose,
} from '../../entities/index.js';
import { ACTIVE } from '../booking/appointments.service.js';
import {
  scheduleFor,
  vnDateOf,
  type VaccineSchedule,
} from './dose-schedule.js';
import { renderBookPdf } from './book-pdf.js';

export interface ExternalRecordDto {
  vaccineId: string;
  doseNumber: number;
  date: string;
  place?: string | null;
}

@Injectable()
export class RecordsService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  /** A patient of this account (or, for clinic staff, any patient). 404 otherwise. */
  async patient(id: string, ownerId: string | null): Promise<Patient> {
    const p = await this.db
      .getRepository(Patient)
      .findOneBy(ownerId ? { id, ownerId } : { id });
    if (!p) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ');
    return p;
  }

  records(patientId: string): Promise<VaccinationRecord[]> {
    return this.db.getRepository(VaccinationRecord).find({
      where: { patientId },
      relations: { vaccine: true, lot: true },
      order: { administeredAt: 'ASC' },
    });
  }

  /** Every vaccine the patient has started or booked, dose by dose. */
  async schedule(patientId: string): Promise<VaccineSchedule[]> {
    const records = await this.db
      .getRepository(VaccinationRecord)
      .findBy({ patientId });
    const active = await this.db
      .getRepository(Appointment)
      .find({
        where: { patientId, status: In(ACTIVE) },
        relations: { slot: true },
      });
    const vaccineIds = [
      ...new Set([
        ...records.map((r) => r.vaccineId),
        ...active.map((a) => a.vaccineId),
      ]),
    ];
    if (!vaccineIds.length) return [];
    const vaccines = await this.db
      .getRepository(Vaccine)
      .findBy({ id: In(vaccineIds) });
    const doses = await this.db
      .getRepository(VaccineDose)
      .findBy({ vaccineId: In(vaccineIds) });
    const today = vnToday();
    return vaccines
      .map((v) =>
        scheduleFor(
          v,
          doses.filter((d) => d.vaccineId === v.id),
          records.filter((r) => r.vaccineId === v.id),
          active.filter((a) => a.vaccineId === v.id) as (Appointment & {
            slot: { date: string };
          })[],
          today,
        ),
      )
      .sort(
        (a, b) =>
          Number(a.complete) - Number(b.complete) ||
          a.vaccine.name.localeCompare(b.vaccine.name, 'vi'),
      );
  }

  /** A dose the family says was given elsewhere: kept, marked unverified, so the schedule can go on from it. */
  async addExternal(
    patient: Patient,
    dto: ExternalRecordDto,
  ): Promise<VaccinationRecord> {
    if (dto.date > vnToday())
      throw new AppError(
        400,
        'FUTURE_DATE',
        'Ngày tiêm không được ở tương lai',
      );
    if (patient.dateOfBirth && dto.date < patient.dateOfBirth)
      throw new AppError(400, 'BEFORE_BIRTH', 'Ngày tiêm trước ngày sinh');
    const dose = await this.db
      .getRepository(VaccineDose)
      .findOneBy({ vaccineId: dto.vaccineId, doseNumber: dto.doseNumber });
    if (!dose) throw new AppError(400, 'BAD_DOSE', 'Vaccine không có mũi này');
    const repo = this.db.getRepository(VaccinationRecord);
    if (
      await repo.existsBy({
        patientId: patient.id,
        vaccineId: dto.vaccineId,
        doseNumber: dto.doseNumber,
      })
    ) {
      throw new AppError(
        409,
        'DOSE_TAKEN',
        `Đã có mũi ${dto.doseNumber} trong sổ`,
      );
    }
    return repo.save(
      repo.create({
        patientId: patient.id,
        vaccineId: dto.vaccineId,
        doseNumber: dto.doseNumber,
        administeredAt: new Date(`${dto.date}T09:00:00+07:00`),
        source: 'external',
        place: dto.place ?? null,
      }),
    );
  }

  async removeExternal(patient: Patient, recordId: string): Promise<void> {
    const res = await this.db
      .getRepository(VaccinationRecord)
      .delete({ id: recordId, patientId: patient.id, source: 'external' });
    if (!res.affected)
      throw new AppError(404, 'NOT_FOUND', 'Chỉ xóa được mũi tự nhập');
  }

  async pdf(patient: Patient): Promise<Buffer> {
    const [records, schedule] = await Promise.all([
      this.records(patient.id),
      this.schedule(patient.id),
    ]);
    const centers = new Map<string, string>(
      (
        (await this.db.query('SELECT id, name FROM centers')) as {
          id: string;
          name: string;
        }[]
      ).map((c) => [c.id, c.name]),
    );
    return renderBookPdf({
      patient,
      records: records.map((r) => ({
        date: vnDateOf(r.administeredAt),
        vaccine: r.vaccine?.name ?? '',
        dose: r.doseNumber,
        place:
          r.source === 'external'
            ? (r.place ?? 'Nơi khác')
            : (centers.get(r.centerId ?? '') ?? ''),
        lot: r.lot?.lotNumber ?? '',
        external: r.source === 'external',
      })),
      next: schedule.flatMap((s) =>
        s.doses
          .filter((d) => d.state !== 'done' && d.state !== 'later')
          .map((d) => ({
            vaccine: s.vaccine.name,
            dose: d.doseNumber,
            state: d.state,
            date: d.date,
          })),
      ),
    });
  }
}
