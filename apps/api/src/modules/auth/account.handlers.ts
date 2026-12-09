import { Inject, Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  EmailVerificationHandler,
  PasswordResetHandler,
  type EmailVerificationLink,
  type PasswordResetAccount,
  type PasswordResetLink,
} from '@nestjs/authentication';
import { DataSource } from 'typeorm';
import { User } from '../../entities/index.js';
import { MailService } from '../mail/mail.service.js';
import { templates } from '../mail/templates.js';

@Injectable()
export class EmailVerification extends EmailVerificationHandler {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(AuthenticationRegistry) registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('emailVerification', this);
  }

  async send(link: EmailVerificationLink): Promise<void> {
    const user = await this.db
      .getRepository(User)
      .findOneBy({ id: link.userId });
    await this.mail.send({
      to: link.email,
      ...templates.verifyEmail(user?.fullName ?? '', link.url, link.expiresAt),
    });
  }

  async markVerified(userId: string, email: string): Promise<boolean> {
    const res = await this.db
      .getRepository(User)
      .update({ id: userId, email }, { emailVerified: true });
    return (res.affected ?? 0) > 0;
  }
}

@Injectable()
export class PasswordReset extends PasswordResetHandler {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(AuthenticationRegistry) registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passwordReset', this);
  }

  async findUser(email: string): Promise<PasswordResetAccount | null> {
    const user = await this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email AND u.status = :status', {
        email,
        status: 'active',
      })
      .getOne();
    return user
      ? { id: user.id, email: user.email, passwordHash: user.passwordHash }
      : null;
  }

  async send(link: PasswordResetLink): Promise<void> {
    await this.mail.send({
      to: link.email,
      ...templates.resetPassword(link.url, link.expiresAt),
    });
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await this.db.getRepository(User).update({ id: userId }, { passwordHash });
  }
}
