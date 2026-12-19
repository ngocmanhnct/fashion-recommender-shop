import { z } from 'zod';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { pageOf } from '../../core/http/page.js';
import { nfc } from '../../core/text/normalize.js';
import { now } from '../../core/time/clock.js';
import { toLocalDateTime } from '../../core/time/vn.js';
import { accountRepository } from '../auth/account.repository.js';
import type { Product } from '../catalog/catalog.model.js';
import { productRepository, taxonomyRepository } from '../catalog/catalog.repository.js';
import type { Review } from './review.model.js';
import { reviewRepository } from './review.repository.js';

export const MAX_PAGE_SIZE = 20;
export const MAX_PENDING = 20;
const STARS = 5;
const ANONYMOUS = 'Khách hàng';

export const reviewSchema = z.object({
  rating: z
    .number({ error: 'Hãy chọn số sao' })
    .int({ message: 'Số sao từ 1 đến 5' })
    .min(1, { message: 'Số sao từ 1 đến 5' })
    .max(5, { message: 'Số sao từ 1 đến 5' }),
  comment: z.string().max(1000, { message: 'Nhận xét tối đa 1.000 ký tự' }).nullish(),
});
export type ReviewRequest = z.infer<typeof reviewSchema>;

/** Chữ cuối của họ tên (tên gọi), vd "Đoàn Ngọc Mạnh" thành "Mạnh". */
export function displayName(fullName: string | null | undefined): string {
  if (!fullName || !fullName.trim()) return ANONYMOUS;
  return fullName.trim().split(/\s+/).at(-1)!;
}

function toReviewResponse(r: Review, fullName: string | null | undefined) {
  return {
    id: r._id,
    reviewerName: displayName(fullName),
    rating: r.rating,
    comment: r.comment,
    variantLabel: r.variantLabel,
    createdAt: toLocalDateTime(r.createdAt),
    updatedAt: toLocalDateTime(r.updatedAt),
  };
}

async function activeProduct(productId: number): Promise<Product> {
  const p = await productRepository.findById(productId);
  if (!p || p.deletedAt) throw new NotFoundError('Không tìm thấy sản phẩm');
  return p;
}

/** Tính lại điểm đánh giá lưu sẵn trên sản phẩm. */
async function refreshRating(productId: number): Promise<void> {
  const counts = await reviewRepository.countByRating(productId);
  let count = 0;
  let sum = 0;
  for (const [star, n] of counts) {
    count += n;
    sum += star * n;
  }
  await productRepository.setRating(productId, count, sum);
}

/** Đánh giá sản phẩm (US-15; BR-17, BR-18). */
export const reviewService = {
  async reviews(productId: number, page: number, size: number) {
    if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
      throw new InvalidRequestError(`Số trang từ 0, mỗi trang từ 1 đến ${MAX_PAGE_SIZE} đánh giá`);
    }
    await activeProduct(productId);
    const counts = await reviewRepository.countByRating(productId);
    const starCounts = Array.from({ length: STARS }, (_, i) => counts.get(i + 1) ?? 0);
    const reviewCount = starCounts.reduce((s, n) => s + n, 0);
    const sum = starCounts.reduce((s, n, i) => s + n * (i + 1), 0);
    const ratingAverage = reviewCount === 0 ? null : Math.round((sum * 10) / reviewCount) / 10;
    const { rows, total } = await reviewRepository.page(productId, page * size, size);
    const accounts = new Map(
      (await accountRepository.findByIds(rows.map((r) => r.accountId))).map((a) => [a._id, a])
    );
    const reviews = pageOf(
      rows.map((r) => toReviewResponse(r, accounts.get(r.accountId)?.fullName)),
      page,
      size,
      total
    );
    return { ratingAverage, reviewCount, starCounts, reviews };
  },

  async myReview(accountId: number, productId: number) {
    await activeProduct(productId);
    const canReview = (await reviewRepository.deliveredItemsOf(accountId, productId)).length > 0;
    const review = await reviewRepository.findOwn(accountId, productId);
    const account = review ? await accountRepository.findById(accountId) : null;
    return { canReview, review: review ? toReviewResponse(review, account?.fullName) : null };
  },

  /** Sản phẩm đã nhận chưa đánh giá: mỗi sản phẩm 1 lần theo đơn mới nhất, bỏ hàng ngừng bán. */
  async pending(accountId: number) {
    const reviewed = await reviewRepository.reviewedProductIds(accountId);
    const latest = new Map<
      number,
      Awaited<ReturnType<typeof reviewRepository.allDeliveredItems>>[number]
    >();
    for (const d of await reviewRepository.allDeliveredItems(accountId)) {
      if (!reviewed.has(d.item.productId) && !latest.has(d.item.productId)) {
        latest.set(d.item.productId, d);
      }
    }
    const products = new Map(
      (await productRepository.findByIds([...latest.keys()]))
        .filter((p) => !p.deletedAt)
        .map((p) => [p._id, p])
    );
    const kept = [...latest.values()].filter((d) => products.has(d.item.productId));
    const categories = await taxonomyRepository.categoriesByIds(
      [...products.values()].map((p) => p.categoryId)
    );
    const items = kept.slice(0, MAX_PENDING).map(({ order, item }) => {
      const product = products.get(item.productId)!;
      return {
        productId: product._id,
        productName: product.name,
        categoryName: categories.get(product.categoryId)?.name ?? null,
        variantLabel: item.variantLabelSnapshot,
        orderId: order._id,
        orderedAt: toLocalDateTime(order.createdAt),
      };
    });
    return { total: kept.length, items };
  },

  /** Đánh giá hoặc sửa đánh giá; gắn với dòng đơn Đã giao mới nhất. */
  save(accountId: number, productId: number, request: ReviewRequest) {
    const comment = request.comment ? nfc(request.comment.trim()) : null;
    const saved = comment ? comment : null;
    return withTransaction(async () => {
      const account = (await accountRepository.lock(accountId))
        ? await accountRepository.findById(accountId)
        : null;
      if (!account) throw new NotFoundError('Không tìm thấy tài khoản');
      await activeProduct(productId);
      const delivered = await reviewRepository.deliveredItemsOf(accountId, productId);
      if (delivered.length === 0) {
        throw new ConflictError('Chỉ đánh giá được sản phẩm thuộc đơn hàng đã giao cho bạn');
      }
      const { order, item } = delivered[0];
      const at = now();
      const fields = {
        orderId: order._id,
        orderItemId: item._id,
        variantLabel: item.variantLabelSnapshot,
        rating: request.rating,
        comment: saved,
        updatedAt: at,
      };
      const existing = await reviewRepository.findOwn(accountId, productId);
      const review = existing
        ? (await reviewRepository.update(existing._id, fields))!
        : await reviewRepository.create({ accountId, productId, createdAt: at, ...fields });
      await refreshRating(productId);
      return toReviewResponse(review, account.fullName);
    });
  },
};
