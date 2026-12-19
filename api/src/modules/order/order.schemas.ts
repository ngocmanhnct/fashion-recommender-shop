import { z } from 'zod';
import { nonBlank } from '../../core/http/schemas.js';
import { ORDER_STATUSES } from './order.model.js';

export const placeOrderSchema = z.object({
  idempotencyKey: nonBlank('Thiếu mã định danh lần đặt hàng').refine(
    (v) => v.length >= 8 && v.length <= 100,
    { message: 'Mã định danh lần đặt hàng dài 8 đến 100 ký tự' }
  ),
  paymentMethod: z.enum(['ONLINE', 'COD'], { error: 'Chưa chọn phương thức thanh toán' }),
  addressId: z.number({ error: 'Chưa chọn địa chỉ giao hàng' }).int(),
  expectedTotal: z.number({ error: 'Thiếu tổng tiền đã xem' }).int().nonnegative(),
  voucherCode: z.string().max(50, { message: 'Mã giảm giá tối đa 50 ký tự' }).nullish(),
});
export type PlaceOrderRequest = z.infer<typeof placeOrderSchema>;

export const orderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Chọn trạng thái mới' }),
});
