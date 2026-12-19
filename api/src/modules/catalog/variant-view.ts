import type { Product, ProductVariant } from './catalog.model.js';
import { productRepository, taxonomyRepository, variantRepository } from './catalog.repository.js';
import { labelOf } from './product.mapper.js';

/** Biến thể kèm sản phẩm và tên danh mục: dùng cho giỏ hàng, đặt hàng. */
export interface VariantView {
  variant: ProductVariant;
  product: Product;
  categoryName: string;
  label: string | null;
}

/** Nạp biến thể theo mã kèm sản phẩm, danh mục. */
export async function loadVariantViews(ids: number[]): Promise<Map<number, VariantView>> {
  const variants = await variantRepository.findByIds(ids);
  const products = await productRepository.findByIds([
    ...new Set(variants.map((v) => v.productId)),
  ]);
  const productMap = new Map(products.map((p) => [p._id, p]));
  const categories = await taxonomyRepository.categoriesByIds([
    ...new Set(products.map((p) => p.categoryId)),
  ]);
  const result = new Map<number, VariantView>();
  for (const variant of variants) {
    const product = productMap.get(variant.productId)!;
    result.set(variant._id, {
      variant,
      product,
      categoryName: categories.get(product.categoryId)?.name ?? '',
      label: labelOf(variant.option1Value, variant.option2Value),
    });
  }
  return result;
}
