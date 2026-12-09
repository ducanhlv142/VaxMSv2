import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { addDays, vnToday } from '../../common/utils/vn-time.js';
import type { Env } from '../../config/env.js';
import { MailService } from '../mail/mail.service.js';
import { button, esc, layout } from '../mail/templates.js';
import { OVERDUE_AFTER_DAYS } from './dose-schedule.js';

/** Remind this many days before a dose's recommended date. */
export const REMIND_DAYS_BEFORE = 3;

interface DueRow {
  patientId: string;
  patientName: string;
  vaccineId: string;
  vaccineName: string;
  doseNumber: number;
  dueDate: string;
  userId: string;
  email: string;
}

/**
 * Once a day (08:00 Vietnam): tells families when a dose is coming up or
 * overdue, and reminds the day before an appointment. Each reminder is
 * claimed in `notification_log` before it is sent, so it goes out once even
 * with several instances.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  private readonly appUrl: string;

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(ConfigService) config: ConfigService<Env, true>,
  ) {
    this.appUrl = config.get('APP_URL', { infer: true }).replace(/\/$/, '');
  }

  @Cron('0 1 * * *', { name: 'daily-reminders', timeZone: 'UTC' })
  async cron() {
    try {
      const sent = await this.runDaily();
      this.logger.log(`reminders sent: ${JSON.stringify(sent)}`);
    } catch (err) {
      this.logger.error(`daily reminders failed: ${(err as Error).message}`);
    }
  }

  async runDaily(
    today = vnToday(),
  ): Promise<{ due: number; overdue: number; appointments: number }> {
    const out = { due: 0, overdue: 0, appointments: 0 };
    for (const r of await this.dueDoses()) {
      const soon =
        r.dueDate >= today && r.dueDate <= addDays(today, REMIND_DAYS_BEFORE);
      const overdue = addDays(r.dueDate, OVERDUE_AFTER_DAYS) <= today;
      const kind = soon ? 'due' : overdue ? 'overdue' : null;
      if (
        !kind ||
        !(await this.claim(
          `${kind}:${r.patientId}:${r.vaccineId}:${r.doseNumber}`,
          r.userId,
          `dose_${kind}`,
        ))
      )
        continue;
      await this.sendDose(kind, r);
      out[kind]++;
    }
    for (const a of await this.tomorrowsAppointments(addDays(today, 1))) {
      if (!(await this.claim(`appt:${a.id}`, a.userId, 'appointment')))
        continue;
      await this.sendAppointment(a);
      out.appointments++;
    }
    return out;
  }

  /** The next dose of every started schedule, with no booking for it yet, for active accounts. */
  private async dueDoses(): Promise<DueRow[]> {
    const rows: (Omit<DueRow, 'dueDate'> & {
      lastAt: Date;
      interval: number;
    })[] = await this.db.query(
      `SELECT r.patient_id AS patientId, p.full_name AS patientName, r.vaccine_id AS vaccineId, v.name AS vaccineName,
              d.dose_number AS doseNumber, COALESCE(d.recommended_days_after_previous, d.min_days_after_previous) AS \`interval\`,
              r.administered_at AS lastAt, u.id AS userId, u.email AS email
       FROM vaccination_records r
       JOIN (SELECT patient_id, vaccine_id, MAX(dose_number) AS n FROM vaccination_records GROUP BY patient_id, vaccine_id) m
         ON m.patient_id = r.patient_id AND m.vaccine_id = r.vaccine_id AND m.n = r.dose_number
       JOIN vaccine_doses d ON d.vaccine_id = r.vaccine_id AND d.dose_number = r.dose_number + 1
       JOIN vaccines v ON v.id = r.vaccine_id AND v.status = 'active'
       JOIN patients p ON p.id = r.patient_id AND p.deleted_at IS NULL
       JOIN users u ON u.id = p.owner_id AND u.status = 'active'
       WHERE NOT EXISTS (
         SELECT 1 FROM appointments a WHERE a.patient_id = r.patient_id AND a.vaccine_id = r.vaccine_id
           AND a.status IN ('pending_payment', 'confirmed', 'checked_in'))`,
    );
    return rows.map((r) => {
      const last = new Date(new Date(r.lastAt).getTime() + 7 * 3600_000)
        .toISOString()
        .slice(0, 10);
      return {
        ...r,
        doseNumber: Number(r.doseNumber),
        dueDate: addDays(last, Number(r.interval)),
      };
    });
  }

  private async tomorrowsAppointments(date: string) {
    return (await this.db.query(
      `SELECT a.id, a.code, u.id AS userId, u.email, p.full_name AS patientName, v.name AS vaccineName, a.dose_number AS doseNumber,
              s.start_time AS startTime, c.name AS centerName, c.address AS centerAddress
       FROM appointments a
       JOIN slots s ON s.id = a.slot_id JOIN centers c ON c.id = s.center_id
       JOIN patients p ON p.id = a.patient_id JOIN vaccines v ON v.id = a.vaccine_id
       JOIN users u ON u.id = a.booked_by_id AND u.status = 'active'
       WHERE a.status = 'confirmed' AND s.date = ?`,
      [date],
    )) as {
      id: string;
      code: string;
      userId: string;
      email: string;
      patientName: string;
      vaccineName: string;
      doseNumber: number;
      startTime: string;
      centerName: string;
      centerAddress: string;
    }[];
  }

  /** True if this call took the key, i.e. the reminder wasn't sent before. */
  private async claim(
    key: string,
    userId: string,
    kind: string,
  ): Promise<boolean> {
    const res = await this.db.query(
      'INSERT IGNORE INTO notification_log (`key`, user_id, kind) VALUES (?, ?, ?)',
      [key, userId, kind],
    );
    return (res as { affectedRows: number }).affectedRows === 1;
  }

  private async sendDose(kind: 'due' | 'overdue', r: DueRow) {
    const date = r.dueDate.split('-').reverse().join('/');
    const subject =
      kind === 'due'
        ? `Sắp đến mũi ${r.doseNumber} ${r.vaccineName} của ${r.patientName}`
        : `${r.patientName} đã quá hạn mũi ${r.doseNumber} ${r.vaccineName}`;
    const note =
      kind === 'due'
        ? `Theo phác đồ, ${r.patientName} nên tiêm mũi ${r.doseNumber} vaccine ${r.vaccineName} vào khoảng ngày ${date}.`
        : `Theo phác đồ, mũi ${r.doseNumber} vaccine ${r.vaccineName} của ${r.patientName} nên tiêm từ ngày ${date}. Hãy đặt lịch sớm hoặc hỏi ý kiến bác sĩ.`;
    const url = `${this.appUrl}/dat-lich?patient=${r.patientId}&vaccine=${r.vaccineId}`;
    await this.safeSend(
      r.email,
      subject,
      `<p>${esc(note)}</p>${button(url, 'Đặt lịch tiêm')}`,
      `${note}\nĐặt lịch: ${url}`,
    );
  }

  private async sendAppointment(
    a: Awaited<ReturnType<RemindersService['tomorrowsAppointments']>>[number],
  ) {
    const subject = `Nhắc lịch tiêm ngày mai: ${a.code}`;
    const note = `${a.patientName} có lịch tiêm ${a.vaccineName} (mũi ${a.doseNumber}) lúc ${String(a.startTime).slice(0, 5)} ngày mai tại ${a.centerName}, ${a.centerAddress}. Nhớ mang theo giấy tờ tùy thân và mã QR lịch hẹn.`;
    const url = `${this.appUrl}/lich-hen/${a.id}`;
    await this.safeSend(
      a.email,
      subject,
      `<p>${esc(note)}</p>${button(url, 'Xem lịch hẹn và mã QR')}`,
      `${note}\n${url}`,
    );
  }

  private async safeSend(
    to: string,
    subject: string,
    bodyHtml: string,
    text: string,
  ) {
    try {
      await this.mail.send({
        to,
        subject,
        html: layout(subject, bodyHtml),
        text,
      });
    } catch (err) {
      this.logger.error(`reminder to ${to} failed: ${(err as Error).message}`);
    }
  }
}
