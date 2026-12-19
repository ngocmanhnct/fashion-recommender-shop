import { nextId } from '../../core/db/counters.js';
import { type Order, OrderModel } from '../order/order.model.js';
import { type Review, ReviewModel } from './review.model.js';

/** 1 dòng đơn Đã giao kèm đơn của nó. */
export interface DeliveredItem {
  order: Order;
  item: Order['items'][number];
}

/** Dòng đơn của đơn Đã giao, đơn mới nhất trước rồi dòng có mã lớn trước. */
function deliveredItems(orders: Order[], productId?: number): DeliveredItem[] {
  const result: DeliveredItem[] = [];
  for (const order of orders) {
    const items = order.items
      .filter((i) => productId === undefined || i.productId === productId)
      .sort((a, b) => b._id - a._id);
    for (const item of items) result.push({ order, item });
  }
  return result;
}

/** Truy cập review và các đơn Đã giao liên quan. */
export const reviewRepository = {
  findOwn(accountId: number, productId: number): Promise<Review | null> {
    return ReviewModel.findOne({ accountId, productId }).lean<Review>().exec();
  },
  async page(productId: number, skip: number, limit: number) {
    const [rows, total] = await Promise.all([
      ReviewModel.find({ productId })
        .sort({ updatedAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<Review[]>()
        .exec(),
      ReviewModel.countDocuments({ productId }).exec(),
    ]);
    return { rows, total };
  },
  /** Số đánh giá theo từng mức sao. */
  async countByRating(productId: number): Promise<Map<number, number>> {
    const rows = await ReviewModel.aggregate<{ _id: number; n: number }>([
      { $match: { productId } },
      { $group: { _id: '$rating', n: { $sum: 1 } } },
    ]);
    return new Map(rows.map((r) => [r._id, r.n]));
  },
  async create(data: Omit<Review, '_id'>): Promise<Review> {
    const doc = await ReviewModel.create({ _id: await nextId('review'), ...data });
    return doc.toObject();
  },
  update(id: number, fields: Partial<Review>): Promise<Review | null> {
    return ReviewModel.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after' })
      .lean<Review>()
      .exec();
  },
  /** Các dòng đơn Đã giao của khách có sản phẩm này (BR-17), mới nhất trước. */
  async deliveredItemsOf(accountId: number, productId: number): Promise<DeliveredItem[]> {
    const orders = await OrderModel.find({
      accountId,
      status: 'DELIVERED',
      'items.productId': productId,
    })
      .sort({ createdAt: -1, _id: -1 })
      .lean<Order[]>()
      .exec();
    return deliveredItems(orders, productId);
  },
  /** Mọi dòng đơn Đã giao của khách, mới nhất trước. */
  async allDeliveredItems(accountId: number): Promise<DeliveredItem[]> {
    const orders = await OrderModel.find({ accountId, status: 'DELIVERED' })
      .sort({ createdAt: -1, _id: -1 })
      .lean<Order[]>()
      .exec();
    return deliveredItems(orders);
  },
  async reviewedProductIds(accountId: number): Promise<Set<number>> {
    const rows = await ReviewModel.find({ accountId }, { productId: 1 }).lean().exec();
    return new Set(rows.map((r) => r.productId));
  },
};
