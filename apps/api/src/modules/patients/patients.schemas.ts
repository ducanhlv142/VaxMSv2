import { z } from 'zod';
import { GENDERS, RELATIONSHIPS } from '../../entities/index.js';
import { fullName, phone } from '../auth/auth.schemas.js';

const isoDate = z.iso.date('Ngày không hợp lệ (YYYY-MM-DD)').refine((d) => {
  const t = Date.parse(d);
  return t <= Date.now() && t >= Date.parse('1900-01-01');
}, 'Ngày sinh không hợp lệ');

const fields = {
  fullName,
  dateOfBirth: isoDate.nullable().optional(),
  gender: z.enum(GENDERS).nullable().optional(),
  phone: phone.nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  medicalNotes: z.string().trim().max(2000).nullable().optional(),
};

export const createPatientSchema = z.object({
  ...fields,
  relationship: z.enum(RELATIONSHIPS).exclude(['self']),
});
export type CreatePatientDto = z.infer<typeof createPatientSchema>;

export const updatePatientSchema = z.object({
  ...fields,
  fullName: fullName.optional(),
  relationship: z.enum(RELATIONSHIPS).exclude(['self']).optional(),
});
export type UpdatePatientDto = z.infer<typeof updatePatientSchema>;
