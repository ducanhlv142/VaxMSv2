import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import type { Env } from '../../config/env.js';

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends email over SMTP_URL. Without it (development, tests) mails are kept
 * in `outbox` and logged instead; production refuses to start without SMTP.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;
  /** Mails sent without SMTP, newest last (development and tests only). */
  readonly outbox: OutgoingMail[] = [];

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    const url = config.get('SMTP_URL', { infer: true });
    this.from = config.get('MAIL_FROM', { infer: true });
    this.transport = url ? nodemailer.createTransport(url) : null;
  }

  async send(mail: OutgoingMail): Promise<void> {
    if (!this.transport) {
      this.outbox.push(mail);
      if (this.outbox.length > 200) this.outbox.shift();
      // Only without SMTP, which production refuses: lets a developer follow links locally.
      this.logger.log(
        `[mail not sent: no SMTP_URL] to=${mail.to} subject="${mail.subject}"\n${mail.text}`,
      );
      return;
    }
    await this.transport.sendMail({ from: this.from, ...mail });
  }
}
