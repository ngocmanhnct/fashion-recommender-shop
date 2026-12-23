import type { QueryFilter, SortOrder } from 'mongoose';
import { nextId } from '../../core/db/counters.js';
import { fold, nameKey } from '../../core/text/normalize.js';
import {
  type Brand,
  BrandModel,
  type Category,
  CategoryModel,
  type Product,
  ProductModel,
  type ProductVariant,
  ProductVariantModel,
} from './catalog.model.js';

/** Collation tiếng Việt bỏ dấu, không phân biệt hoa thường: sắp xếp tên như MySQL. */
export const VI_COLLATION = { locale: 'vi', strength: 1 } as const;

export type ProductFilter = QueryFilter<Product>;
export type ProductSortSpec = Record<string, SortOrder>;

/** Truy cập category, brand. */
export const taxonomyRepository = {
  categories(): Promise<Category[]> {
    return CategoryModel.find()
      .collation(VI_COLLATION)
      .sort({ name: 1, _id: 1 })
      .lean<Category[]>()
      .exec();
  },
  brands(): Promise<Brand[]> {
    return BrandModel.find()
      .collation(VI_COLLATION)
      .sort({ name: 1, _id: 1 })
      .lean<Brand[]>()
      .exec();
  },
  findCategory(id: number): Promise<Category | null> {
    return CategoryModel.findById(id).lean<Category>().exec();
  },
  findBrand(id: number): Promise<Brand | null> {
    return BrandModel.findById(id).lean<Brand>().exec();
  },
  findCategoryByKey(nameKey: string): Promise<Category | null> {
    return CategoryModel.findOne({ nameKey }).lean<Category>().exec();
  },
  findBrandByKey(nameKey: string): Promise<Brand | null> {
    return BrandModel.findOne({ nameKey }).lean<Brand>().exec();
  },
  async createCategory(name: string): Promise<Category> {
    const doc = await CategoryModel.create({
      _id: await nextId('category'),
      name,
      nameKey: fold(name).trim(),
    });
    return doc.toObject();
  },
  async createBrand(name: string): Promise<Brand> {
    const doc = await BrandModel.create({
      _id: await nextId('brand'),
      name,
      nameKey: fold(name).trim(),
    });
    return doc.toObject();
  },
  renameCategory(id: number, name: string): Promise<Category | null> {
    return CategoryModel.findByIdAndUpdate(
      id,
      { $set: { name, nameKey: fold(name).trim() } },
      { returnDocument: 'after' }
    )
      .lean<Category>()
      .exec();
  },
  renameBrand(id: number, name: string): Promise<Brand | null> {
    return BrandModel.findByIdAndUpdate(
      id,
      { $set: { name, nameKey: fold(name).trim() } },
      { returnDocument: 'after' }
    )
      .lean<Brand>()
      .exec();
  },
  async deleteCategory(id: number): Promise<void> {
    await CategoryModel.deleteOne({ _id: id });
  },
  async deleteBrand(id: number): Promise<void> {
    await BrandModel.deleteOne({ _id: id });
  },
  async categoriesByIds(ids: number[]): Promise<Map<number, Category>> {
    const rows = await CategoryModel.find({ _id: { $in: ids } })
      .lean<Category[]>()
      .exec();
    return new Map(rows.map((c) => [c._id, c]));
  },
  /** Danh mục theo tên (so bỏ dấu, không phân biệt hoa thường như MySQL), mã tăng dần. */
  categoriesByNames(names: string[]): Promise<Category[]> {
    if (names.length === 0) return Promise.resolve([]);
    return CategoryModel.find({ nameKey: { $in: names.map(nameKey) } })
      .sort({ _id: 1 })
      .lean<Category[]>()
      .exec();
  },
  async brandsByIds(ids: number[]): Promise<Map<number, Brand>> {
    const rows = await BrandModel.find({ _id: { $in: ids } })
      .lean<Brand[]>()
      .exec();
    return new Map(rows.map((b) => [b._id, b]));
  },
};

