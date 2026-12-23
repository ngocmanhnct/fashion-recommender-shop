import mongoose, { Schema } from 'mongoose';

/** Danh mục sản phẩm (collection category). */
export interface Category {
  _id: number;
  name: string;
  /** Tên bỏ dấu, chữ thường: chỉ mục duy nhất, "Giày" và "giay" là trùng như collation MySQL. */
  nameKey: string;
}

/** Thương hiệu (collection brand). */
export interface Brand {
  _id: number;
  name: string;
  nameKey: string;
}

const nameSchema = <T>() =>
  new Schema<T>(
    {
      _id: { type: Number, required: true },
      name: { type: String, required: true },
      nameKey: { type: String, required: true, unique: true },
    } as never,
    { versionKey: false }
  );

export const CategoryModel = mongoose.model<Category>(
  'Category',
  nameSchema<Category>(),
  'category'
);
export const BrandModel = mongoose.model<Brand>('Brand', nameSchema<Brand>(), 'brand');

/**
 * Sản phẩm (collection product). Các trường tóm tắt (giá, tồn kho, số đã bán, điểm đánh giá, vị trí
 * trong danh mục) được ghi sẵn thay @Formula của bản MySQL, cập nhật cùng giao dịch với thao tác
 * làm chúng đổi.
 */
export interface Product {
  _id: number;
  categoryId: number;
  brandId: number | null;
  name: string;
  description: string | null;
  variationName1: string | null;
  variationName2: string | null;
  imageUrls: string[];
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** Tên bỏ dấu, ký tự lạ thành khoảng trắng: tìm theo đầu từ. */
  searchName: string;
  /** Vị trí trong danh mục theo thứ tự thêm (0 = đầu tiên), để xen kẽ danh mục khi hòa. */
  categoryRank: number;
  minPrice: number | null;
  maxPrice: number | null;
  variantPrices: number[];
  totalStock: number;
  inStock: boolean;
  variantCount: number;
  /** Tổng số lượng trong các đơn chưa hủy. */
  soldCount: number;
  ratingCount: number;
  ratingSum: number;
  /** Trung bình làm tròn 1 chữ số, null nếu chưa có đánh giá. */
  ratingAverage: number | null;
}

const productSchema = new Schema<Product>(
  {
    _id: { type: Number, required: true },
    categoryId: { type: Number, required: true },
    brandId: { type: Number, default: null },
    name: { type: String, required: true },
    description: { type: String, default: null },
    variationName1: { type: String, default: null },
    variationName2: { type: String, default: null },
    imageUrls: { type: [String], default: [] },
    deletedAt: { type: Date, default: null },
    searchName: { type: String, required: true },
    categoryRank: { type: Number, default: 0 },
    minPrice: { type: Number, default: null },
    maxPrice: { type: Number, default: null },
    variantPrices: { type: [Number], default: [] },
    totalStock: { type: Number, default: 0 },
    inStock: { type: Boolean, default: false },
    variantCount: { type: Number, default: 0 },
    soldCount: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    ratingSum: { type: Number, default: 0 },
    ratingAverage: { type: Number, default: null },
  },
  { timestamps: true, versionKey: false }
);
productSchema.index({ deletedAt: 1, inStock: 1, soldCount: -1, categoryRank: 1, _id: 1 });
productSchema.index({ categoryId: 1, _id: 1 });
productSchema.index({ brandId: 1 });
// ml-service hỏi updatedAt mới nhất mỗi vài giây để biết dữ liệu đã đổi.
productSchema.index({ updatedAt: -1 });

export const ProductModel = mongoose.model<Product>('Product', productSchema, 'product');

/** Biến thể sản phẩm (collection product_variant), phân loại 2 tầng (BR-05). */
export interface ProductVariant {
  _id: number;
  productId: number;
  option1Value: string | null;
  option2Value: string | null;
  /** Khóa so trùng tổ hợp phân loại (bỏ dấu, không phân biệt hoa thường). */
  optionKey: string;
  price: number;
  stock: number;
  skuCode: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const variantSchema = new Schema<ProductVariant>(
  {
    _id: { type: Number, required: true },
    productId: { type: Number, required: true },
    option1Value: { type: String, default: null },
    option2Value: { type: String, default: null },
    optionKey: { type: String, required: true },
    price: { type: Number, required: true },
    stock: { type: Number, required: true },
    skuCode: { type: String, default: null },
  },
  { timestamps: true, versionKey: false }
);
variantSchema.index({ productId: 1, optionKey: 1 }, { unique: true });
variantSchema.index(
  { skuCode: 1 },
  { unique: true, partialFilterExpression: { skuCode: { $type: 'string' } } }
);

export const ProductVariantModel = mongoose.model<ProductVariant>(
  'ProductVariant',
  variantSchema,
  'product_variant'
);
