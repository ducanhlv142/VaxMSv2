import { z } from 'zod';
import { paginationSchema } from '../../common/schemas/pagination.js';
import { ROLES, USER_STATUSES } from '../../entities/index.js';
import { email, fullName, phone } from '../auth/auth.schemas.js';

export const listUsersSchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
});
export type ListUsersQuery = z.infer<typeof listUsersSchema>;

export const createUserSchema = z.object({
  email,
  fullName,
  phone: phone.optional(),
  role: z.enum(ROLES),
});
export type CreateUserDto = z.infer<typeof createUserSchema>;

export const updateUserSchema = z
  .object({
    fullName: fullName.optional(),
    phone: phone.nullable().optional(),
    role: z.enum(ROLES).optional(),
    status: z.enum(USER_STATUSES).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Không có gì để cập nhật');
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
