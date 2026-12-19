import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { type Page, pageOf } from '../../core/http/page.js';
import { escapeRegex } from '../../core/text/normalize.js';
import { now } from '../../core/time/clock.js';
import { AccountModel } from '../auth/account.model.js';
import { accountRepository } from '../auth/account.repository.js';
import { refundService } from '../payment/refund.service.js';
import { requestRecompute, STRONG_ACTION_DELAY_MS } from '../recompute/recompute.service.js';
import {
  adminCancellable,
  nextStatus,
  paymentSettled,
  toAdminOrderResponse,
  toAdminOrderSummary,
} from './order.mapper.js';
import type { Order, OrderStatus, RefundStatus } from './order.model.js';
import { orderRepository } from './order.repository.js';
import { MAX_PAGE_SIZE, orderService } from './order.service.js';

export const MAX_KEYWORD_LENGTH = 100;

async function response(order: Order) {
  return toAdminOrderResponse(order, await accountRepository.findById(order.accountId));
}

/** Quản lý đơn hàng cho admin (US-17; BR-12, BR-13, BR-28). */
export const orderAdminService = {
  async list(
    status: OrderStatus | null,
    keyword: string | null,
    refundStatus: RefundStatus | null,
    page: number,
    size: number
  ): Promise<Page<ReturnType<typeof toAdminOrderSummary>>> {
    if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
      throw new InvalidRequestError(`Trang bắt đầu từ 0, mỗi trang từ 1 đến ${MAX_PAGE_SIZE} đơn`);
    }
    const cleaned = (keyword ?? '').trim();
    if (cleaned.length > MAX_KEYWORD_LENGTH) {
      throw new InvalidRequestError(`Từ khóa tối đa ${MAX_KEYWORD_LENGTH} ký tự`);
    }
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;
    if (refundStatus) filter['refund.status'] = refundStatus;
    if (cleaned) {
      const pattern = { $regex: escapeRegex(cleaned), $options: 'i' };
      const accounts = await AccountModel.find({ email: pattern }, { _id: 1 }).lean().exec();
      const or: Record<string, unknown>[] = [
        { phoneSnapshot: pattern },
        { accountId: { $in: accounts.map((a) => a._id) } },
      ];
      if (/^\d+$/.test(cleaned)) or.push({ _id: Number(cleaned) });
      filter.$or = or;
    }
    const { rows, total } = await orderRepository.page(filter, page * size, size);
    const accounts = new Map(
      (await accountRepository.findByIds([...new Set(rows.map((o) => o.accountId))])).map((a) => [
        a._id,
        a,
      ])
    );
    return pageOf(
      rows.map((o) => toAdminOrderSummary(o, accounts.get(o.accountId) ?? null)),
      page,
      size,
      total
    );
  },

  async get(orderId: number) {
    const order = await orderRepository.findById(orderId);
    if (!order) throw new NotFoundError('Không tìm thấy đơn hàng');
    return response(order);
  },

  /** Chỉ sang trạng thái kế tiếp, hoặc hủy khi chưa Đã giao (kể cả đang giao). */
  changeStatus(orderId: number, target: OrderStatus) {
    return withTransaction(async () => {
      const found = await orderRepository.findById(orderId);
      if (!found) throw new NotFoundError('Không tìm thấy đơn hàng');
      await accountRepository.lock(found.accountId);
      let order = (await orderRepository.findById(orderId))!;
      const current = order.status;
      if (current === target) return response(order);
      if (target === 'CANCELLED') {
        if (!adminCancellable(current)) {
          throw new ConflictError('Đơn đã giao xong, không hủy được nữa');
        }
        order = await orderService.cancelWithPayment(order);
      } else if (target === nextStatus(current)) {
        if (!paymentSettled(order)) {
          throw new ConflictError('Đơn thanh toán online chưa được thanh toán, chưa xử lý được');
        }
        const at = now();
        order = (await orderRepository.update(orderId, {
          status: target,
          updatedAt: at,
          ...(target === 'DELIVERED' ? { deliveredAt: at } : {}),
        }))!;
      } else {
        throw new ConflictError(
          nextStatus(current) === null
            ? 'Đơn đã kết thúc, không đổi trạng thái được nữa'
            : 'Chỉ chuyển được sang trạng thái kế tiếp hoặc hủy đơn'
        );
      }
      if (target === 'CANCELLED' || target === 'DELIVERED') {
        requestRecompute(order.accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);
      }
      if (target === 'DELIVERED') {
        requestRecompute(order.accountId, 'SEGMENT_ASSIGN', STRONG_ACTION_DELAY_MS);
      }
      return response(order);
    });
  },

  async completeRefundManually(orderId: number) {
    await refundService.completeManually(orderId);
    return this.get(orderId);
  },
};
