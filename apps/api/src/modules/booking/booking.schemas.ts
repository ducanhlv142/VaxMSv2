import { z } from 'zod';
import { paginationSchema } from '../../common/schemas/pagination.js';
import {
  APPOINTMENT_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  SLOT_STATUSES,
} from '../../entities/index.js';
import { isoDate } from '../catalog/catalog.schemas.js';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Giờ dạng HH:MM');

export const listSlotsSchema = z.object({
  centerId: z.uuid(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
export type ListSlotsQuery = z.infer<typeof listSlotsSchema>;

export const generateSlotsSchema = z
  .object({
    centerId: z.uuid(),
    from: isoDate,
    to: isoDate,
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    windows: z
      .array(
        z.object({
          start: hhmm,
          end: hhmm,
          capacity: z.number().int().min(1).max(1000),
        }),
      )
      .min(1)
      .max(48)
      .refine(
        (ws) => ws.every((w) => w.start < w.end),
        'Giờ bắt đầu phải trước giờ kết thúc',
      ),
  })
  .refine((v) => v.from <= v.to, 'Ngày bắt đầu sau ngày kết thúc')
  .refine(
    (v) => (Date.parse(v.to) - Date.parse(v.from)) / 86_400_000 <= 92,
    'Tối đa 92 ngày một lần',
  );
export type GenerateSlotsDto = z.infer<typeof generateSlotsSchema>;

export const updateSlotSchema = z.object({
  capacity: z.number().int().min(0).max(1000).optional(),
  status: z.enum(SLOT_STATUSES).optional(),
});
export type UpdateSlotDto = z.infer<typeof updateSlotSchema>;

export const createAppointmentSchema = z.object({
  patientId: z.uuid(),
  vaccineId: z.uuid(),
  slotId: z.uuid(),
  /** Defaults to the next dose the patient hasn't had. */
  doseNumber: z.number().int().min(1).max(10).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS),
});
export type CreateAppointmentDto = z.infer<typeof createAppointmentSchema>;

export const listMyAppointmentsSchema = paginationSchema.extend({
  patientId: z.uuid().optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
});
export type ListMyAppointmentsQuery = z.infer<typeof listMyAppointmentsSchema>;

export const payAppointmentSchema = z.object({
  provider: z.enum(['vnpay', 'momo']).optional(),
});
export type PayAppointmentDto = z.infer<typeof payAppointmentSchema>;

export const cancelSchema = z.object({
  reason: z.string().trim().max(255).optional(),
});
export type CancelDto = z.infer<typeof cancelSchema>;

export const rescheduleSchema = z.object({ slotId: z.uuid() });
export type RescheduleDto = z.infer<typeof rescheduleSchema>;

export const staffListSchema = paginationSchema.extend({
  centerId: z.uuid().optional(),
  date: isoDate.optional(),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  /** Code, patient name or phone. */
  search: z.string().trim().max(100).optional(),
});
export type StaffListQuery = z.infer<typeof staffListSchema>;

export const checkInSchema = z.object({
  collectPayment: z.boolean().default(false),
});
export type CheckInDto = z.infer<typeof checkInSchema>;

export const completeSchema = z.object({
  lotId: z.uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});
export type CompleteDto = z.infer<typeof completeSchema>;
