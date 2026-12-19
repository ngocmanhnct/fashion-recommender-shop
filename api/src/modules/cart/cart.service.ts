import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, NotFoundError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { activityRepository } from '../activity/activity.repository.js';
import { accountRepository } from '../auth/account.repository.js';
import { loadVariantViews, type VariantView } from '../catalog/variant-view.js';
import { requestRecompute, STRONG_ACTION_DELAY_MS } from '../recompute/recompute.service.js';
import type { CartItem } from './cart.model.js';
import { cartRepository } from './cart.repository.js';
import { type CartItemRequest, MAX_LINES, MAX_QUANTITY } from './cart.schemas.js';

export type CartNoticeType =
  'REMOVED_UNAVAILABLE' | 'REMOVED_OUT_OF_STOCK' | 'QUANTITY_REDUCED' | 'NOT_MERGED_CART_FULL';

export interface CartNotice {
  variantId: number;
  productName: string | null;
  variantLabel: string | null;
  type: CartNoticeType;
  message: string;
}

export interface CartItemResponse {
  variantId: number;
  productId: number;
  productName: string;
  variantLabel: string | null;
  thumbnailUrl: string | null;
  categoryName: string;
  unitPrice: number;
  quantity: number;
  stock: number;
  lineTotal: number;
}

export interface CartResponse {
  items: CartItemResponse[];
  notices: CartNotice[];
  totalQuantity: number;
  subtotal: number;
}

const maxQuantityOf = (v: VariantView) => Math.min(v.variant.stock, MAX_QUANTITY);

function unavailableNotice(variantId: number, v: VariantView | undefined): CartNotice | null {
  if (!v) {
    return {
      variantId,
      productName: null,
      variantLabel: null,
      type: 'REMOVED_UNAVAILABLE',
      message: 'Một sản phẩm không còn tồn tại nên đã được xóa khỏi giỏ hàng',
    };
  }
  if (v.product.deletedAt) {
    return {
      variantId,
      productName: v.product.name,
      variantLabel: v.label,
      type: 'REMOVED_UNAVAILABLE',
      message: 'Sản phẩm đã ngừng bán nên đã được xóa khỏi giỏ hàng',
    };
  }
  if (v.variant.stock === 0) {
    return {
      variantId,
      productName: v.product.name,
      variantLabel: v.label,
      type: 'REMOVED_OUT_OF_STOCK',
      message: 'Sản phẩm đã hết hàng nên đã được xóa khỏi giỏ hàng',
    };
  }
  return null;
}

function reducedNotice(v: VariantView, from: number, to: number): CartNotice {
  const stock = v.variant.stock;
  const reason =
    stock < from && stock <= MAX_QUANTITY
      ? `Chỉ còn ${stock} sản phẩm`
      : `Mỗi phân loại mua tối đa ${MAX_QUANTITY} sản phẩm`;
  return {
    variantId: v.variant._id,
    productName: v.product.name,
    variantLabel: v.label,
    type: 'QUANTITY_REDUCED',
    message: `${reason} nên số lượng đã giảm từ ${from} xuống ${to}`,
  };
}

function toResponse(v: VariantView, quantity: number): CartItemResponse {
  const price = v.variant.price;
  return {
    variantId: v.variant._id,
    productId: v.product._id,
    productName: v.product.name,
    variantLabel: v.label,
    thumbnailUrl: v.product.imageUrls[0] ?? null,
    categoryName: v.categoryName,
    unitPrice: price,
    quantity,
    stock: v.variant.stock,
    lineTotal: price * quantity,
  };
}

function toCart(items: CartItemResponse[], notices: CartNotice[]): CartResponse {
  return {
    items,
    notices,
    totalQuantity: items.reduce((s, i) => s + i.quantity, 0),
    subtotal: items.reduce((s, i) => s + i.lineTotal, 0),
  };
}

function sumByVariant(lines: CartItemRequest[]): Map<number, number> {
  const wanted = new Map<number, number>();
  for (const l of lines) wanted.set(l.variantId, (wanted.get(l.variantId) ?? 0) + l.quantity);
  return wanted;
}

async function lockAccount(accountId: number): Promise<void> {
  if (!(await accountRepository.lock(accountId))) {
    throw new NotFoundError('Không tìm thấy tài khoản');
  }
}

const recompute = (accountId: number) =>
  requestRecompute(accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);

/**
 * Giỏ hiện tại; tự loại dòng ngừng bán/hết hàng và giảm dòng nhiều hơn tồn kho (BR-11), nên đọc
 * giỏ cũng ghi.
 */
async function currentCart(accountId: number, notices: CartNotice[]): Promise<CartResponse> {
  const lines = await cartRepository.findCartOf(accountId);
  const views = await loadVariantViews(lines.map((l) => l.variantId));
  const items: CartItemResponse[] = [];
  let changed = false;
  const at = now();
  for (const line of lines) {
    const v = views.get(line.variantId);
    const unavailable = unavailableNotice(line.variantId, v);
    if (unavailable) {
      await cartRepository.delete(line._id);
      notices.push(unavailable);
      changed = true;
      continue;
    }
    const max = maxQuantityOf(v!);
    let quantity = line.quantity;
    if (quantity > max) {
      notices.push(reducedNotice(v!, quantity, max));
      await cartRepository.setQuantity(line._id, max, at);
      quantity = max;
      changed = true;
    }
    items.push(toResponse(v!, quantity));
  }
  if (changed) recompute(accountId);
  return toCart(items, notices);
}

const findLine = (lines: CartItem[], variantId: number) =>
  lines.find((l) => l.variantId === variantId);

