import { vnPayClient } from '../../clients/vnpay.client.js';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { type Page, pageOf } from '../../core/http/page.js';
import { now } from '../../core/time/clock.js';
import { addressRepository } from '../address/address.repository.js';
import { accountRepository } from '../auth/account.repository.js';
import { cartRepository } from '../cart/cart.repository.js';
import { cartService } from '../cart/cart.service.js';
import { productRepository, variantRepository } from '../catalog/catalog.repository.js';
import { refreshProductSummary, registerVariantUsage } from '../catalog/product.service.js';
import { loadVariantViews, type VariantView } from '../catalog/variant-view.js';
import { requestRecompute, STRONG_ACTION_DELAY_MS } from '../recompute/recompute.service.js';
import { money, voucherService, type VoucherCheck } from '../voucher/voucher.service.js';
import { voucherRepository } from '../voucher/voucher.repository.js';
import {
  awaitingPayment,
  customerCancellable,
  type OrderResponse,
  toOrderResponse,
  toOrderSummary,
} from './order.mapper.js';
import type { Order, OrderItem } from './order.model.js';
import { orderQueries } from './order.queries.js';
import { orderRepository } from './order.repository.js';
import type { PlaceOrderRequest } from './order.schemas.js';

/** Phí vận chuyển đồng giá (BR-35). */
export const SHIPPING_FEE = 30_000;
/** Tiền hàng từ mức này thì miễn phí vận chuyển (BR-35). */
export const FREE_SHIPPING_THRESHOLD = 500_000;
export const MAX_PAGE_SIZE = 50;

export const shippingFeeFor = (subtotal: number) =>
  subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;

// Biến thể đã nằm trong giỏ hoặc đơn thì không xóa được.
registerVariantUsage((id) => cartRepository.variantInAnyCart(id));
registerVariantUsage((id) => orderQueries.variantOrdered(id));

async function lockAccount(accountId: number): Promise<void> {
  if (!(await accountRepository.lock(accountId))) {
    throw new NotFoundError('Không tìm thấy tài khoản');
  }
}

const recompute = (accountId: number) =>
  requestRecompute(accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);

function displayName(v: VariantView): string {
  return v.label === null ? v.product.name : `${v.product.name} (${v.label})`;
}

/** Lý do dòng giỏ không đặt được (BR-09), null nếu đặt được. */
function problemOf(v: VariantView | undefined, quantity: number): string | null {
  if (!v) return 'Một sản phẩm không còn tồn tại';
  if (v.product.deletedAt) return `${displayName(v)} đã ngừng bán`;
  if (v.variant.stock === 0) return `${displayName(v)} đã hết hàng`;
  if (v.variant.stock < quantity) return `${displayName(v)} chỉ còn ${v.variant.stock} sản phẩm`;
  return null;
}

async function findOwn(accountId: number, orderId: number): Promise<Order> {
  const o = await orderRepository.findOwn(orderId, accountId);
  if (!o) throw new NotFoundError('Không tìm thấy đơn hàng');
  return o;
}

/** Cộng/trừ số đã bán và tính lại tồn kho tóm tắt của các sản phẩm trong đơn. */
async function applySold(items: OrderItem[], sign: 1 | -1): Promise<void> {
  const byProduct = new Map<number, number>();
  for (const i of items) byProduct.set(i.productId, (byProduct.get(i.productId) ?? 0) + i.quantity);
  for (const [productId, quantity] of byProduct) {
    await productRepository.addSold(productId, sign * quantity);
    await refreshProductSummary(productId);
  }
}

