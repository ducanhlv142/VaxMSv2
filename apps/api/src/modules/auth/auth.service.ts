import { Inject, Injectable } from '@nestjs/common';
import {
  EmailVerificationService,
  PasswordHasher,
  PasswordResetService,
  SignInService,
} from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import { normalizeEmail } from '../../common/utils/email.js';
import type { Env } from '../../config/env.js';
import {
  Patient,
  toPublicUser,
  User,
  type PublicUser,
} from '../../entities/index.js';
import { MailService } from '../mail/mail.service.js';
import { templates } from '../mail/templates.js';
import type {
  ChangePasswordDto,
  RegisterDto,
  UpdateMeDto,
} from './auth.schemas.js';
import { GoogleVerifier } from './google-verifier.js';

@Injectable()
export class AuthService {
  private readonly appUrl: string;

  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PasswordHasher) private readonly hasher: PasswordHasher,
    @Inject(SignInService) private readonly signInService: SignInService,
    @Inject(EmailVerificationService)
    private readonly verification: EmailVerificationService,
    @Inject(PasswordResetService)
    private readonly passwordReset: PasswordResetService,
    @Inject(GoogleVerifier) private readonly google: GoogleVerifier,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(ConfigService) config: ConfigService<Env, true>,
  ) {
    this.appUrl = config.get('APP_URL', { infer: true });
  }

  /**
   * Creates the account and its `self` patient, and mails a verification
   * link. Answers the same whether or not the email is taken (the owner of an
   * existing account gets a heads-up mail instead), so the form doesn't reveal
   * who has an account.
   */
  async register(dto: RegisterDto): Promise<void> {
    const email = normalizeEmail(dto.email);
    const passwordHash = await this.hasher.hash(dto.password);
    const existing = await this.db.getRepository(User).findOneBy({ email });
    if (existing) {
      if (existing.emailVerified) {
        await this.mail.send({
          to: existing.email,
          ...templates.alreadyRegistered(`${this.appUrl}/quen-mat-khau`),
        });
      } else {
        await this.verification.send({
          id: existing.id,
          email: existing.email,
        });
      }
      return;
    }
    const user = await this.db.transaction(async (em) => {
      const u = await em.getRepository(User).save(
        em.getRepository(User).create({
          email,
          passwordHash,
          fullName: dto.fullName,
          phone: dto.phone ?? null,
          role: 'customer',
          status: 'active',
          emailVerified: false,
        }),
      );
      await em.getRepository(Patient).insert({
        ownerId: u.id,
        relationship: 'self',
        fullName: dto.fullName,
        phone: dto.phone ?? null,
      });
      return u;
    });
    await this.verification.send({ id: user.id, email: user.email });
  }

  async verifyEmail(token: string): Promise<void> {
    const result = await this.verification.verify(token);
    if (!result)
      throw new AppError(
        400,
        'TOKEN_INVALID',
        'Liên kết xác thực không hợp lệ hoặc đã hết hạn',
      );
  }

  async resendVerification(rawEmail: string): Promise<void> {
    const user = await this.db
      .getRepository(User)
      .findOneBy({ email: normalizeEmail(rawEmail) });
    if (user && !user.emailVerified && user.status === 'active') {
      await this.verification.send({ id: user.id, email: user.email });
    }
  }

  async login(rawEmail: string, password: string): Promise<PublicUser> {
    const users = this.db.getRepository(User);
    const found = await users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: normalizeEmail(rawEmail) })
      .getOne();
    // Always verify, against a dummy hash when there is no user, so timing doesn't reveal accounts.
    const valid = await this.hasher.verify(
      password,
      found?.passwordHash ?? undefined,
    );
    if (!valid || !found)
      throw new AppError(
        401,
        'INVALID_CREDENTIALS',
        'Email hoặc mật khẩu không đúng',
      );
    if (found.status !== 'active')
      throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa');
    if (!found.emailVerified) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Email chưa được xác thực. Kiểm tra hộp thư hoặc gửi lại email xác thực.',
      );
    }
    if (found.passwordHash && this.hasher.needsRehash(found.passwordHash)) {
      await users.update(
        { id: found.id },
        { passwordHash: await this.hasher.hash(password) },
      );
    }
    await this.signInService.signIn(found.id, { method: 'password' });
    return toPublicUser(found, { hasPassword: true });
  }

  /** Signs in with Google: by Google account, else links to the account with that verified email, else signs up. */
  async loginWithGoogle(credential: string): Promise<PublicUser> {
    const g = await this.google.verify(credential);
    if (!g.emailVerified)
      throw new AppError(
        401,
        'GOOGLE_EMAIL_UNVERIFIED',
        'Email Google chưa được xác thực',
      );
    const email = normalizeEmail(g.email);
    const user = await this.db.transaction(async (em) => {
      const users = em.getRepository(User);
      const bySub = await users.findOneBy({ googleSub: g.sub });
      if (bySub) return bySub;
      const byEmail = await users.findOneBy({ email });
      if (byEmail) {
        await users.update(
          { id: byEmail.id },
          { googleSub: g.sub, emailVerified: true },
        );
        return Object.assign(byEmail, {
          googleSub: g.sub,
          emailVerified: true,
        });
      }
      const created = await users.save(
        users.create({
          email,
          googleSub: g.sub,
          emailVerified: true,
          fullName: g.name.slice(0, 120),
          role: 'customer',
          status: 'active',
          passwordHash: null,
        }),
      );
      await em
        .getRepository(Patient)
        .insert({
          ownerId: created.id,
          relationship: 'self',
          fullName: created.fullName,
        });
      return created;
    });
    if (user.status !== 'active')
      throw new AppError(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa');
    await this.signInService.signIn(user.id, { method: 'google' });
    return this.me(user.id);
  }

  async logout(): Promise<void> {
    await this.signInService.signOut();
  }

  forgotPassword(email: string): void {
    this.passwordReset.request(email);
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const result = await this.passwordReset.reset(token, password);
    if (!result)
      throw new AppError(
        400,
        'TOKEN_INVALID',
        'Liên kết đặt mật khẩu không hợp lệ hoặc đã hết hạn',
      );
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOneOrFail();
    return toPublicUser(user, { hasPassword: !!user.passwordHash });
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<PublicUser> {
    const patch: Partial<User> = {};
    if (dto.fullName !== undefined) patch.fullName = dto.fullName;
    if (dto.phone !== undefined) patch.phone = dto.phone;
    if (Object.keys(patch).length)
      await this.db.getRepository(User).update({ id: userId }, patch);
    return this.me(userId);
  }

  /**
   * Changes (or, for Google-only accounts, sets) the password, then signs the
   * user out everywhere and back in on this browser.
   */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const users = this.db.getRepository(User);
    const user = await users
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.id = :id', { id: userId })
      .getOneOrFail();
    if (user.passwordHash) {
      const ok = await this.hasher.verify(
        dto.currentPassword ?? '',
        user.passwordHash,
      );
      if (!ok)
        throw new AppError(
          400,
          'WRONG_PASSWORD',
          'Mật khẩu hiện tại không đúng',
        );
    }
    await users.update(
      { id: userId },
      { passwordHash: await this.hasher.hash(dto.newPassword) },
    );
    await this.signInService.signOutEverywhere(userId);
    await this.signInService.signIn(userId, { method: 'password' });
    await this.mail.send({ to: user.email, ...templates.passwordChanged() });
  }
}
