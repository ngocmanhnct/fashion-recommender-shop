import { z } from 'zod';
import { nonBlank } from '../../core/http/schemas.js';
import { parseVnDateTime } from '../../core/time/vn.js';

/** LocalDateTime giờ Việt Nam ("2026-12-19T10:00" hoặc có giây) thành Date. */
export const vnDateTime = (message: string) =>
  z.string({ error: message }).transform((v, ctx) => {
    const d = parseVnDateTime(v);
    if (!d) {
      ctx.addIssue({ code: 'custom', message: 'Thời điểm không hợp lệ' });
      return z.NEVER;
    }
    return d;
  });

const positive = (message: string) => z.number().int().positive({ message });

export const voucherSchema = z.object({
  code: nonBlank('Chưa nhập mã').refine((v) => /^[A-Za-z0-9_-]{3,50}$/.test(v), {
    message: 'Mã gồm 3 đến 50 ký tự: chữ không dấu, số, dấu - hoặc _',
  }),
  discountType: z.enum(['PERCENT', 'FIXED'], { error: 'Chưa chọn loại giảm giá' }),
  discountValue: z
    .number({ error: 'Chưa nhập mức giảm' })
    .int()
    .positive({ message: 'Mức giảm phải lớn hơn 0' })
    .max(100_000_000, { message: 'Mức giảm tối đa 100.000.000đ' }),
  minOrderAmount: z
    .number()
    .int()
    .nonnegative({ message: 'Đơn tối thiểu không được âm' })
    .nullish(),
  maxDiscountAmount: positive('Trần giảm phải lớn hơn 0').nullish(),
  validFrom: vnDateTime('Chưa chọn thời điểm bắt đầu'),
  validUntil: vnDateTime('Chưa chọn thời điểm hết hạn'),
  usageLimitTotal: positive('Tổng lượt dùng phải lớn hơn 0').nullish(),
  usageLimitPerAccount: positive('Lượt dùng mỗi khách phải lớn hơn 0').nullish(),
});
export type VoucherRequest = z.infer<typeof voucherSchema>;

export const voucherActiveSchema = z.object({
  active: z.boolean({ error: 'Thiếu trạng thái bật/tắt' }),
});
