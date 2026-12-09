import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { AppError } from '../../common/app-error.js';
import type { Paginated } from '../../common/schemas/pagination.js';
import { containsPattern } from '../../common/utils/like.js';
import { slugify } from '../../common/utils/slug.js';
import { vnToday } from '../../common/utils/vn-time.js';
import {
  Center,
  Vaccine,
  VaccineCategory,
  VaccineDose,
} from '../../entities/index.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  CategoryDto,
  CenterDto,
  CreateVaccineDto,
  ListVaccinesQuery,
  UpdateVaccineDto,
} from './catalog.schemas.js';

export type VaccineListItem = Vaccine & { doseCount: number; inStock: boolean };

@Injectable()
export class CatalogService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /** Public list: active vaccines only, unless `includeInactive` (staff). */
  async listVaccines(
    q: ListVaccinesQuery,
    includeInactive = false,
  ): Promise<Paginated<VaccineListItem>> {
    const query = this.db
      .getRepository(Vaccine)
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.category', 'c')
      .orderBy('v.name', 'ASC');
    if (!includeInactive) query.andWhere("v.status = 'active'");
    else if (q.status)
      query.andWhere('v.status = :status', { status: q.status });
    if (q.categoryId)
      query.andWhere('v.categoryId = :cid', { cid: q.categoryId });
    if (q.search) {
      query.andWhere(
        '(v.name LIKE :s OR v.prevents LIKE :s OR v.manufacturer LIKE :s)',
        { s: containsPattern(q.search) },
      );
    }
    if (q.ageMonths !== undefined) {
      query
        .andWhere('(v.minAgeMonths IS NULL OR v.minAgeMonths <= :age)', {
          age: q.ageMonths,
        })
        .andWhere('(v.maxAgeMonths IS NULL OR v.maxAgeMonths >= :age)', {
          age: q.ageMonths,
        });
    }
    const [rows, total] = await query
      .skip((q.page - 1) * q.pageSize)
      .take(q.pageSize)
      .getManyAndCount();
    const extra = await this.stockAndDoses(rows.map((r) => r.id));
    return {
      items: rows.map((v) =>
        Object.assign(v, extra.get(v.id) ?? { doseCount: 0, inStock: false }),
      ),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  private async stockAndDoses(
    ids: string[],
  ): Promise<Map<string, { doseCount: number; inStock: boolean }>> {
    const out = new Map<string, { doseCount: number; inStock: boolean }>();
    if (!ids.length) return out;
    const doses: { vaccineId: string; n: string }[] = await this.db.query(
      'SELECT vaccine_id AS vaccineId, COUNT(*) AS n FROM vaccine_doses WHERE vaccine_id IN (?) GROUP BY vaccine_id',
      [ids],
    );
    const stock: { vaccineId: string; n: string }[] = await this.db.query(
      'SELECT vaccine_id AS vaccineId, SUM(quantity) AS n FROM inventory_lots WHERE vaccine_id IN (?) AND expiry_date >= ? GROUP BY vaccine_id',
      [ids, vnToday()],
    );
    for (const id of ids) out.set(id, { doseCount: 0, inStock: false });
    for (const d of doses) out.get(d.vaccineId)!.doseCount = Number(d.n);
    for (const s of stock) out.get(s.vaccineId)!.inStock = Number(s.n) > 0;
    return out;
  }

  /** By id or slug, with its dose schedule. Inactive ones only for staff. */
  async getVaccine(
    idOrSlug: string,
    includeInactive = false,
  ): Promise<Vaccine> {
    const v = await this.db.getRepository(Vaccine).findOne({
      where: /^[0-9a-f-]{36}$/.test(idOrSlug)
        ? { id: idOrSlug }
        : { slug: idOrSlug },
      relations: { category: true, doses: true },
      order: { doses: { doseNumber: 'ASC' } },
    });
    if (!v || (!includeInactive && v.status !== 'active'))
      throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy vaccine');
    return v;
  }

  async createVaccine(
    actorId: string,
    dto: CreateVaccineDto,
  ): Promise<Vaccine> {
    const { doses, ...fields } = dto;
    const id = await this.db.transaction(async (em) => {
      const repo = em.getRepository(Vaccine);
      const v = await repo.save(
        repo.create({
          ...fields,
          slug: await this.uniqueSlug(em, fields.name),
        }),
      );
      await this.replaceDoses(em, v.id, doses);
      await this.audit.record(
        {
          actorId,
          action: 'vaccine.create',
          targetType: 'vaccine',
          targetId: v.id,
        },
        em,
      );
      return v.id;
    });
    return this.getVaccine(id, true);
  }

  async updateVaccine(
    actorId: string,
    id: string,
    dto: UpdateVaccineDto,
  ): Promise<Vaccine> {
    const { doses, ...fields } = dto;
    await this.db.transaction(async (em) => {
      const repo = em.getRepository(Vaccine);
      const v = await repo.findOneBy({ id });
      if (!v) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy vaccine');
      if (fields.name && fields.name !== v.name)
        Object.assign(fields, {
          slug: await this.uniqueSlug(em, fields.name, id),
        });
      if (Object.keys(fields).length) await repo.update({ id }, fields);
      if (doses) await this.replaceDoses(em, id, doses);
      await this.audit.record(
        {
          actorId,
          action: 'vaccine.update',
          targetType: 'vaccine',
          targetId: id,
          data: { ...dto, description: undefined },
        },
        em,
      );
    });
    return this.getVaccine(id, true);
  }

  private async replaceDoses(
    em: EntityManager,
    vaccineId: string,
    doses: CreateVaccineDto['doses'],
  ) {
    const repo = em.getRepository(VaccineDose);
    await repo.delete({ vaccineId });
    await repo.insert(
      doses.map((d) => ({
        vaccineId,
        doseNumber: d.doseNumber,
        label: d.label ?? `Mũi ${d.doseNumber}`,
        minDaysAfterPrevious: d.minDaysAfterPrevious,
        recommendedDaysAfterPrevious: d.recommendedDaysAfterPrevious ?? null,
      })),
    );
  }

  private async uniqueSlug(
    em: EntityManager,
    name: string,
    exceptId?: string,
  ): Promise<string> {
    const base = slugify(name) || 'vaccine';
    for (let i = 1; ; i++) {
      const slug = i === 1 ? base : `${base}-${i}`;
      const found = await em.getRepository(Vaccine).findOneBy({ slug });
      if (!found || found.id === exceptId) return slug;
    }
  }

  listCategories(): Promise<VaccineCategory[]> {
    return this.db
      .getRepository(VaccineCategory)
      .find({ order: { name: 'ASC' } });
  }

  async createCategory(dto: CategoryDto): Promise<VaccineCategory> {
    const repo = this.db.getRepository(VaccineCategory);
    const slug = slugify(dto.name);
    if (await repo.existsBy({ slug }))
      throw new AppError(409, 'DUPLICATE', 'Danh mục đã tồn tại');
    return repo.save(repo.create({ ...dto, slug }));
  }

  async updateCategory(id: number, dto: CategoryDto): Promise<VaccineCategory> {
    const repo = this.db.getRepository(VaccineCategory);
    const c = await repo.findOneBy({ id });
    if (!c) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy danh mục');
    Object.assign(c, dto, { slug: slugify(dto.name) });
    return repo.save(c);
  }

  listCenters(includeInactive = false): Promise<Center[]> {
    return this.db.getRepository(Center).find({
      where: includeInactive ? {} : { active: true },
      order: { name: 'ASC' },
    });
  }

  async createCenter(actorId: string, dto: CenterDto): Promise<Center> {
    const repo = this.db.getRepository(Center);
    const c = await repo.save(repo.create(dto));
    await this.audit.record({
      actorId,
      action: 'center.create',
      targetType: 'center',
      targetId: c.id,
    });
    return c;
  }

  async updateCenter(
    actorId: string,
    id: string,
    dto: Partial<CenterDto>,
  ): Promise<Center> {
    const repo = this.db.getRepository(Center);
    const c = await repo.findOneBy({ id });
    if (!c) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy cơ sở');
    Object.assign(c, dto);
    await this.audit.record({
      actorId,
      action: 'center.update',
      targetType: 'center',
      targetId: id,
      data: { ...dto },
    });
    return repo.save(c);
  }
}
