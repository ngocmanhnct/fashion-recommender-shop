import { OrderModel } from './order.model.js';

/** Truy vấn đọc trên đơn hàng mà module khác cần (không ghi). */
export const orderQueries = {
  /** Số đơn Đã giao của tài khoản. */
  countDelivered(accountId: number): Promise<number> {
    return OrderModel.countDocuments({ accountId, status: 'DELIVERED' }).exec();
  },

  /**
   * Sản phẩm hay được mua cùng các sản phẩm cho trước: đếm số đơn chưa hủy chứa cả 2, nhiều nhất
   * trước, hòa thì mã nhỏ trước.
   */
  async boughtTogether(productIds: number[], limit: number): Promise<number[]> {
    const rows = await OrderModel.aggregate<{ _id: number }>([
      { $match: { status: { $ne: 'CANCELLED' }, 'items.productId': { $in: productIds } } },
      { $project: { products: { $setUnion: ['$items.productId', []] } } },
      { $unwind: '$products' },
      { $match: { products: { $nin: productIds } } },
      { $group: { _id: '$products', orders: { $sum: 1 } } },
      { $sort: { orders: -1, _id: 1 } },
      { $limit: limit },
    ]).exec();
    return rows.map((r) => r._id);
  },

  /** Số đơn chưa hủy của khách dùng mã giảm giá (lượt dùng mỗi khách, BR-30). */
  countVoucherUses(accountId: number, voucherId: number): Promise<number> {
    return OrderModel.countDocuments({ accountId, voucherId, status: { $ne: 'CANCELLED' } }).exec();
  },

  /** Số đơn đã đặt (mọi trạng thái) của từng tài khoản; tài khoản chưa có đơn thì không có mục. */
  async countByAccounts(accountIds: number[]): Promise<Map<number, number>> {
    const rows = await OrderModel.aggregate<{ _id: number; n: number }>([
      { $match: { accountId: { $in: accountIds } } },
      { $group: { _id: '$accountId', n: { $sum: 1 } } },
    ]).exec();
    return new Map(rows.map((r) => [r._id, r.n]));
  },

  /** Số đơn đã đặt, số đơn Đã giao và tổng tiền các đơn Đã giao của một tài khoản (US-18). */
  async totalsForAccount(accountId: number) {
    const delivered = { $eq: ['$status', 'DELIVERED'] };
    const [row] = await OrderModel.aggregate<{
      orders: number;
      delivered: number;
      deliveredAmount: number;
    }>([
      { $match: { accountId } },
      {
        $group: {
          _id: null,
          orders: { $sum: 1 },
          delivered: { $sum: { $cond: [delivered, 1, 0] } },
          deliveredAmount: { $sum: { $cond: [delivered, '$totalAmount', 0] } },
        },
      },
    ]).exec();
    return row ?? { orders: 0, delivered: 0, deliveredAmount: 0 };
  },

  /** Biến thể có nằm trong đơn nào không. */
  async variantOrdered(variantId: number): Promise<boolean> {
    return (await OrderModel.exists({ 'items.variantId': variantId })) !== null;
  },
};
