import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PaymentsController } from '../payments/payments.controller.js';
import { PaymentConfig } from '../payments/payment-config.js';
import { PaymentsService } from '../payments/payments.service.js';
import { AppointmentNotifier } from './appointment-notifier.js';
import { AppointmentsService } from './appointments.service.js';
import {
  BookingController,
  StaffBookingController,
} from './booking.controller.js';
import { SlotsService } from './slots.service.js';
import { StaffAppointmentsService } from './staff-appointments.service.js';

@Module({
  imports: [CatalogModule],
  controllers: [BookingController, StaffBookingController, PaymentsController],
  providers: [
    PaymentConfig,
    PaymentsService,
    AppointmentNotifier,
    SlotsService,
    AppointmentsService,
    StaffAppointmentsService,
  ],
  exports: [AppointmentsService, PaymentsService],
})
export class BookingModule {}
