import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { nextId } from '../../core/db/counters.js';
import { logger } from '../../core/logger.js';
import { fold, nfc, searchText } from '../../core/text/normalize.js';
import { now } from '../../core/time/clock.js';
import { ProductModel } from './catalog.model.js';
import { productRepository, taxonomyRepository, variantRepository } from './catalog.repository.js';
import { productCreateSchema } from './catalog.schemas.js';
import { checkedOptions, comboKey, summaryOf, variationNames } from './product.service.js';

const seedSchema = z.object({
  products: z.array(
    z.looseObject({
      category: z.string(),
      brand: z.string().nullish(),
      name: z.string(),
      description: z.string().nullish(),
      variationName1: z.string().nullish(),
      variationName2: z.string().nullish(),
      imageUrls: z.array(z.string()).nullish(),
      variants: z.array(z.unknown()),
    })
  ),
});
type CatalogSeed = z.infer<typeof seedSchema>;

/** Vị trí file danh mục mẫu: CATALOG_SEED_LOCATION hoặc seed/hm-catalog.json của api. */
export function seedLocation(): string {
  return (
    env.CATALOG_SEED_LOCATION ??
    fileURLToPath(new URL('../../../seed/hm-catalog.json', import.meta.url))
  );
}

async function read(location: string): Promise<CatalogSeed> {
  return seedSchema.parse(JSON.parse(await readFile(location, 'utf8')));
}

/** Nạp danh mục sản phẩm mẫu (H&M) khi CSDL chưa có sản phẩm nào; gắn ảnh còn thiếu nếu đã có. */
export const seedService = {
  async run(): Promise<void> {
    if (!env.CATALOG_SEED_ENABLED) return;
    const location = seedLocation();
    if ((await productRepository.count()) === 0) {
      const count = await this.importCatalog(await read(location));
      logger.info(`Đã nạp ${count} sản phẩm mẫu từ ${location}`);
      return;
    }
    try {
      const attached = await this.attachMissingImages(await read(location));
      if (attached > 0) logger.info(`Đã gắn ảnh thật cho ${attached} sản phẩm mẫu từ ${location}`);
    } catch (err) {
      logger.warn(`Không gắn được ảnh cho sản phẩm mẫu: ${(err as Error).message}`);
    }
  },

  /**
   * Nạp toàn bộ danh mục: kiểm tra mỗi sản phẩm như admin tự thêm (schema, phân loại, trùng biến
   * thể, trùng SKU) rồi ghi theo lô.
   */
  async importCatalog(seed: CatalogSeed): Promise<number> {
    const categoryIds = new Map<string, number>();
    const brandIds = new Map<string, number>();
    const skus = new Set<string>();
    const at = now();
    const ranks = new Map<number, number>();
    const products = [];
    const variants = [];
    for (const item of seed.products) {
      const label = `Sản phẩm mẫu "${item.name}": `;
      const categoryName = nfc(item.category.trim());
      let categoryId = categoryIds.get(fold(categoryName));
      if (categoryId === undefined) {
        const found = await taxonomyRepository.findCategoryByKey(fold(categoryName));
        categoryId = found?._id ?? (await taxonomyRepository.createCategory(categoryName))._id;
        categoryIds.set(fold(categoryName), categoryId);
      }
      let brandId: number | null = null;
      if (item.brand && item.brand.trim()) {
        const brandName = nfc(item.brand.trim());
        brandId = brandIds.get(fold(brandName)) ?? null;
        if (brandId === null) {
          const found = await taxonomyRepository.findBrandByKey(fold(brandName));
          brandId = found?._id ?? (await taxonomyRepository.createBrand(brandName))._id;
          brandIds.set(fold(brandName), brandId);
        }
      }
      const parsed = productCreateSchema.safeParse({
        ...item,
        brand: undefined,
        category: undefined,
        categoryId,
        brandId,
      });
      if (!parsed.success) {
        throw new Error(
          label + parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
        );
      }
      const request = parsed.data;
      const names = variationNames(request.variationName1, request.variationName2);
      const keys = new Set<string>();
      const id = await nextId('product');
      const firstVariantId = await nextId('product_variant', request.variants.length);
      const productVariants = request.variants.map((v, i) => {
        const options = checkedOptions(v, names);
        const key = comboKey(options.first, options.second);
        if (keys.has(key)) throw new Error(`${label}trùng biến thể`);
        keys.add(key);
        const sku = v.skuCode?.trim() || null;
        if (sku) {
          if (skus.has(sku)) throw new Error(`${label}trùng mã SKU ${sku}`);
          skus.add(sku);
        }
        return {
          _id: firstVariantId + i,
          productId: id,
          option1Value: options.first,
          option2Value: options.second,
          optionKey: key,
          price: v.price,
          stock: v.stock,
          skuCode: sku,
          createdAt: at,
          updatedAt: at,
        };
      });
      const name = nfc(request.name.trim());
      const rank = ranks.get(categoryId) ?? 0;
      ranks.set(categoryId, rank + 1);
      products.push({
        _id: id,
        categoryId,
        brandId,
        name,
        description: nfc(request.description?.trim() || null),
        variationName1: names.first === null ? null : nfc(names.first),
        variationName2: names.second === null ? null : nfc(names.second),
        imageUrls: request.imageUrls ?? [],
        deletedAt: null,
        searchName: searchText(name),
        categoryRank: rank,
        ...summaryOf(productVariants),
        soldCount: 0,
        ratingCount: 0,
        ratingSum: 0,
        ratingAverage: null,
        createdAt: at,
        updatedAt: at,
      });
      variants.push(...productVariants);
    }
    for (let i = 0; i < products.length; i += 500) {
      await productRepository.insertMany(products.slice(i, i + 500));
    }
    for (let i = 0; i < variants.length; i += 2000) {
      await variantRepository.insertMany(variants.slice(i, i + 2000));
    }
    return products.length;
  },

  /** Gắn ảnh cho sản phẩm còn bán chưa có ảnh, khớp qua mã SKU của file mẫu. */
  async attachMissingImages(seed: CatalogSeed): Promise<number> {
    const imagesBySku = new Map<string, string[]>();
    for (const p of seed.products) {
      if (!p.imageUrls?.length) continue;
      for (const v of p.variants as { skuCode?: string | null }[]) {
        if (v.skuCode) imagesBySku.set(v.skuCode, p.imageUrls);
      }
    }
    if (imagesBySku.size === 0) return 0;
    const missing = await ProductModel.find(
      { deletedAt: null, imageUrls: { $size: 0 } },
      { _id: 1 }
    )
      .lean()
      .exec();
    if (missing.length === 0) return 0;
    const byProduct = new Map<number, string[]>();
    for (const row of await variantRepository.skusOfProducts(missing.map((m) => m._id))) {
      const images = row.skuCode ? imagesBySku.get(row.skuCode) : undefined;
      if (images && !byProduct.has(row.productId)) byProduct.set(row.productId, images);
    }
    for (const [productId, imageUrls] of byProduct) {
      await productRepository.update(productId, { imageUrls });
    }
    return byProduct.size;
  },
};