/** Truy cập product, product_variant. */
export const productRepository = {
  findById(id: number): Promise<Product | null> {
    return ProductModel.findById(id).lean<Product>().exec();
  },
  findByIds(ids: number[]): Promise<Product[]> {
    return ProductModel.find({ _id: { $in: ids } })
      .lean<Product[]>()
      .exec();
  },
  async existsForSale(id: number): Promise<boolean> {
    return (await ProductModel.exists({ _id: id, deletedAt: null })) !== null;
  },
  async existsByCategory(categoryId: number): Promise<boolean> {
    return (await ProductModel.exists({ categoryId })) !== null;
  },
  async existsByBrand(brandId: number): Promise<boolean> {
    return (await ProductModel.exists({ brandId })) !== null;
  },
  /** Mã các thương hiệu có ít nhất 1 sản phẩm chưa xóa. */
  distinctBrandIds(): Promise<(number | null)[]> {
    return ProductModel.distinct('brandId', { deletedAt: null, brandId: { $ne: null } }).exec();
  },
  count(): Promise<number> {
    return ProductModel.estimatedDocumentCount().exec();
  },
  countWhere(filter: ProductFilter): Promise<number> {
    return ProductModel.countDocuments(filter).exec();
  },
  async page(
    filter: ProductFilter,
    sort: ProductSortSpec,
    skip: number,
    limit: number
  ): Promise<{ rows: Product[]; total: number }> {
    const [rows, total] = await Promise.all([
      ProductModel.find(filter).sort(sort).skip(skip).limit(limit).lean<Product[]>().exec(),
      ProductModel.countDocuments(filter).exec(),
    ]);
    return { rows, total };
  },
  find(filter: ProductFilter, sort: ProductSortSpec, limit: number): Promise<Product[]> {
    return ProductModel.find(filter).sort(sort).limit(limit).lean<Product[]>().exec();
  },
  aggregate<T>(pipeline: object[]): Promise<T[]> {
    return ProductModel.aggregate<T>(pipeline as never[]).exec();
  },
  async insert(product: Omit<Product, 'createdAt' | 'updatedAt'>): Promise<void> {
    await ProductModel.create(product);
  },
  async insertMany(products: Omit<Product, 'createdAt' | 'updatedAt'>[]): Promise<void> {
    await ProductModel.insertMany(products, { ordered: true });
  },
  async update(id: number, fields: Partial<Product>): Promise<void> {
    await ProductModel.updateOne({ _id: id }, { $set: fields });
  },
  async countInCategoryBefore(categoryId: number, id: number): Promise<number> {
    return ProductModel.countDocuments({ categoryId, _id: { $lt: id } }).exec();
  },
  /** Đánh số lại vị trí trong danh mục theo mã tăng dần. */
  async renumberCategory(categoryId: number): Promise<void> {
    const ids = await ProductModel.find({ categoryId }, { _id: 1 }).sort({ _id: 1 }).lean().exec();
    if (ids.length === 0) return;
    await ProductModel.bulkWrite(
      ids.map((p, i) => ({
        updateOne: { filter: { _id: p._id }, update: { $set: { categoryRank: i } } },
      }))
    );
  },
  /** Cộng số đã bán (âm khi hủy đơn). */
  async addSold(productId: number, quantity: number): Promise<void> {
    await ProductModel.updateOne({ _id: productId }, { $inc: { soldCount: quantity } });
  },
  /** Cập nhật thống kê đánh giá. */
  async setRating(productId: number, count: number, sum: number): Promise<void> {
    const ratingAverage = count === 0 ? null : Math.round((sum / count) * 10) / 10;
    await ProductModel.updateOne(
      { _id: productId },
      { $set: { ratingCount: count, ratingSum: sum, ratingAverage } }
    );
  },
};

/** Truy cập product_variant. */
export const variantRepository = {
  findById(id: number): Promise<ProductVariant | null> {
    return ProductVariantModel.findById(id).lean<ProductVariant>().exec();
  },
  findByIds(ids: number[]): Promise<ProductVariant[]> {
    return ProductVariantModel.find({ _id: { $in: ids } })
      .sort({ _id: 1 })
      .lean<ProductVariant[]>()
      .exec();
  },
  findByProduct(productId: number): Promise<ProductVariant[]> {
    return ProductVariantModel.find({ productId }).sort({ _id: 1 }).lean<ProductVariant[]>().exec();
  },
  findByProducts(productIds: number[]): Promise<ProductVariant[]> {
    return ProductVariantModel.find({ productId: { $in: productIds } })
      .sort({ _id: 1 })
      .lean<ProductVariant[]>()
      .exec();
  },
  async skuTaken(sku: string, exceptId?: number): Promise<boolean> {
    const filter: QueryFilter<ProductVariant> = { skuCode: sku };
    if (exceptId !== undefined) filter._id = { $ne: exceptId };
    return (await ProductVariantModel.exists(filter)) !== null;
  },
  async insertMany(variants: Omit<ProductVariant, 'createdAt' | 'updatedAt'>[]): Promise<void> {
    await ProductVariantModel.insertMany(variants, { ordered: true });
  },
  async update(id: number, fields: Partial<ProductVariant>): Promise<ProductVariant | null> {
    return ProductVariantModel.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after' })
      .lean<ProductVariant>()
      .exec();
  },
  async delete(id: number): Promise<void> {
    await ProductVariantModel.deleteOne({ _id: id });
  },
  async releaseSkus(productId: number): Promise<void> {
    await ProductVariantModel.updateMany({ productId }, { $set: { skuCode: null } });
  },
  /** Mã các sản phẩm có biến thể mà phân loại tầng 1 (màu) khớp mẫu, không phân biệt hoa thường. */
  productIdsByOption1(pattern: string): Promise<number[]> {
    return ProductVariantModel.distinct('productId', {
      option1Value: { $regex: pattern, $options: 'i' },
    }).exec();
  },
  /** Trừ kho có điều kiện: chỉ trừ khi còn đủ (BR-08). Trả false nếu không đủ. */
  async decreaseStock(id: number, quantity: number): Promise<boolean> {
    const result = await ProductVariantModel.updateOne(
      { _id: id, stock: { $gte: quantity } },
      { $inc: { stock: -quantity } }
    );
    return result.modifiedCount > 0;
  },
  async increaseStock(id: number, quantity: number): Promise<void> {
    await ProductVariantModel.updateOne({ _id: id }, { $inc: { stock: quantity } });
  },
  /** Sản phẩm (mã) chưa có ảnh, kèm SKU biến thể: gắn ảnh mẫu lúc khởi động. */
  skusOfProducts(productIds: number[]): Promise<{ productId: number; skuCode: string | null }[]> {
    return ProductVariantModel.find(
      { productId: { $in: productIds } },
      { productId: 1, skuCode: 1 }
    )
      .sort({ _id: 1 })
      .lean<{ productId: number; skuCode: string | null }[]>()
      .exec();
  },
};
