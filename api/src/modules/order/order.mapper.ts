import { toLocalDateTime } from '../../core/time/vn.js';
import type { Account } from '../auth/account.model.js';
import { type Order, PAYMENT_TIMEOUT_MS, type OrderStatus } from './order.model.js';

/** Khách còn tự hủy được không (BR-13). */
export const customerCancellable = (s: OrderStatus) => s === 'PENDING' || s === 'PROCESSING';
/** Admin còn hủy được không (kể cả đang giao, BR-13). */
export const adminCancellable = (s: OrderStatus) =>
  s === 'PENDING' || s === 'PROCESSING' || s === 'SHIPPING';

/** Trạng thái kế tiếp (BR-12), null nếu đã kết thúc. */
export function nextStatus(s: OrderStatus): OrderStatus | null {
  switch (s) {
    case 'PENDING':
      return 'PROCESSING';
    case 'PROCESSING':
      return 'SHIPPING';
    case 'SHIPPING':
      return 'DELIVERED';
    default:
      return null;
  }
}

/** Đơn ONLINE còn chờ khách thanh toán. */
export const awaitingPayment = (o: Order) =>
  o.paymentMethod === 'ONLINE' && o.paymentStatus === 'PENDING' && o.status !== 'CANCELLED';

/** COD, hoặc ONLINE đã thanh toán: cửa hàng xử lý tiếp được (US-17). */
export const paymentSettled = (o: Order) => o.paymentMethod === 'COD' || o.paymentStatus === 'PAID';

/** Hạn thanh toán của đơn ONLINE (BR-34). */
export const paymentDeadline = (o: Order) => new Date(o.createdAt.getTime() + PAYMENT_TIMEOUT_MS);

export function toOrderResponse(o: Order) {
  return {
    id: o._id,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    recipientName: o.recipientNameSnapshot,
    phone: o.phoneSnapshot,
    addressDetail: o.addressDetailSnapshot,
    items: o.items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      productName: i.productNameSnapshot,
      variantLabel: i.variantLabelSnapshot,
      unitPrice: i.unitPriceSnapshot,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    subtotal: o.subtotalAmount,
    shippingFee: o.shippingFee,
    discount: o.discountAmount,
    voucherCode: o.voucherCode,
    total: o.totalAmount,
    cancellable: customerCancellable(o.status),
    createdAt: toLocalDateTime(o.createdAt),
    updatedAt: toLocalDateTime(o.updatedAt),
    paymentDeadline: awaitingPayment(o) ? toLocalDateTime(paymentDeadline(o)) : null,
    paidAt: toLocalDateTime(o.paidAt),
    refund: o.refund
      ? {
          status: o.refund.status,
          amount: o.refund.amount,
          initiatedAt: toLocalDateTime(o.refund.initiatedAt),
          completedAt: toLocalDateTime(o.refund.completedAt),
          failureReason: o.refund.failureReason,
        }
      : null,
  };
}
export type OrderResponse = ReturnType<typeof toOrderResponse>;

const totalQuantity = (o: Order) => o.items.reduce((s, i) => s + i.quantity, 0);

export function toOrderSummary(o: Order) {
  return {
    id: o._id,
    status: o.status,
    paymentMethod: o.paymentMethod,
    firstProductName: o.items[0]?.productNameSnapshot ?? null,
    itemCount: o.items.length,
    totalQuantity: totalQuantity(o),
    total: o.totalAmount,
    createdAt: toLocalDateTime(o.createdAt),
  };
}

export function toAdminOrderResponse(o: Order, account: Account | null) {
  return {
    order: toOrderResponse(o),
    customerId: o.accountId,
    customerName: account?.fullName ?? null,
    customerEmail: account?.email ?? null,
    nextStatus: paymentSettled(o) ? nextStatus(o.status) : null,
    adminCancellable: adminCancellable(o.status),
  };
}

export function toAdminOrderSummary(o: Order, account: Account | null) {
  return {
    id: o._id,
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    customerName: account?.fullName ?? null,
    customerEmail: account?.email ?? null,
    recipientName: o.recipientNameSnapshot,
    phone: o.phoneSnapshot,
    totalQuantity: totalQuantity(o),
    total: o.totalAmount,
    createdAt: toLocalDateTime(o.createdAt),
    refundStatus: o.refund?.status ?? null,
  };
}
