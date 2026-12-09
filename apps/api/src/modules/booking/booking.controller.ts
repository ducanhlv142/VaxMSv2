import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Request } from 'express';
import { z } from 'zod';
import { uuidParam } from '../../common/schemas/pagination.js';
import type { User } from '../../entities/index.js';
import { AccessPolicy } from '../auth/access.policy.js';
import { AppointmentsService } from './appointments.service.js';
import {
  cancelSchema,
  checkInSchema,
  completeSchema,
  createAppointmentSchema,
  generateSlotsSchema,
  listMyAppointmentsSchema,
  listSlotsSchema,
  payAppointmentSchema,
  rescheduleSchema,
  staffListSchema,
  updateSlotSchema,
  type CancelDto,
  type CheckInDto,
  type CompleteDto,
  type CreateAppointmentDto,
  type GenerateSlotsDto,
  type ListMyAppointmentsQuery,
  type ListSlotsQuery,
  type PayAppointmentDto,
  type RescheduleDto,
  type StaffListQuery,
  type UpdateSlotDto,
} from './booking.schemas.js';
import { SlotsService } from './slots.service.js';
import { StaffAppointmentsService } from './staff-appointments.service.js';

@Controller()
export class BookingController {
  constructor(
    @Inject(SlotsService) private readonly slots: SlotsService,
    @Inject(AppointmentsService)
    private readonly appointments: AppointmentsService,
  ) {}

  @Public()
  @Get('slots')
  available(@Query({ schema: listSlotsSchema }) q: ListSlotsQuery) {
    return this.slots.listAvailable(q);
  }

  @Can.Anyone()
  @Post('appointments')
  create(
    @CurrentUser() u: User,
    @Body({ schema: createAppointmentSchema }) dto: CreateAppointmentDto,
    @Req() req: Request,
  ) {
    return this.appointments.create(u, dto, req.ip ?? '');
  }

  @Can.Anyone()
  @Get('appointments')
  mine(
    @CurrentUser() u: User,
    @Query({ schema: listMyAppointmentsSchema }) q: ListMyAppointmentsQuery,
  ) {
    return this.appointments.listMine(u, q);
  }

  @Can.Anyone()
  @Get('appointments/:id')
  one(@CurrentUser() u: User, @Param('id', { schema: uuidParam }) id: string) {
    return this.appointments.getMine(u, id);
  }

  @Can.Anyone()
  @Post('appointments/:id/pay')
  @HttpCode(200)
  pay(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: payAppointmentSchema }) dto: PayAppointmentDto,
    @Req() req: Request,
  ) {
    return this.appointments.pay(u, id, dto.provider, req.ip ?? '');
  }

  @Can.Anyone()
  @Post('appointments/:id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: cancelSchema }) dto: CancelDto,
  ) {
    return this.appointments.cancel(u, id, dto.reason);
  }

  @Can.Anyone()
  @Post('appointments/:id/reschedule')
  @HttpCode(200)
  reschedule(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: rescheduleSchema }) dto: RescheduleDto,
  ) {
    return this.appointments.reschedule(u, id, dto.slotId);
  }
}

const staffCancelSchema = z.object({
  reason: z.string().trim().min(3).max(200),
});

@Controller('staff')
export class StaffBookingController {
  constructor(
    @Inject(SlotsService) private readonly slots: SlotsService,
    @Inject(StaffAppointmentsService)
    private readonly desk: StaffAppointmentsService,
  ) {}

  @Can(AccessPolicy, 'clinic')
  @Get('slots')
  slotsList(@Query({ schema: listSlotsSchema }) q: ListSlotsQuery) {
    return this.slots.listForStaff(q);
  }

  @Can(AccessPolicy, 'staff')
  @Post('slots/generate')
  generate(
    @CurrentUser() u: User,
    @Body({ schema: generateSlotsSchema }) dto: GenerateSlotsDto,
  ) {
    return this.slots.generate(u.id, dto);
  }

  @Can(AccessPolicy, 'staff')
  @Patch('slots/:id')
  updateSlot(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: updateSlotSchema }) dto: UpdateSlotDto,
  ) {
    return this.slots.update(u.id, id, dto);
  }

  @Can(AccessPolicy, 'clinic')
  @Get('appointments')
  list(@Query({ schema: staffListSchema }) q: StaffListQuery) {
    return this.desk.list(q);
  }

  @Can(AccessPolicy, 'clinic')
  @Get('appointments/by-code/:code')
  byCode(
    @Param('code', { schema: z.string().trim().min(4).max(16) }) code: string,
  ) {
    return this.desk.byCode(code);
  }

  @Can(AccessPolicy, 'clinic')
  @Get('appointments/:id')
  get(@Param('id', { schema: uuidParam }) id: string) {
    return this.desk.get(id);
  }

  @Can(AccessPolicy, 'clinic')
  @Post('appointments/:id/check-in')
  @HttpCode(200)
  checkIn(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: checkInSchema }) dto: CheckInDto,
  ) {
    return this.desk.checkIn(u.id, id, dto);
  }

  @Can(AccessPolicy, 'clinic')
  @Post('appointments/:id/complete')
  @HttpCode(200)
  complete(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: completeSchema }) dto: CompleteDto,
  ) {
    return this.desk.complete(u.id, id, dto);
  }

  @Can(AccessPolicy, 'clinic')
  @Post('appointments/:id/no-show')
  @HttpCode(200)
  noShow(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.desk.noShow(u.id, id);
  }

  @Can(AccessPolicy, 'staff')
  @Post('appointments/:id/cancel')
  @HttpCode(200)
  cancel(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: staffCancelSchema }) dto: { reason: string },
  ) {
    return this.desk.cancel(u.id, id, dto.reason);
  }

  @Can(AccessPolicy, 'admin')
  @Post('appointments/:id/refunded')
  @HttpCode(200)
  refunded(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    return this.desk.markRefunded(u.id, id);
  }
}
