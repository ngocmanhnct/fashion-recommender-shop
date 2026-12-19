import { toLocalDateTime } from '../../core/time/vn.js';
import type { Brand, Category, Product, ProductVariant } from './catalog.model.js';

export const toCategoryResponse = (c: Category) => ({ id: c._id, name: c.name });
export const toBrandResponse = (b: Brand | null | undefined) =>
  b ? { id: b._id, name: b.name } : null;

export const toVariantResponse = (v: ProductVariant) => ({
  id: v._id,
  option1Value: v.option1Value,
  option2Value: v.option2Value,
  price: v.price,
  stock: v.stock,
  skuCode: v.skuCode,
});

/** Tra tên danh mục, thương hiệu khi dựng thẻ sản phẩm. */
export interface NameLookup {
  categories: Map<number, Category>;
  brands: Map<number, Brand>;
}

/** Thẻ sản phẩm ở danh sách, gợi ý. */
export function toCard(p: Product, names: NameLookup) {
  return {
    id: p._id,
    name: p.name,
    categoryName: names.categories.get(p.categoryId)?.name ?? null,
    brandName: p.brandId === null ? null : (names.brands.get(p.brandId)?.name ?? null),
    thumbnailUrl: p.imageUrls[0] ?? null,
    minPrice: p.minPrice,
    maxPrice: p.maxPrice,
    inStock: p.inStock,
    soldCount: p.soldCount,
    ratingAverage: p.ratingAverage,
    reviewCount: p.ratingCount,
  };
}
export type ProductCard = ReturnType<typeof toCard>;

/** Trang chi tiết sản phẩm. */
export function toDetail(
  p: Product,
  category: Category,
  brand: Brand | null,
  variants: ProductVariant[]
) {
  return {
    id: p._id,
    name: p.name,
    description: p.description,
    variationName1: p.variationName1,
    variationName2: p.variationName2,
    category: toCategoryResponse(category),
    brand: toBrandResponse(brand),
    imageUrls: p.imageUrls,
    variants: variants.map(toVariantResponse),
    minPrice: p.minPrice,
    maxPrice: p.maxPrice,
    inStock: p.inStock,
    soldCount: p.soldCount,
    ratingAverage: p.ratingAverage,
    reviewCount: p.ratingCount,
  };
}

/** Sản phẩm đầy đủ cho trang quản trị. */
export function toProductResponse(
  p: Product,
  category: Category,
  brand: Brand | null,
  variants: ProductVariant[]
) {
  return {
    id: p._id,
    name: p.name,
    description: p.description,
    variationName1: p.variationName1,
    variationName2: p.variationName2,
    category: toCategoryResponse(category),
    brand: toBrandResponse(brand),
    imageUrls: p.imageUrls,
    variants: variants.map(toVariantResponse),
    deletedAt: toLocalDateTime(p.deletedAt),
    createdAt: toLocalDateTime(p.createdAt),
    updatedAt: toLocalDateTime(p.updatedAt),
  };
}

/** Dòng sản phẩm ở danh sách quản trị. */
export function toSummary(p: Product, names: NameLookup) {
  return {
    id: p._id,
    name: p.name,
    categoryName: names.categories.get(p.categoryId)?.name ?? null,
    brandName: p.brandId === null ? null : (names.brands.get(p.brandId)?.name ?? null),
    thumbnailUrl: p.imageUrls[0] ?? null,
    minPrice: p.minPrice,
    maxPrice: p.maxPrice,
    totalStock: p.totalStock,
    variantCount: p.variantCount,
    deleted: p.deletedAt !== null,
  };
}

/** Nhãn phân loại, vd "Đen – 42"; null nếu không có phân loại. */
export function labelOf(option1: string | null, option2: string | null): string | null {
  if (option1 === null) return null;
  return option2 === null ? option1 : `${option1} – ${option2}`;
}
