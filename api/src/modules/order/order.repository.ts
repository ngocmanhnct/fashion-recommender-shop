import type { QueryFilter } from 'mongoose';
import { nextId } from '../../core/db/counters.js';
import { type Order, OrderModel } from './order.model.js';

/** Truy cập orders. */
export const orderRepository = {
  findById(id: number): Promise<Order | null> {
    return OrderModel.findById(id).lean<Order>().exec();
  },
  findOwn(id: number, accountId: number): Promise<Order | null> {
    return OrderModel.findOne({ _id: id, accountId }).lean<Order>().exec();
  },
  findByIdempotencyKey(key: string): Promise<Order | null> {
    return OrderModel.findOne({ idempotencyKey: key }).lean<Order>().exec();
  },
  async page(filter: QueryFilter<Order>, skip: number, limit: number) {
    const [rows, total] = await Promise.all([
      OrderModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<Order[]>()
        .exec(),
      OrderModel.countDocuments(filter).exec(),
    ]);
    return { rows, total };
  },
  async insert(order: Omit<Order, '_id'>): Promise<Order> {
    const doc = await OrderModel.create({ _id: await nextId('orders'), ...order });
    return doc.toObject();
  },
  newItemIds(count: number): Promise<number> {
    return nextId('order_item', count);
  },
  newRefundId(): Promise<number> {
    return nextId('refund');
  },
  update(id: number, fields: Partial<Order> | Record<string, unknown>): Promise<Order | null> {
    return OrderModel.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after' })
      .lean<Order>()
      .exec();
  },
  /** Mã các đơn ONLINE còn chờ thanh toán, tạo trước mốc (BR-34). */
  async idsAwaitingPaymentBefore(cutoff: Date): Promise<number[]> {
    const rows = await OrderModel.find(
      {
        paymentMethod: 'ONLINE',
        paymentStatus: 'PENDING',
        status: { $ne: 'CANCELLED' },
        createdAt: { $lt: cutoff },
      },
      { _id: 1 }
    )
      .sort({ _id: 1 })
      .lean()
      .exec();
    return rows.map((r) => r._id);
  },
  /** Đơn có lần hoàn tiền đang xử lý, mã nhỏ trước. */
  async idsWithRefundProcessing(limit: number): Promise<number[]> {
    const rows = await OrderModel.find({ 'refund.status': 'PROCESSING' }, { _id: 1 })
      .sort({ 'refund._id': 1 })
      .limit(limit)
      .lean()
      .exec();
    return rows.map((r) => r._id);
  },
};
