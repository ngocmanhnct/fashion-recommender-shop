import { type MlSuggestion, mlServiceClient } from '../../clients/ml-service.client.js';
import { InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { type Page, pageOf } from '../../core/http/page.js';
import { accentInsensitivePattern, escapeRegex, searchText } from '../../core/text/normalize.js';
import { orderQueries } from '../order/order.queries.js';
import type { Product } from './catalog.model.js';
import {
  type ProductFilter,
  type ProductSortSpec,
  productRepository,
  taxonomyRepository,
  variantRepository,
} from './catalog.repository.js';
import { type ProductCard, toCard, toDetail } from './product.mapper.js';
import { lookupNames } from './product.service.js';
import { type Match, type SearchTerm, translate } from './search-dictionary.js';

export const MAX_KEYWORD_LENGTH = 100;
export const MAX_PAGE = 10_000;
export const MAX_PAGE_SIZE = 48;
export const SUGGESTION_LIMIT = 4;
export const RELATED_LIMIT = 4;
export const MAX_CART_PRODUCTS = 50;
export const MAX_TOKENS = 8;

export const SAME_CATEGORY_AND_BRAND = 'Cùng danh mục và thương hiệu với sản phẩm bạn đang xem';
export const SAME_CATEGORY = 'Cùng danh mục với sản phẩm bạn đang xem';
export const SAME_BRAND = 'Cùng thương hiệu với sản phẩm bạn đang xem';
export const BEST_SELLER = 'Sản phẩm bán chạy';
export const BOUGHT_TOGETHER = 'Thường được mua cùng sản phẩm trong giỏ';

export const PRODUCT_SORTS = ['POPULAR', 'NEWEST', 'PRICE_ASC', 'PRICE_DESC'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

/** Số danh mục lọc được trong 1 lần tìm: đủ cho nhóm lớn nhất trên menu. */
const MAX_CATEGORY_IDS = 50;

/** Thứ tự "phổ biến": bán chạy trước, hòa thì theo vị trí trong danh mục, rồi theo mã. */
export const POPULAR_ORDER: ProductSortSpec = { soldCount: -1, categoryRank: 1, _id: 1 };

const SORTS: Record<ProductSort, ProductSortSpec> = {
  POPULAR: POPULAR_ORDER,
  NEWEST: { _id: -1 },
  PRICE_ASC: { minPrice: 1, _id: 1 },
  PRICE_DESC: { minPrice: -1, _id: 1 },
};

export interface SearchCriteria {
  keyword: string | null;
  /** Sản phẩm thuộc 1 trong các danh mục này; rỗng = không lọc. */
  categoryIds: number[];
  brandId: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  minRating: number | null;
  sort: ProductSort;
  page: number;
  size: number;
}

export interface RelatedProduct {
  product: ProductCard;
  reason: string;
  source: string;
}

/** Sản phẩm đang bán và còn hàng. */
export const FOR_SALE_IN_STOCK: ProductFilter = { deletedAt: null, inStock: true };

/** Tách từ khóa thành các từ (tối đa 8, bỏ trùng), chuẩn NFC. */
export function tokenize(keyword: string | null): string[] {
  if (!keyword) return [];
  const tokens = keyword
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return [...new Set(tokens)].slice(0, MAX_TOKENS);
}

/** Các điều kiện của từ khóa: tách từ rồi đổi cách gọi thông dụng sang chữ có trong dữ liệu. */
export const searchTerms = (keyword: string | null): SearchTerm[] => translate(tokenize(keyword));

/** Mẫu RegExp khớp đầu một từ của mô tả gốc (có dấu, có dấu câu), không phân biệt dấu. */
const descriptionPattern = (text: string) =>
  `(^|[^\\p{L}\\p{N}])${text.split(' ').map(accentInsensitivePattern).join('[^\\p{L}\\p{N}]+')}`;

/**
 * Đổi các điều kiện của từ khóa thành điều kiện tìm sản phẩm. Tên so bỏ dấu theo từ (giống
 * REGEXP_REPLACE + LIKE của bản MySQL): "giay" khớp "Giày", "áo" không khớp "Cao".
 */
async function termConditions(terms: SearchTerm[]): Promise<ProductFilter[]> {
  const [categories, brands] = await Promise.all([
    taxonomyRepository.categories(),
    taxonomyRepository.brands(),
  ]);
  const words = (name: string) => ` ${searchText(name)} `;
  const named = (rows: { _id: number; name: string }[], needle: string) =>
    rows.filter((r) => words(r.name).includes(needle)).map((r) => r._id);

  const conditions = async ({ field, text }: Match): Promise<ProductFilter[]> => {
    switch (field) {
      case 'NAME_PREFIX':
      case 'NAME_WORD': {
        const end = field === 'NAME_WORD' ? ' ' : '';
        const needle = ` ${searchText(text)}${end}`;
        return [
          {
            searchName: {
              $regex: `(^| )${escapeRegex(searchText(text))}${end && '( |$)'}`,
            },
          },
          { categoryId: { $in: named(categories, needle) } },
          { brandId: { $in: named(brands, needle) } },
        ];
      }
      case 'DESCRIPTION':
        return [{ description: { $regex: descriptionPattern(text), $options: 'i' } }];
      case 'COLOR':
        return [
          {
            _id: {
              $in: await variantRepository.productIdsByOption1(
                `^${accentInsensitivePattern(text)}`
              ),
            },
          },
        ];
      case 'UNISEX_CATEGORY': {
        const gendered = new Set([...named(categories, ' nam '), ...named(categories, ' nu ')]);
        return [
          { categoryId: { $in: categories.map((c) => c._id).filter((id) => !gendered.has(id)) } },
        ];
      }
    }
  };
  return Promise.all(
    terms.map(async (term) => ({ $or: (await Promise.all(term.map(conditions))).flat() }))
  );
}

/** Đổi danh sách sản phẩm thành thẻ. */
export async function toCards(products: Product[]): Promise<ProductCard[]> {
  const names = await lookupNames(products);
  return products.map((p) => toCard(p, names));
}

/** Thẻ của các sản phẩm còn bán, còn hàng theo mã (tra cho khối gợi ý). */
export async function availableCards(ids: number[]): Promise<Map<number, ProductCard>> {
  if (ids.length === 0) return new Map();
  const products = (await productRepository.findByIds(ids)).filter(
    (p) => p.deletedAt === null && p.inStock
  );
  const cards = await toCards(products);
  return new Map(cards.map((c) => [c.id, c]));
}

/** Sản phẩm bán chạy còn hàng thỏa điều kiện, trừ các mã cho trước. */
export async function bestSellers(
  excludedIds: Iterable<number>,
  filter: ProductFilter,
  limit: number
): Promise<Product[]> {
  if (limit <= 0) return [];
  const excluded = [...excludedIds];
  const query: ProductFilter = { ...FOR_SALE_IN_STOCK, ...filter };
  if (excluded.length) query._id = { $nin: excluded };
  return productRepository.find(query, POPULAR_ORDER, limit);
}

async function getForSale(id: number): Promise<Product> {
  const p = await productRepository.findById(id);
  if (!p || p.deletedAt) throw new NotFoundError('Không tìm thấy sản phẩm');
  return p;
}

function validate(c: SearchCriteria): void {
  validateKeyword(c.keyword);
  if ((c.minPrice !== null && c.minPrice < 0) || (c.maxPrice !== null && c.maxPrice < 0)) {
    throw new InvalidRequestError('Giá không được âm');
  }
  if (c.minPrice !== null && c.maxPrice !== null && c.minPrice > c.maxPrice) {
    throw new InvalidRequestError('Giá thấp nhất không được lớn hơn giá cao nhất');
  }
  if (c.minRating !== null && (c.minRating < 1 || c.minRating > 5)) {
    throw new InvalidRequestError('Mức đánh giá phải từ 1 đến 5 sao');
  }
  if (c.categoryIds.length > MAX_CATEGORY_IDS) {
    throw new InvalidRequestError(`Lọc tối đa ${MAX_CATEGORY_IDS} danh mục một lần`);
  }
  if (c.page < 0 || c.page > MAX_PAGE) {
    throw new InvalidRequestError(`Số trang phải từ 0 đến ${MAX_PAGE}`);
  }
  if (c.size < 1 || c.size > MAX_PAGE_SIZE) {
    throw new InvalidRequestError(`Số sản phẩm mỗi trang phải từ 1 đến ${MAX_PAGE_SIZE}`);
  }
}

function validateKeyword(keyword: string | null): void {
  if (keyword !== null && keyword.length > MAX_KEYWORD_LENGTH) {
    throw new InvalidRequestError(`Từ khóa tối đa ${MAX_KEYWORD_LENGTH} ký tự`);
  }
}

/** Trang người dùng: danh sách, tìm kiếm, chi tiết, liên quan (US-01, US-02, US-03, BR-21). */
export const catalogService = {
  async search(c: SearchCriteria): Promise<Page<ProductCard>> {
    validate(c);
    const filter: ProductFilter = { deletedAt: null };
    const and: ProductFilter[] = [];
    if (c.keyword !== null && c.keyword.trim() !== '') {
      const terms = searchTerms(c.keyword);
      if (terms.length === 0) return pageOf([], c.page, c.size, 0);
      and.push(...(await termConditions(terms)));
    }
    if (c.categoryIds.length) filter.categoryId = { $in: c.categoryIds };
    if (c.brandId !== null) filter.brandId = c.brandId;
    if (c.minPrice !== null || c.maxPrice !== null) {
      const range: Record<string, number> = {};
      if (c.minPrice !== null) range.$gte = c.minPrice;
      if (c.maxPrice !== null) range.$lte = c.maxPrice;
      filter.variantPrices = { $elemMatch: range };
    }
    if (c.minRating !== null) filter.ratingAverage = { $gte: c.minRating };
    if (and.length) filter.$and = and;
    const { rows, total } = await productRepository.page(
      filter,
      SORTS[c.sort],
      c.page * c.size,
      c.size
    );
    return pageOf(await toCards(rows), c.page, c.size, total);
  },

  /** Gợi ý khi tìm không thấy: khớp nhiều từ nhất trước, không có thì bán chạy (US-02). */
  async suggestions(keyword: string | null): Promise<ProductCard[]> {
    validateKeyword(keyword);
    const terms = searchTerms(keyword);
    let products: Product[] = [];
    if (terms.length) {
      const conditions = await termConditions(terms);
      products = await productRepository.aggregate<Product>([
        { $match: { ...FOR_SALE_IN_STOCK, $or: conditions } },
        {
          $addFields: {
            matched: {
              $add: conditions.map((cond) => ({ $cond: [toExpr(cond), 1, 0] })),
            },
          },
        },
        { $sort: { matched: -1, ...POPULAR_ORDER } },
        { $limit: SUGGESTION_LIMIT },
        { $project: { matched: 0 } },
      ]);
    }
    if (products.length === 0) products = await bestSellers([], {}, SUGGESTION_LIMIT);
    return toCards(products);
  },

  async getDetail(id: number) {
    const p = await getForSale(id);
    const [category, brand, variants] = await Promise.all([
      taxonomyRepository.findCategory(p.categoryId),
      p.brandId === null ? null : taxonomyRepository.findBrand(p.brandId),
      variantRepository.findByProduct(id),
    ]);
    return toDetail(p, category!, brand, variants);
  },

  async getCard(id: number): Promise<ProductCard> {
    return (await toCards([await getForSale(id)]))[0];
  },

  /** 4 sản phẩm liên quan: ml-service (content-based), lỗi thì theo quy tắc; lấp bằng bán chạy. */
  async related(id: number): Promise<RelatedProduct[]> {
    const product = await getForSale(id);
    const result: RelatedProduct[] = [];
    const chosen = new Set<number>([id]);
    const suggestions = await mlServiceClient.related(id, RELATED_LIMIT);
    if (suggestions) {
      await addSuggestions(result, chosen, suggestions);
    } else {
      const { categoryId, brandId } = product;
      if (brandId !== null) {
        await addTier(result, chosen, { categoryId, brandId }, SAME_CATEGORY_AND_BRAND, 'RULE');
        await addTier(
          result,
          chosen,
          { categoryId, brandId: { $ne: brandId } },
          SAME_CATEGORY,
          'RULE'
        );
        await addTier(
          result,
          chosen,
          { brandId, categoryId: { $ne: categoryId } },
          SAME_BRAND,
          'RULE'
        );
      } else {
        await addTier(result, chosen, { categoryId }, SAME_CATEGORY, 'RULE');
      }
    }
    await addTier(result, chosen, {}, BEST_SELLER, 'POPULAR');
    return result;
  },

  /** "Thường được mua cùng" các sản phẩm trong giỏ; không lấp bằng bán chạy. */
  async boughtTogether(productIds: number[]): Promise<RelatedProduct[]> {
    if (productIds.length === 0) throw new InvalidRequestError('Cần ít nhất 1 mã sản phẩm');
    const inCart = [...new Set(productIds)];
    if (inCart.length > MAX_CART_PRODUCTS) {
      throw new InvalidRequestError(`Tối đa ${MAX_CART_PRODUCTS} sản phẩm`);
    }
    const result: RelatedProduct[] = [];
    const chosen = new Set(inCart);
    const suggestions = await mlServiceClient.boughtTogether(inCart, RELATED_LIMIT);
    if (suggestions) {
      await addSuggestions(result, chosen, suggestions);
      return result;
    }
    const found = await orderQueries.boughtTogether(inCart, RELATED_LIMIT * 5);
    const cards = await availableCards(found);
    for (const pid of found) {
      const card = cards.get(pid);
      if (card && result.length < RELATED_LIMIT) {
        result.push({ product: card, reason: BOUGHT_TOGETHER, source: 'RULE' });
      }
    }
    return result;
  },
};

/** Đổi điều kiện tìm từ khóa (dạng find) thành biểu thức $expr cho $cond. */
function toExpr(cond: ProductFilter): object {
  const or = (cond.$or as ProductFilter[]).map((c) => {
    const [[field, value]] = Object.entries(c) as [string, { $regex: string; $in: number[] }][];
    if (field === 'searchName' || field === 'description') {
      return { $regexMatch: { input: `$${field}`, regex: value.$regex, options: 'i' } };
    }
    return { $in: [`$${field}`, value.$in] };
  });
  return { $or: or };
}

async function addSuggestions(
  result: RelatedProduct[],
  chosen: Set<number>,
  suggestions: MlSuggestion[]
): Promise<void> {
  const cards = await availableCards(suggestions.map((s) => s.productId));
  for (const s of suggestions) {
    const card = cards.get(s.productId);
    if (card && result.length < RELATED_LIMIT && !chosen.has(card.id)) {
      chosen.add(card.id);
      result.push({ product: card, reason: s.reason, source: s.source });
    }
  }
}

async function addTier(
  result: RelatedProduct[],
  chosen: Set<number>,
  filter: ProductFilter,
  reason: string,
  source: string
): Promise<void> {
  const missing = RELATED_LIMIT - result.length;
  if (missing <= 0) return;
  for (const card of await toCards(await bestSellers(chosen, filter, missing))) {
    chosen.add(card.id);
    result.push({ product: card, reason, source });
  }
}
