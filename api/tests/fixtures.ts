import { productService } from '../src/modules/catalog/product.service.js';
import { taxonomyService } from '../src/modules/catalog/taxonomy.service.js';

let n = 0;

/** Tạo danh mục, thương hiệu và 1 sản phẩm qua service (như admin). */
export async function createProduct(
  overrides: Partial<{
    name: string;
    description: string;
    categoryId: number;
    brandId: number | null;
    price: number;
    stock: number;
    variants: { option1Value?: string | null; price: number; stock: number; skuCode?: string }[];
  }> = {}
) {
  n++;
  const categoryId =
    overrides.categoryId ?? (await taxonomyService.createCategory(`Danh mục ${n}`)).id;
  const brandId =
    overrides.brandId === undefined
      ? (await taxonomyService.createBrand(`Thương hiệu ${n}`))!.id
      : overrides.brandId;
  const variants = overrides.variants ?? [
    { price: overrides.price ?? 100_000, stock: overrides.stock ?? 10 },
  ];
  const hasOptions = variants.some((v) => v.option1Value);
  return productService.create({
    name: overrides.name ?? `Sản phẩm ${n}`,
    description: overrides.description ?? null,
    categoryId,
    brandId,
    variationName1: hasOptions ? 'Màu sắc' : null,
    variants,
  });
}
