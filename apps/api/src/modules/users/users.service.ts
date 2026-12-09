import { Inject, Injectable } from '@nestjs/common';
import { PasswordResetService, SignInService } from '@nestjs/authentication';
import { Brackets, DataSource } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import type { Paginated } from '../../common/schemas/pagination.js';
import { normalizeEmail } from '../../common/utils/email.js';
import {
  Patient,
  toPublicUser,
  User,
  type PublicUser,
} from '../../entities/index.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  CreateUserDto,
  ListUsersQuery,
  UpdateUserDto,
} from './users.schemas.js';

@Injectable()
export class UsersService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(PasswordResetService)
    private readonly passwordReset: PasswordResetService,
    @Inject(SignInService) private readonly signIn: SignInService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  async list(q: ListUsersQuery): Promise<Paginated<PublicUser>> {
    const qb = this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .orderBy('u.createdAt', 'DESC');
    if (q.role) qb.andWhere('u.role = :role', { role: q.role });
    if (q.status) qb.andWhere('u.status = :status', { status: q.status });
    if (q.search) {
      const like = `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('u.email LIKE :like', { like })
            .orWhere('u.fullName LIKE :like')
            .orWhere('u.phone LIKE :like'),
        ),
      );
    }
    const [rows, total] = await qb
      .skip((q.page - 1) * q.pageSize)
      .take(q.pageSize)
      .getManyAndCount();
    return {
      items: rows.map((u) => toPublicUser(u)),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /**
   * Creates a staff, doctor, admin or customer account. The person sets
   * their own password from the link mailed to them; nobody else knows it.
   */
  async create(actorId: string, dto: CreateUserDto): Promise<PublicUser> {
    const email = normalizeEmail(dto.email);
    const user = await this.db.transaction(async (em) => {
      const users = em.getRepository(User);
      if (await users.existsBy({ email }))
        throw new AppError(409, 'EMAIL_TAKEN', 'Email đã được sử dụng');
      const u = await users.save(
        users.create({
          email,
          fullName: dto.fullName,
          phone: dto.phone ?? null,
          role: dto.role,
          status: 'active',
          emailVerified: true,
          passwordHash: null,
        }),
      );
      if (dto.role === 'customer') {
        await em
          .getRepository(Patient)
          .insert({
            ownerId: u.id,
            relationship: 'self',
            fullName: u.fullName,
            phone: u.phone,
          });
      }
      await this.audit.record(
        {
          actorId,
          action: 'user.create',
          targetType: 'user',
          targetId: u.id,
          data: { role: u.role },
        },
        em,
      );
      return u;
    });
    this.passwordReset.request(user.email);
    return toPublicUser(user, { hasPassword: false });
  }

  async update(
    actorId: string,
    id: string,
    dto: UpdateUserDto,
  ): Promise<PublicUser> {
    const users = this.db.getRepository(User);
    const user = await users.findOneBy({ id });
    if (!user) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy tài khoản');
    if (
      id === actorId &&
      (dto.role !== undefined || dto.status !== undefined)
    ) {
      throw new AppError(
        400,
        'SELF_CHANGE',
        'Không thể tự đổi quyền hoặc tự khóa tài khoản của mình',
      );
    }
    const privilegeChanged =
      (dto.role !== undefined && dto.role !== user.role) ||
      (dto.status !== undefined && dto.status !== user.status);
    await users.update({ id }, dto);
    await this.audit.record({
      actorId,
      action: 'user.update',
      targetType: 'user',
      targetId: id,
      data: { ...dto },
    });
    if (privilegeChanged) await this.signIn.signOutEverywhere(id);
    return toPublicUser(Object.assign(user, dto));
  }
}
