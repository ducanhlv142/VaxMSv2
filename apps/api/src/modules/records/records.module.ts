import { Controller, Get, Inject, Module, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import { AccessPolicy } from '../auth/access.policy.js';
import { BookingModule } from '../booking/booking.module.js';
import { isoDate } from '../catalog/catalog.schemas.js';
import { DashboardService } from './dashboard.service.js';
import { RecordsController } from './records.controller.js';
import { RecordsService } from './records.service.js';
import { RemindersService } from './reminders.service.js';

const dashboardSchema = z
  .object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    centerId: z.uuid().optional(),
  })
  .refine(
    (v) => !v.from || !v.to || v.from <= v.to,
    'Ngày bắt đầu sau ngày kết thúc',
  )
  .refine(
    (v) =>
      !v.from ||
      !v.to ||
      (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000 <= 366,
    'Tối đa 1 năm',
  );

@Controller('staff/dashboard')
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboard: DashboardService,
  ) {}

  @Can(AccessPolicy, 'staff')
  @Get()
  get(@Query({ schema: dashboardSchema }) q: z.infer<typeof dashboardSchema>) {
    return this.dashboard.get(q);
  }
}

@Module({
  imports: [BookingModule],
  controllers: [RecordsController, DashboardController],
  providers: [RecordsService, RemindersService, DashboardService],
})
export class RecordsModule {}
