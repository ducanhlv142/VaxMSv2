import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Response } from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { uuidParam } from '../../common/schemas/pagination.js';
import { slugify } from '../../common/utils/slug.js';
import type { User } from '../../entities/index.js';
import { AccessPolicy } from '../auth/access.policy.js';
import { AppointmentsService } from '../booking/appointments.service.js';
import { isoDate } from '../catalog/catalog.schemas.js';
import { RecordsService } from './records.service.js';

const externalSchema = z.object({
  vaccineId: z.uuid(),
  doseNumber: z.number().int().min(1).max(10),
  date: isoDate,
  place: z.string().trim().max(255).nullable().optional(),
});

@Controller()
export class RecordsController {
  constructor(
    @Inject(RecordsService) private readonly records: RecordsService,
    @Inject(AppointmentsService)
    private readonly appointments: AppointmentsService,
  ) {}

  @Can.Anyone()
  @Get('patients/:id/records')
  async list(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.records.patient(id, u.id);
    return this.records.records(id);
  }

  @Can.Anyone()
  @Get('patients/:id/schedule')
  async schedule(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    await this.records.patient(id, u.id);
    return this.records.schedule(id);
  }

  @Can.Anyone()
  @Post('patients/:id/records')
  async addExternal(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Body({ schema: externalSchema }) dto: z.infer<typeof externalSchema>,
  ) {
    return this.records.addExternal(await this.records.patient(id, u.id), dto);
  }

  @Can.Anyone()
  @Delete('patients/:id/records/:recordId')
  @HttpCode(204)
  async removeExternal(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('recordId', { schema: uuidParam }) recordId: string,
  ) {
    await this.records.removeExternal(
      await this.records.patient(id, u.id),
      recordId,
    );
  }

  @Can.Anyone()
  @Get('patients/:id/records.pdf')
  @Header('Cache-Control', 'private, no-store')
  async pdf(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const patient = await this.records.patient(id, u.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="so-tiem-${slugify(patient.fullName) || 'vaxms'}.pdf"`,
    );
    return new StreamableFile(await this.records.pdf(patient));
  }

  /** The appointment's QR code (its code), scanned at the desk to check in. */
  @Can.Anyone()
  @Get('appointments/:id/qr.svg')
  @Header('Content-Type', 'image/svg+xml')
  @Header('Cache-Control', 'private, max-age=3600')
  async qr(
    @CurrentUser() u: User,
    @Param('id', { schema: uuidParam }) id: string,
  ) {
    const a = await this.appointments.getMine(u, id);
    return QRCode.toString(a.code, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 1,
      color: { dark: '#1f2933', light: '#ffffff' },
    });
  }

  /** The injection room's view of a patient. */
  @Can(AccessPolicy, 'clinic')
  @Get('staff/patients/:id')
  async staffView(@Param('id', { schema: uuidParam }) id: string) {
    const patient = await this.records.patient(id, null);
    const [records, schedule] = await Promise.all([
      this.records.records(id),
      this.records.schedule(id),
    ]);
    return { patient, records, schedule };
  }
}
