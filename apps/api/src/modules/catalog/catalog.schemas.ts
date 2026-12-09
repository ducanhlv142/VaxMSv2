import { z } from 'zod';
import { paginationSchema } from '../../common/schemas/pagination.js';
import { VACCINE_STATUSES } from '../../entities/index.js';
import { phone } from '../auth/auth.schemas.js';

export const isoDate = z.iso.date('Ngày không hợp lệ (YYYY-MM-DD)');

export const listVaccinesSchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  ageMonths: z.coerce.number().int().min(0).max(1500).optional(),
  status: z.enum(VACCINE_STATUSES).optional(),
});
export type ListVaccinesQuery = z.infer<typeof listVaccinesSchema>;

const doseSchema = z.object({
  doseNumber: z.number().int().min(1).max(10),
  label: z.string().trim().max(120).nullable().optional(),
  minDaysAfterPrevious: z.number().int().min(0).max(3650).default(0),
  recommendedDaysAfterPrevious: z
    .number()
    .int()
    .min(0)
    .max(3650)
    .nullable()
    .optional(),
});

const vaccineFields = {
  name: z.string().trim().min(2).max(160),
  categoryId: z.number().int().positive().nullable().optional(),
  manufacturer: z.string().trim().max(120).nullable().optional(),
  origin: z.string().trim().max(60).nullable().optional(),
  prevents: z.string().trim().max(255).nullable().optional(),
  description: z.string().max(20_000).nullable().optional(),
  imageUrl: z.url().max(500).nullable().optional(),
  price: z.number().int().min(0).max(100_000_000),
  minAgeMonths: z.number().int().min(0).max(1500).nullable().optional(),
  maxAgeMonths: z.number().int().min(0).max(1500).nullable().optional(),
  status: z.enum(VACCINE_STATUSES).optional(),
};

const dosesList = z
  .array(doseSchema)
  .min(1)
  .max(10)
  .refine(
    (ds) => ds.every((d, i) => d.doseNumber === i + 1),
    'Các mũi phải đánh số liên tiếp từ 1',
  )
  .refine(
    (ds) => ds[0].minDaysAfterPrevious === 0,
    'Mũi 1 không có khoảng cách tối thiểu',
  );

const ageRange = (v: {
  minAgeMonths?: number | null;
  maxAgeMonths?: number | null;
}) =>
  v.minAgeMonths == null ||
  v.maxAgeMonths == null ||
  v.minAgeMonths <= v.maxAgeMonths;

export const createVaccineSchema = z
  .object({
    ...vaccineFields,
    doses: dosesList.default([{ doseNumber: 1, minDaysAfterPrevious: 0 }]),
  })
  .refine(ageRange, 'Độ tuổi tối thiểu lớn hơn tối đa');
export type CreateVaccineDto = z.infer<typeof createVaccineSchema>;

export const updateVaccineSchema = z
  .object({
    ...vaccineFields,
    name: vaccineFields.name.optional(),
    price: vaccineFields.price.optional(),
    doses: dosesList.optional(),
  })
  .refine(ageRange, 'Độ tuổi tối thiểu lớn hơn tối đa');
export type UpdateVaccineDto = z.infer<typeof updateVaccineSchema>;

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().max(2000).nullable().optional(),
});
export type CategoryDto = z.infer<typeof categorySchema>;

export const centerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  address: z.string().trim().min(5).max(255),
  phone: phone.nullable().optional(),
  active: z.boolean().optional(),
});
export type CenterDto = z.infer<typeof centerSchema>;

export const receiveLotSchema = z.object({
  vaccineId: z.uuid(),
  centerId: z.uuid(),
  lotNumber: z.string().trim().min(1).max(60),
  expiryDate: isoDate,
  quantity: z.number().int().min(1).max(1_000_000),
});
export type ReceiveLotDto = z.infer<typeof receiveLotSchema>;

export const adjustLotSchema = z.object({
  quantity: z.number().int().min(0).max(1_000_000),
  reason: z.string().trim().min(3).max(255),
});
export type AdjustLotDto = z.infer<typeof adjustLotSchema>;

export const listLotsSchema = z.object({
  vaccineId: z.uuid().optional(),
  centerId: z.uuid().optional(),
  includeEmpty: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});
export type ListLotsQuery = z.infer<typeof listLotsSchema>;
