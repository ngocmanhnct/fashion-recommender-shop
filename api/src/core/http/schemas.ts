import { z } from 'zod';

/** Chuỗi bắt buộc, không được chỉ có khoảng trắng (như @NotBlank). */
export function nonBlank(message: string) {
  return z.string({ error: message }).refine((v) => v.trim().length > 0, { message });
}

/** Chuỗi tùy chọn: null/undefined giữ nguyên. */
export function optionalString(max: number, message: string) {
  return z.string().max(max, { message }).nullish();
}

/** Số nguyên (nhận cả chuỗi số trên query). */
export const intQuery = z.coerce.number().int();

/** Ngày dạng YYYY-MM-DD. */
export const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày không hợp lệ' });

/** Ngày tùy chọn, phải trước hôm nay (như @Past). */
export const pastDate = localDate
  .refine((v) => v < new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), {
    message: 'Ngày sinh phải trước ngày hôm nay',
  })
  .nullish();

export const genderSchema = z.enum(['MALE', 'FEMALE', 'OTHER']).nullish();

/** Mật khẩu mới (BR-02): 8–72 ký tự, tối đa 72 byte UTF-8, có chữ cái và chữ số. */
export const newPassword = nonBlank('Mật khẩu mới không được để trống')
  .refine((v) => v.length >= 8 && v.length <= 72, {
    message: 'Mật khẩu phải từ 8 đến 72 ký tự',
  })
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, {
    message: 'Mật khẩu quá dài: tối đa 72 byte (chữ có dấu tính 2-3 byte)',
  })
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), {
    message: 'Mật khẩu phải có ít nhất 1 chữ cái và 1 chữ số',
  });

/** Email bắt buộc, đúng định dạng, tối đa 255 ký tự. */
export const emailSchema = nonBlank('Email không được để trống')
  .refine((v) => /^[^\s@]+@[^\s@]+$/.test(v.trim()), { message: 'Email không đúng định dạng' })
  .refine((v) => v.length <= 255, { message: 'Email tối đa 255 ký tự' });
