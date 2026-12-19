import { vnPayClient, vnpayTime } from '../../clients/vnpay.client.js';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { logger } from '../../core/logger.js';
import { now } from '../../core/time/clock.js';
import { toLocalDateTime } from '../../core/time/vn.js';
import { accountRepository } from '../auth/account.repository.js';
import { awaitingPayment, paymentDeadline } from '../order/order.mapper.js';
import { PAYMENT_TIMEOUT_MS } from '../order/order.model.js';
import { orderRepository } from '../order/order.repository.js';
import { newRefund, orderService } from '../order/order.service.js';
import { requestRecompute, STRONG_ACTION_DELAY_MS } from '../recompute/recompute.service.js';

/** Thời hạn 1 đường dẫn thanh toán. */
export const LINK_TTL_MS = 15 * 60_000;
const CREATE_DATE_LENGTH = 14;

export type CallbackOutcome =
  | 'PAID'
  | 'ALREADY_CONFIRMED'
  | 'PAID_AFTER_CANCEL'
  | 'PAYMENT_FAILED'
  | 'INVALID_SIGNATURE'
  | 'ORDER_NOT_FOUND'
  | 'INVALID_AMOUNT';

export interface CallbackResult {
  outcome: CallbackOutcome;
  orderId: number | null;
}

/** 14 chữ số cuối của vnp_TxnRef là thời điểm tạo link (vnp_TransactionDate khi hoàn tiền). */
export const createDateOf = (txnRef: string) => txnRef.slice(-CREATE_DATE_LENGTH);

function orderIdOf(txnRef: string | undefined): number | null {
  if (
    !txnRef ||
    txnRef.length <= CREATE_DATE_LENGTH ||
    txnRef.length > CREATE_DATE_LENGTH + 15 ||
    !/^\d+$/.test(txnRef)
  ) {
    return null;
  }
  return Number(txnRef.slice(0, -CREATE_DATE_LENGTH));
}

/** Thanh toán VNPay (US-10; BR-28, BR-34). */
export const paymentService = {
  /** Link thanh toán hết hạn sau 15 phút hoặc đúng hạn đơn, lấy cái sớm hơn. */
  async createPaymentUrl(accountId: number, orderId: number, ipAddress: string) {
    if (!vnPayClient.configured()) {
      throw new InvalidRequestError('Cửa hàng chưa bật thanh toán online qua VNPay');
    }
    const order = await orderRepository.findOwn(orderId, accountId);
    if (!order) throw new NotFoundError('Không tìm thấy đơn hàng');
    if (!awaitingPayment(order)) throw new ConflictError('Đơn hàng không còn chờ thanh toán');
    const at = now();
    const deadline = paymentDeadline(order);
    if (at >= deadline) throw new ConflictError('Đơn hàng đã quá hạn thanh toán và sẽ tự hủy');
    let expiresAt = new Date(at.getTime() + LINK_TTL_MS);
    if (expiresAt > deadline) expiresAt = deadline;
    const txnRef = `${order._id}${vnpayTime(at)}`;
    const paymentUrl = vnPayClient.paymentUrl({
      txnRef,
      amount: order.totalAmount,
      orderInfo: `Thanh toan don hang ${order._id}`,
      ipAddress,
      createdAt: at,
      expiresAt,
    });
    return { paymentUrl, expiresAt: toLocalDateTime(expiresAt) };
  },

  /** Xử lý dữ liệu VNPay gửi về (trang trả về và IPN); chạy lại nhiều lần vẫn đúng. */
  async handleCallback(params: Record<string, string>): Promise<CallbackResult> {
    if (!vnPayClient.verify(params)) return { outcome: 'INVALID_SIGNATURE', orderId: null };
    const orderId = orderIdOf(params.vnp_TxnRef);
    if (orderId === null) return { outcome: 'ORDER_NOT_FOUND', orderId: null };
    return withTransaction(async () => {
      const found = await orderRepository.findById(orderId);
      if (!found) return { outcome: 'ORDER_NOT_FOUND' as const, orderId: null };
      await accountRepository.lock(found.accountId);
      const order = (await orderRepository.findById(orderId))!;
      if (String(order.totalAmount * 100) !== params.vnp_Amount) {
        return { outcome: 'INVALID_AMOUNT' as const, orderId };
      }
      if (order.paymentStatus === 'PAID') return { outcome: 'ALREADY_CONFIRMED' as const, orderId };
      const paid = params.vnp_ResponseCode === '00' && params.vnp_TransactionStatus === '00';
      // Khách hủy hoặc lỗi: đơn vẫn chờ thanh toán đến hạn (BR-34), khách thử lại được.
      if (!paid) return { outcome: 'PAYMENT_FAILED' as const, orderId };
      const at = now();
      const fields: Record<string, unknown> = {
        paymentStatus: 'PAID',
        paymentTxnRef: params.vnp_TxnRef,
        paymentTransactionNo: params.vnp_TransactionNo ?? null,
        paidAt: at,
        updatedAt: at,
      };
      if (order.status === 'CANCELLED') {
        logger.warn(
          `Đơn ${orderId} đã hủy nhưng VNPay báo thanh toán thành công, khởi tạo hoàn tiền`
        );
        if (!order.refund) fields.refund = await newRefund(order, at);
        await orderRepository.update(orderId, fields);
        return { outcome: 'PAID_AFTER_CANCEL' as const, orderId };
      }
      await orderRepository.update(orderId, fields);
      return { outcome: 'PAID' as const, orderId };
    });
  },

  /** Hủy đơn ONLINE chưa thanh toán quá 30 phút (BR-34). */
  async cancelExpiredOnlineOrders(): Promise<number> {
    const cutoff = new Date(now().getTime() - PAYMENT_TIMEOUT_MS);
    let cancelled = 0;
    for (const id of await orderRepository.idsAwaitingPaymentBefore(cutoff)) {
      const done = await withTransaction(async () => {
        const found = await orderRepository.findById(id);
        if (!found) return false;
        await accountRepository.lock(found.accountId);
        const order = (await orderRepository.findById(id))!;
        if (!awaitingPayment(order) || order.createdAt > cutoff) return false;
        await orderService.cancelWithPayment(order);
        requestRecompute(order.accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);
        return true;
      });
      if (done) cancelled++;
    }
    if (cancelled > 0) logger.info(`Đã hủy ${cancelled} đơn ONLINE quá hạn thanh toán`);
    return cancelled;
  },
};