/** Đặt hàng, xem, hủy đơn của khách (US-08–US-11; BR-08–BR-16, BR-35). */
export const orderService = {
  /** Xem trước đơn: giỏ hiện tại, phí ship, mã giảm giá (mã sai không chặn, chỉ báo). */
  async preview(accountId: number, voucherCode: string | null) {
    const cart = await cartService.getCart(accountId);
    const subtotal = cart.subtotal;
    const shippingFee = cart.items.length === 0 ? 0 : shippingFeeFor(subtotal);
    const check: VoucherCheck | null =
      !voucherCode?.trim() || cart.items.length === 0
        ? null
        : await voucherService.check(accountId, voucherCode, subtotal);
    const discount = check?.discount ?? 0;
    return {
      items: cart.items,
      notices: cart.notices,
      subtotal,
      shippingFee,
      discount,
      total: subtotal + shippingFee - discount,
      voucherCode: check && !check.error ? check.voucher!.code : null,
      voucherError: check?.error ?? null,
      onlinePaymentAvailable: vnPayClient.configured(),
    };
  },

  /**
   * Đặt toàn bộ giỏ hàng. Trừ kho có điều kiện trong cùng giao dịch: thiếu hàng thì 409 cả đơn,
   * 2 đơn cùng mua biến thể cuối thì 1 đơn xung đột ghi, chạy lại và thấy hết hàng (BR-08).
   * idempotencyKey trùng trả đơn cũ (BR-10).
   */
  placeOrder(
    accountId: number,
    request: PlaceOrderRequest
  ): Promise<{ order: OrderResponse; created: boolean }> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const key = request.idempotencyKey.trim();
      const previous = await orderRepository.findByIdempotencyKey(key);
      if (previous) {
        if (previous.accountId !== accountId) {
          throw new ConflictError('Mã định danh lần đặt hàng đã được dùng, hãy tải lại trang');
        }
        return { order: toOrderResponse(previous), created: false };
      }
      if (request.paymentMethod === 'ONLINE' && !vnPayClient.configured()) {
        throw new InvalidRequestError('Cửa hàng chưa bật thanh toán online qua VNPay');
      }
      const address = await addressRepository.findOwn(request.addressId, accountId);
      if (!address) throw new NotFoundError('Không tìm thấy địa chỉ giao hàng');
      const lines = await cartRepository.findCartOf(accountId);
      if (lines.length === 0) throw new ConflictError('Giỏ hàng đang trống');
      const views = await loadVariantViews(lines.map((l) => l.variantId));
      const problems = lines
        .map((l) => problemOf(views.get(l.variantId), l.quantity))
        .filter((p): p is string => p !== null);
      if (problems.length) {
        throw new ConflictError(
          `Không đặt được đơn hàng: ${problems.join('; ')}. Hãy xem lại giỏ hàng.`
        );
      }
      const subtotal = lines.reduce(
        (s, l) => s + views.get(l.variantId)!.variant.price * l.quantity,
        0
      );
      const shippingFee = shippingFeeFor(subtotal);
      let voucher: VoucherCheck | null = null;
      if (request.voucherCode?.trim()) {
        // Kiểm tra lại lúc xác nhận: mã có thể vừa hết hạn, hết lượt hay bị tắt (BR-30).
        voucher = await voucherService.check(accountId, request.voucherCode, subtotal);
        if (voucher.error)
          throw new ConflictError(`${voucher.error}. Hãy bỏ mã hoặc nhập mã khác.`);
      }
      const discount = voucher?.discount ?? 0;
      const total = subtotal + shippingFee - discount;
      if (request.expectedTotal !== total) {
        throw new ConflictError(
          `Giá sản phẩm vừa thay đổi, tổng thanh toán mới là ${money(total)}đ. Hãy xem lại đơn hàng.`
        );
      }
      if (voucher && !(await voucherRepository.tryUse(voucher.voucher!._id))) {
        throw new ConflictError('Mã giảm giá vừa hết lượt dùng. Hãy bỏ mã hoặc nhập mã khác.');
      }
      // Trừ kho theo mã biến thể tăng dần (thứ tự cố định, giống bản MySQL).
      for (const line of [...lines].sort((a, b) => a.variantId - b.variantId)) {
        if (!(await variantRepository.decreaseStock(line.variantId, line.quantity))) {
          const v = views.get(line.variantId)!;
          throw new ConflictError(
            `Không đặt được đơn hàng: ${displayName(v)} không đủ hàng. Hãy xem lại giỏ hàng.`
          );
        }
      }
      const firstItemId = await orderRepository.newItemIds(lines.length);
      const items: OrderItem[] = lines.map((l, i) => {
        const v = views.get(l.variantId)!;
        return {
          _id: firstItemId + i,
          variantId: l.variantId,
          productId: v.product._id,
          productNameSnapshot: v.product.name,
          variantLabelSnapshot: v.label,
          unitPriceSnapshot: v.variant.price,
          quantity: l.quantity,
          lineTotal: v.variant.price * l.quantity,
        };
      });
      const at = now();
      const order = await orderRepository.insert({
        accountId,
        status: 'PENDING',
        paymentMethod: request.paymentMethod,
        paymentStatus: request.paymentMethod === 'ONLINE' ? 'PENDING' : null,
        paymentTxnRef: null,
        paymentTransactionNo: null,
        paidAt: null,
        idempotencyKey: key,
        addressId: address._id,
        recipientNameSnapshot: address.recipientName,
        phoneSnapshot: address.phone,
        addressDetailSnapshot: address.addressDetail,
        voucherId: voucher?.voucher?._id ?? null,
        voucherCode: voucher?.voucher?.code ?? null,
        discountAmount: discount,
        subtotalAmount: subtotal,
        shippingFee,
        totalAmount: total,
        items,
        refund: null,
        deliveredAt: null,
        createdAt: at,
        updatedAt: at,
      });
      await applySold(items, 1);
      await cartRepository.clear(accountId);
      recompute(accountId);
      return { order: toOrderResponse(order), created: true };
    });
  },

  async list(
    accountId: number,
    page: number,
    size: number
  ): Promise<Page<ReturnType<typeof toOrderSummary>>> {
    if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
      throw new InvalidRequestError(`Trang bắt đầu từ 0, mỗi trang từ 1 đến ${MAX_PAGE_SIZE} đơn`);
    }
    const { rows, total } = await orderRepository.page({ accountId }, page * size, size);
    return pageOf(rows.map(toOrderSummary), page, size, total);
  },

  async get(accountId: number, orderId: number): Promise<OrderResponse> {
    return toOrderResponse(await findOwn(accountId, orderId));
  },

  /** Khách tự hủy khi đơn chưa rời kho (BR-13), hoàn kho (BR-16). */
  cancel(accountId: number, orderId: number): Promise<OrderResponse> {
    return withTransaction(async () => {
      await lockAccount(accountId);
      const order = await findOwn(accountId, orderId);
      if (order.status === 'CANCELLED') return toOrderResponse(order);
      if (!customerCancellable(order.status)) {
        throw new ConflictError(
          'Đơn hàng đã rời kho nên không thể tự hủy qua hệ thống. Hãy liên hệ cửa hàng nếu cần hỗ trợ.'
        );
      }
      const cancelled = await this.cancelWithPayment(order);
      recompute(accountId);
      return toOrderResponse(cancelled);
    });
  },

  /**
   * Mọi đường hủy đơn đi qua đây (khách, admin, tự hủy quá hạn): hoàn kho, đơn chờ thanh toán thì
   * đánh dấu thất bại, đơn đã thanh toán thì tạo hoàn tiền (BR-28), trả lượt mã (BR-33). Gọi trong
   * giao dịch đã khóa tài khoản.
   */
  async cancelWithPayment(order: Order): Promise<Order> {
    for (const item of [...order.items].sort((a, b) => a.variantId - b.variantId)) {
      await variantRepository.increaseStock(item.variantId, item.quantity);
    }
    await applySold(order.items, -1);
    const at = now();
    const fields: Record<string, unknown> = { status: 'CANCELLED', updatedAt: at };
    if (awaitingPayment(order)) fields.paymentStatus = 'FAILED';
    if (order.paymentStatus === 'PAID' && !order.refund) {
      fields.refund = await newRefund(order, at);
    }
    if (order.voucherId !== null) await voucherRepository.release(order.voucherId);
    return (await orderRepository.update(order._id, fields))!;
  },
};

/** Lần hoàn tiền mới (đang xử lý) cho đơn đã thanh toán. */
export async function newRefund(order: Order, at: Date) {
  return {
    _id: await orderRepository.newRefundId(),
    status: 'PROCESSING' as const,
    amount: order.totalAmount,
    idempotencyKey: `refund-order-${order._id}`,
    retryCount: 0,
    initiatedAt: at,
    completedAt: null,
    failureReason: null,
  };
}
