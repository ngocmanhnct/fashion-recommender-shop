import { z } from 'zod';

export const MAX_QUANTITY = 99;
export const MAX_LINES = 50;

const quantity = z
  .number({ error: 'Số lượng không được để trống' })
  .int({ message: 'Số lượng không hợp lệ' })
  .min(1, { message: 'Số lượng phải từ 1 trở lên' })
  .max(MAX_QUANTITY, { message: 'Số lượng tối đa 99' });

export const cartItemSchema = z.object({
  variantId: z.number({ error: 'Chưa chọn phân loại sản phẩm' }).int(),
  quantity,
});
export type CartItemRequest = z.infer<typeof cartItemSchema>;

export const cartQuantitySchema = z.object({ quantity });

export const cartLinesSchema = z.object({
  items: z
    .array(cartItemSchema, { error: 'Danh sách sản phẩm không được để trống' })
    .max(MAX_LINES, { message: 'Giỏ hàng tối đa 50 sản phẩm' }),
});
