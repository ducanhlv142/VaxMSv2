import { z } from 'zod';

export const password = z
  .string()
  .min(8, 'Mật khẩu tối thiểu 8 ký tự')
  .max(128, 'Mật khẩu tối đa 128 ký tự');
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Email không hợp lệ').max(255));
export const fullName = z.string().trim().min(2, 'Họ tên quá ngắn').max(120);
export const phone = z
  .string()
  .trim()
  .regex(/^(\+84|0)\d{9,10}$/, 'Số điện thoại không hợp lệ');

export const registerSchema = z.object({
  email,
  password,
  fullName,
  phone: phone.optional(),
});
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(4096),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const googleSchema = z.object({
  credential: z.string().min(10).max(8192),
});
export type GoogleDto = z.infer<typeof googleSchema>;

export const tokenSchema = z.object({ token: z.string().min(10).max(512) });
export type TokenDto = z.infer<typeof tokenSchema>;

export const emailOnlySchema = z.object({ email });
export type EmailOnlyDto = z.infer<typeof emailOnlySchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(512),
  password,
});
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(4096).optional(),
  newPassword: password,
});
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export const updateMeSchema = z.object({
  fullName: fullName.optional(),
  phone: phone.nullable().optional(),
});
export type UpdateMeDto = z.infer<typeof updateMeSchema>;
