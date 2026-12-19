import { vnPayClient } from '../../clients/vnpay.client.js';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, NotFoundError } from '../../core/http/errors.js';
import { logger } from '../../core/logger.js';
import { now } from '../../core/time/clock.js';
import { orderRepository } from '../order/order.repository.js';
import { createDateOf } from './payment.service.js';

/** Số lần gọi VNPay tối đa trước khi chuyển Hoàn tiền thất bại. */
export const MAX_REFUND_ATTEMPTS = 3;

/** Hoàn tiền đơn đã thanh toán online rồi bị hủy (BR-28). */
export const refundService = {
  /** Gọi VNPay cho tối đa 20 lần hoàn tiền đang xử lý; mỗi lần 1 giao dịch ghi kết quả. */
  async processPending(): Promise<number> {
    const ids = await orderRepository.idsWithRefundProcessing(20);
    for (const id of ids) {
      const order = await orderRepository.findById(id);
      if (!order?.refund || order.refund.status !== 'PROCESSING' || !order.paymentTxnRef) continue;
      const result = await vnPayClient.refund({
        txnRef: order.paymentTxnRef,
        transactionNo: order.paymentTransactionNo ?? '',
        transactionDate: createDateOf(order.paymentTxnRef),
        amount: order.refund.amount,
        orderInfo: `Hoan tien don hang ${order._id}`,
        ipAddress: '127.0.0.1',
        createdAt: now(),
      });
      await withTransaction(async () => {
        const current = await orderRepository.findById(id);
        const refund = current?.refund;
        if (!refund || refund.status !== 'PROCESSING') return;
        if (result.succeeded) {
          await orderRepository.update(id, {
            'refund.status': 'COMPLETED',
            'refund.completedAt': now(),
          });
          logger.info(`Đã hoàn tiền đơn ${id}`);
        } else {
          const retryCount = refund.retryCount + 1;
          const reason = (result.failureReason ?? '').slice(0, 500);
          await orderRepository.update(id, {
            'refund.retryCount': retryCount,
            'refund.failureReason': reason,
            'refund.status': retryCount >= MAX_REFUND_ATTEMPTS ? 'FAILED' : 'PROCESSING',
          });
          logger.warn(`Hoàn tiền đơn ${id} thất bại lần ${retryCount}: ${reason}`);
        }
      });
    }
    return ids.length;
  },

  /** Admin đã tự hoàn tiền (chuyển khoản tay) cho lần hoàn tiền đã thất bại. */
  async completeManually(orderId: number): Promise<void> {
    const order = await orderRepository.findById(orderId);
    if (!order) throw new NotFoundError('Không tìm thấy đơn hàng');
    if (!order.refund) throw new NotFoundError('Đơn này không có lần hoàn tiền nào');
    if (order.refund.status !== 'FAILED') {
      throw new ConflictError('Chỉ xác nhận thủ công được lần hoàn tiền đã thất bại');
    }
    await orderRepository.update(orderId, {
      'refund.status': 'COMPLETED',
      'refund.completedAt': now(),
      'refund.failureReason': 'Quản trị viên xác nhận đã hoàn tiền thủ công',
    });
  },
};
