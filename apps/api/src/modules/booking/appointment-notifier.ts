import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Appointment, Center } from '../../entities/index.js';
import { MailService } from '../mail/mail.service.js';
import { appointmentMail } from '../mail/templates.js';
import { PaymentConfig } from '../payments/payment-config.js';

/** Emails the account that booked. Never throws: a mail outage must not undo a booking or a payment. */
@Injectable()
export class AppointmentNotifier {
  private readonly logger = new Logger(AppointmentNotifier.name);

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(PaymentConfig) private readonly cfg: PaymentConfig,
  ) {}

  async send(
    appointmentId: string,
    kind: Parameters<typeof appointmentMail>[0],
  ): Promise<void> {
    try {
      const a = await this.db.getRepository(Appointment).findOne({
        where: { id: appointmentId },
        relations: { patient: true, vaccine: true, slot: true, bookedBy: true },
        withDeleted: true,
      });
      if (!a?.slot || !a.vaccine || !a.patient || !a.bookedBy) return;
      const center = await this.db
        .getRepository(Center)
        .findOneByOrFail({ id: a.slot.centerId });
      await this.mail.send({
        to: a.bookedBy.email,
        ...appointmentMail(kind, {
          code: a.code,
          patientName: a.patient.fullName,
          vaccineName: a.vaccine.name,
          doseNumber: a.doseNumber,
          centerName: center.name,
          centerAddress: center.address,
          date: a.slot.date,
          startTime: a.slot.startTime,
          price: a.price,
          url: `${this.cfg.appUrl}/lich-hen/${a.id}`,
        }),
      });
    } catch (err) {
      this.logger.error(
        `appointment mail ${kind} for ${appointmentId} failed: ${(err as Error).message}`,
      );
    }
  }
}
