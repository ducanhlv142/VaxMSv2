import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { uuidParam } from '../../common/schemas/pagination.js';
import type { User } from '../../entities/index.js';
import { AccessPolicy } from '../auth/access.policy.js';
import {
  adjustLotSchema,
  categorySchema,
  centerSchema,
  createVaccineSchema,
  listLotsSchema,
  listVaccinesSchema,
  receiveLotSchema,
  updateVaccineSchema,
  type AdjustLotDto,
  type CategoryDto,
  type CenterDto,
  type CreateVaccineDto,
  type ListLotsQuery,
  type ListVaccinesQuery,
  type ReceiveLotDto,
  type UpdateVaccineDto,
} from './catalog.schemas.js';
import { CatalogService } from './catalog.service.js';
import { InventoryService } from './inventory.service.js';

/** What anyone can browse: vaccines, categories, centers. */
@Public()
@Controller()
export class PublicCatalogController {
  constructor(
    @Inject(CatalogService) private readonly catalog: CatalogService,
  ) {}

  @Get('vaccines')
  list(@Query({ schema: listVaccinesSchema }) q: ListVaccinesQuery) {
    return this.catalog.listVaccines(q);
  }

  @Get('vaccines/:idOrSlug')
  get(@Param('idOrSlug') idOrSlug: string) {
    return this.catalog.getVaccine(idOrSlug);
  }

  @Get('vaccine-categories')
  categories() {
    return this.catalog.listCategories();
  }

  @Get('centers')
  centers() {
    return this.catalog.listCenters();
  }
}

@Controller('staff')
export class StaffCatalogController {
  constructor(
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(InventoryService) private readonly inventory: InventoryService,
  ) {}

  @Can(AccessPolicy, 'clinic')
  @Get('vaccines')
  list(@Query({ schema: listVaccinesSchema }) q: ListVaccinesQuery) {
    return this.catalog.listVaccines(q, true);
  }

  @Can(AccessPolicy, 'clinic')
  @Get('vaccines/:id')
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.catalog.getVaccine(id, true);
  }

  @Can(AccessPolicy, 'staff')
  @Post('vaccines')
  create(
    @CurrentUser() u: User,
    @Body({ schema: createVaccineSchema }) dto: CreateVaccineDto,
  ) {
    return this.catalog.createVaccine(u.id, dto);
  }

  @Can(AccessPolicy, 'staff')
  @Patch('vaccines/:id')
  update(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateVaccineSchema }) dto: UpdateVaccineDto,
  ) {
    return this.catalog.updateVaccine(u.id, id, dto);
  }

  @Can(AccessPolicy, 'staff')
  @Post('vaccine-categories')
  createCategory(@Body({ schema: categorySchema }) dto: CategoryDto) {
    return this.catalog.createCategory(dto);
  }

  @Can(AccessPolicy, 'staff')
  @Patch('vaccine-categories/:id')
  updateCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body({ schema: categorySchema }) dto: CategoryDto,
  ) {
    return this.catalog.updateCategory(id, dto);
  }

  @Can(AccessPolicy, 'clinic')
  @Get('centers')
  centers() {
    return this.catalog.listCenters(true);
  }

  @Can(AccessPolicy, 'admin')
  @Post('centers')
  createCenter(
    @CurrentUser() u: User,
    @Body({ schema: centerSchema }) dto: CenterDto,
  ) {
    return this.catalog.createCenter(u.id, dto);
  }

  @Can(AccessPolicy, 'admin')
  @Patch('centers/:id')
  updateCenter(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: centerSchema.partial() }) dto: Partial<CenterDto>,
  ) {
    return this.catalog.updateCenter(u.id, id, dto);
  }

  @Can(AccessPolicy, 'clinic')
  @Get('inventory')
  lots(@Query({ schema: listLotsSchema }) q: ListLotsQuery) {
    return this.inventory.list(q);
  }

  @Can(AccessPolicy, 'staff')
  @Post('inventory/lots')
  receive(
    @CurrentUser() u: User,
    @Body({ schema: receiveLotSchema }) dto: ReceiveLotDto,
  ) {
    return this.inventory.receive(u.id, dto);
  }

  @Can(AccessPolicy, 'staff')
  @Patch('inventory/lots/:id')
  adjust(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: adjustLotSchema }) dto: AdjustLotDto,
  ) {
    return this.inventory.adjust(u.id, id, dto);
  }
}
