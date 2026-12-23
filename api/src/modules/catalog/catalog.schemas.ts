import { z } from 'zod';
import { nonBlank } from '../../core/http/schemas.js';

export const nameSchema = z.object({
  name: nonBlank('Tên không được để trống').refine((v) => v.length <= 100, {
    message: 'Tên tối đa 100 ký tự',
  }),
});

const maxLen = (n: number, message: string) => z.string().max(n, { message }).nullish();

/** Giá cao nhất của một biến thể; chặn số gõ thừa chữ số. */
export const MAX_PRICE = 1_000_000_000;

/** Ảnh ở địa chỉ web hoặc trong thư mục public của frontend, không nhận "javascript:"... */
const IMAGE_URL = /^(https?:\/\/|\/).+$/;

export const variantSchema = z.object({
  option1Value: maxLen(100, 'Giá trị phân loại tối đa 100 ký tự'),
  option2Value: maxLen(100, 'Giá trị phân loại tối đa 100 ký tự'),
  price: z
    .number({ error: 'Giá không được để trống' })
    .int({ message: 'Giá không hợp lệ' })
    .positive({ message: 'Giá phải lớn hơn 0' })
    .max(MAX_PRICE, { message: 'Giá tối đa 1.000.000.000đ' }),
  stock: z
    .number({ error: 'Tồn kho không được để trống' })
    .int({ message: 'Tồn kho không hợp lệ' })
    .nonnegative({ message: 'Tồn kho không được âm' }),
  skuCode: maxLen(50, 'Mã SKU tối đa 50 ký tự'),
});
export type VariantRequest = z.infer<typeof variantSchema>;

const productBase = {
  name: nonBlank('Tên sản phẩm không được để trống').refine((v) => v.length <= 255, {
    message: 'Tên sản phẩm tối đa 255 ký tự',
  }),
  description: z.string().nullish(),
  variationName1: maxLen(50, 'Tên tầng phân loại tối đa 50 ký tự'),
  variationName2: maxLen(50, 'Tên tầng phân loại tối đa 50 ký tự'),
  categoryId: z.number({ error: 'Phải chọn danh mục' }).int(),
  brandId: z.number().int().nullish(),
  imageUrls: z
    .array(
      nonBlank('Đường dẫn ảnh không được để trống')
        .refine((v) => v.length <= 500, { message: 'Đường dẫn ảnh tối đa 500 ký tự' })
        .refine((v) => IMAGE_URL.test(v), {
          message: 'Đường dẫn ảnh phải bắt đầu bằng https://, http:// hoặc /',
        })
    )
    .nullish(),
};

export const productCreateSchema = z.object({
  ...productBase,
  variants: z
    .array(variantSchema, { error: 'Sản phẩm phải có ít nhất 1 biến thể' })
    .min(1, { message: 'Sản phẩm phải có ít nhất 1 biến thể' }),
});
export type ProductCreateRequest = z.infer<typeof productCreateSchema>;

export const productUpdateSchema = z.object(productBase);
export type ProductUpdateRequest = z.infer<typeof productUpdateSchema>;
