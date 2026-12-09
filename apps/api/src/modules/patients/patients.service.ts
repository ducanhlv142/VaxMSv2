import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import { Patient } from '../../entities/index.js';
import type { CreatePatientDto, UpdatePatientDto } from './patients.schemas.js';

export const MAX_PATIENTS_PER_ACCOUNT = 20;

@Injectable()
export class PatientsService {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  private get repo() {
    return this.db.getRepository(Patient);
  }

  async listMine(ownerId: string): Promise<Patient[]> {
    const rows = await this.repo.find({
      where: { ownerId },
      order: { createdAt: 'ASC' },
    });
    return rows.sort(
      (a, b) =>
        Number(b.relationship === 'self') - Number(a.relationship === 'self'),
    );
  }

  /** The patient, if it belongs to `ownerId`; 404 otherwise (never 403, which would confirm it exists). */
  async getMine(ownerId: string, id: string): Promise<Patient> {
    const p = await this.repo.findOneBy({ id, ownerId });
    if (!p) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ');
    return p;
  }

  async create(ownerId: string, dto: CreatePatientDto): Promise<Patient> {
    const count = await this.repo.countBy({ ownerId });
    if (count >= MAX_PATIENTS_PER_ACCOUNT) {
      throw new AppError(
        400,
        'LIMIT_REACHED',
        `Mỗi tài khoản quản lý tối đa ${MAX_PATIENTS_PER_ACCOUNT} hồ sơ`,
      );
    }
    return this.repo.save(this.repo.create({ ...dto, ownerId }));
  }

  async update(
    ownerId: string,
    id: string,
    dto: UpdatePatientDto,
  ): Promise<Patient> {
    const p = await this.getMine(ownerId, id);
    if (p.relationship === 'self' && dto.relationship !== undefined) {
      throw new AppError(
        400,
        'SELF_RELATIONSHIP',
        'Không thể đổi quan hệ của hồ sơ chính chủ',
      );
    }
    Object.assign(p, dto);
    return this.repo.save(p);
  }

  async remove(ownerId: string, id: string): Promise<void> {
    const p = await this.getMine(ownerId, id);
    if (p.relationship === 'self')
      throw new AppError(400, 'SELF_DELETE', 'Không thể xóa hồ sơ chính chủ');
    await this.repo.softDelete({ id: p.id });
  }
}
