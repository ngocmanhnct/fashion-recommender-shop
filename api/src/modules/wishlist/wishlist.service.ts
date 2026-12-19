import { nextId } from '../../core/db/counters.js';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, NotFoundError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { toLocalDateTime } from '../../core/time/vn.js';
import { accountRepository } from '../auth/account.repository.js';
import { productRepository } from '../catalog/catalog.repository.js';
import { toCards } from '../catalog/catalog.service.js';
import { requestRecompute, STRONG_ACTION_DELAY_MS } from '../recompute/recompute.service.js';
import { type WishlistItem, WishlistItemModel } from './wishlist.model.js';

export const MAX_ITEMS = 100;

async function lockAccount(accountId: number) {
  if (!(await accountRepository.lock(accountId)))
    throw new NotFoundError('Không tìm thấy tài khoản');
}

/** Mã các sản phẩm còn bán trong danh sách, tăng dần. */
async function productIds(accountId: number): Promise<number[]> {
  const rows = await WishlistItemModel.find({ accountId }, { productId: 1 }).lean().exec();
  const products = await productRepository.findByIds(rows.map((r) => r.productId));
  return products
    .filter((p) => !p.deletedAt)
    .map((p) => p._id)
    .sort((a, b) => a - b);
}

/** Danh sách yêu thích (US-14). */
export const wishlistService = {
  /** Sản phẩm còn bán, thêm gần đây trước. */
  async list(accountId: number) {
    const rows = await WishlistItemModel.find({ accountId })
      .sort({ createdAt: -1, _id: -1 })
      .lean<WishlistItem[]>()
      .exec();
    const products = new Map(
      (await productRepository.findByIds(rows.map((r) => r.productId)))
        .filter((p) => !p.deletedAt)
        .map((p) => [p._id, p])
    );
    const kept = rows.filter((r) => products.has(r.productId));
    const cards = await toCards(kept.map((r) => products.get(r.productId)!));
    return kept.map((r, i) => ({ product: cards[i], addedAt: toLocalDateTime(r.createdAt) }));
  },

  productIds,

  add(accountId: number, productId: number) {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const product = await productRepository.findById(productId);
      if (!product || product.deletedAt) throw new NotFoundError('Không tìm thấy sản phẩm');
      if (!(await WishlistItemModel.exists({ accountId, productId }))) {
        if ((await WishlistItemModel.countDocuments({ accountId })) >= MAX_ITEMS) {
          throw new ConflictError(
            `Danh sách yêu thích đã đủ ${MAX_ITEMS} sản phẩm, hãy bỏ bớt trước khi thêm`
          );
        }
        await WishlistItemModel.create({
          _id: await nextId('wishlist_item'),
          accountId,
          productId,
          createdAt: now(),
        });
        requestRecompute(accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);
      }
      return productIds(accountId);
    });
  },

  remove(accountId: number, productId: number) {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const { deletedCount } = await WishlistItemModel.deleteOne({ accountId, productId });
      if (deletedCount > 0) requestRecompute(accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);
      return productIds(accountId);
    });
  },
};
