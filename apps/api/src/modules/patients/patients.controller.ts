import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { uuidParam } from '../../common/schemas/pagination.js';
import type { User } from '../../entities/index.js';
import {
  createPatientSchema,
  updatePatientSchema,
  type CreatePatientDto,
  type UpdatePatientDto,
} from './patients.schemas.js';
import { PatientsService } from './patients.service.js';

/** The signed-in account's own patients (self and family). Ownership is checked in the service. */
@Controller('patients')
export class PatientsController {
  constructor(
    @Inject(PatientsService) private readonly patients: PatientsService,
  ) {}

  @Can.Anyone()
  @Get()
  list(@CurrentUser() user: User) {
    return this.patients.listMine(user.id);
  }

  @Can.Anyone()
  @Post()
  create(
    @CurrentUser() user: User,
    @Body({ schema: createPatientSchema }) dto: CreatePatientDto,
  ) {
    return this.patients.create(user.id, dto);
  }

  @Can.Anyone()
  @Get(':id')
  get(
    @CurrentUser() user: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.patients.getMine(user.id, id);
  }

  @Can.Anyone()
  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updatePatientSchema }) dto: UpdatePatientDto,
  ) {
    return this.patients.update(user.id, id, dto);
  }

  @Can.Anyone()
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.patients.remove(user.id, id);
  }
}