/** Giỏ hàng (US-06, US-07; BR-07, BR-08, BR-11). */
export const cartService = {
  getCart(accountId: number): Promise<CartResponse> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      return currentCart(accountId, []);
    });
  },

  addItem(accountId: number, request: CartItemRequest): Promise<CartResponse> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const v = (await loadVariantViews([request.variantId])).get(request.variantId);
      if (!v) throw new NotFoundError('Không tìm thấy phân loại sản phẩm');
      if (v.product.deletedAt) throw new NotFoundError('Sản phẩm đã ngừng bán');
      const stock = v.variant.stock;
      if (stock === 0) throw new ConflictError('Phân loại này đã hết hàng');
      const lines = await cartRepository.findCartOf(accountId);
      const existing = findLine(lines, request.variantId);
      const inCart = existing?.quantity ?? 0;
      const total = inCart + request.quantity;
      if (total > MAX_QUANTITY) {
        throw new ConflictError(
          `Mỗi phân loại mua tối đa ${MAX_QUANTITY} sản phẩm, giỏ hàng đã có ${inCart}`
        );
      }
      if (total > stock) {
        throw new ConflictError(
          inCart === 0
            ? `Chỉ còn ${stock} sản phẩm`
            : `Chỉ còn ${stock} sản phẩm, giỏ hàng đã có ${inCart}`
        );
      }
      const at = now();
      if (existing) {
        await cartRepository.setQuantity(existing._id, total, at);
      } else {
        if (lines.length >= MAX_LINES) {
          throw new ConflictError(
            `Giỏ hàng tối đa ${MAX_LINES} sản phẩm khác nhau, hãy xóa bớt trước khi thêm`
          );
        }
        await cartRepository.insert(accountId, request.variantId, request.quantity, at);
      }
      await activityRepository.insertEvent(accountId, v.product._id, 'ADD_TO_CART', at);
      recompute(accountId);
      return currentCart(accountId, []);
    });
  },

  updateQuantity(accountId: number, variantId: number, quantity: number): Promise<CartResponse> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const line = findLine(await cartRepository.findCartOf(accountId), variantId);
      if (!line) throw new NotFoundError('Sản phẩm không có trong giỏ hàng');
      const v = (await loadVariantViews([variantId])).get(variantId);
      // Ngừng bán hoặc hết hàng: để bước đọc giỏ loại dòng này kèm thông báo (BR-11).
      if (v && !v.product.deletedAt && v.variant.stock > 0) {
        if (quantity > v.variant.stock) {
          throw new ConflictError(`Chỉ còn ${v.variant.stock} sản phẩm`);
        }
        if (quantity !== line.quantity) {
          await cartRepository.setQuantity(line._id, quantity, now());
          recompute(accountId);
        }
      }
      return currentCart(accountId, []);
    });
  },

  removeItem(accountId: number, variantId: number): Promise<CartResponse> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const line = findLine(await cartRepository.findCartOf(accountId), variantId);
      if (line) {
        await cartRepository.delete(line._id);
        recompute(accountId);
      }
      return currentCart(accountId, []);
    });
  },

  /** Gộp giỏ của trình duyệt vào giỏ tài khoản ngay sau khi đăng nhập (BR-07). */
  merge(accountId: number, lines: CartItemRequest[]): Promise<CartResponse> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const wanted = sumByVariant(lines);
      const views = await loadVariantViews([...wanted.keys()]);
      const items = await cartRepository.findCartOf(accountId);
      let lineCount = items.length;
      const notices: CartNotice[] = [];
      const at = now();
      let changed = false;
      for (const [variantId, quantity] of wanted) {
        const v = views.get(variantId);
        const unavailable = unavailableNotice(variantId, v);
        if (unavailable) {
          notices.push(unavailable);
          continue;
        }
        const existing = findLine(items, variantId);
        const inCart = existing?.quantity ?? 0;
        const wantedTotal = inCart + quantity;
        const total = Math.min(wantedTotal, maxQuantityOf(v!));
        if (total < wantedTotal) notices.push(reducedNotice(v!, wantedTotal, total));
        if (existing) {
          if (total !== inCart) {
            await cartRepository.setQuantity(existing._id, total, at);
            changed = true;
          }
        } else if (lineCount >= MAX_LINES) {
          notices.push({
            variantId,
            productName: v!.product.name,
            variantLabel: v!.label,
            type: 'NOT_MERGED_CART_FULL',
            message: `Giỏ hàng đã đủ ${MAX_LINES} sản phẩm khác nhau nên chưa thêm được sản phẩm này`,
          });
        } else {
          await cartRepository.insert(accountId, variantId, total, at);
          lineCount++;
          changed = true;
        }
      }
      if (changed) recompute(accountId);
      return currentCart(accountId, notices);
    });
  },

  /** Xem giỏ của khách chưa đăng nhập (lưu ở trình duyệt), không ghi gì. */
  async preview(lines: CartItemRequest[]): Promise<CartResponse> {
    const wanted = sumByVariant(lines);
    const views = await loadVariantViews([...wanted.keys()]);
    const items: CartItemResponse[] = [];
    const notices: CartNotice[] = [];
    for (const [variantId, quantity] of wanted) {
      const v = views.get(variantId);
      const unavailable = unavailableNotice(variantId, v);
      if (unavailable) {
        notices.push(unavailable);
        continue;
      }
      const q = Math.min(quantity, maxQuantityOf(v!));
      if (q < quantity) notices.push(reducedNotice(v!, quantity, q));
      items.push(toResponse(v!, q));
    }
    return toCart(items, notices);
  },
};
