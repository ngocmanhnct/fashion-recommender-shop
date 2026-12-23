import type { PipelineStage } from 'mongoose';
import { AccountModel } from '../auth/account.model.js';
import { OrderModel, type OrderStatus } from '../order/order.model.js';

/** Số đơn và tiền của một ngày (giờ Việt Nam), một trạng thái. */
export interface DayStatusRow {
  day: string;
  status: OrderStatus;
  orders: number;
  total: number;
  goods: number;
}

export interface TopProductRow {
  productId: number;
  name: string;
  quantity: number;
  revenue: number;
}

const deliveredIn = (from: Date, to: Date): PipelineStage => ({
  $match: { status: 'DELIVERED', createdAt: { $gte: from, $lt: to } },
});

/** Truy vấn gộp của trang tổng quan (US-26). Khoảng thời gian là [from, to). */
export const dashboardRepository = {
  byDayAndStatus(from: Date, to: Date): Promise<DayStatusRow[]> {
    return OrderModel.aggregate<DayStatusRow>([
      { $match: { createdAt: { $gte: from, $lt: to } } },
      {
        $group: {
          _id: {
            day: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: '+07:00' } },
            status: '$status',
          },
          orders: { $sum: 1 },
          total: { $sum: '$totalAmount' },
          goods: { $sum: '$subtotalAmount' },
        },
      },
      {
        $project: { _id: 0, day: '$_id.day', status: '$_id.status', orders: 1, total: 1, goods: 1 },
      },
    ]).exec();
  },

  /** Sản phẩm bán nhiều nhất (theo số lượng) ở đơn Đã giao. */
  topProducts(from: Date, to: Date, limit: number): Promise<TopProductRow[]> {
    return OrderModel.aggregate<TopProductRow>([
      deliveredIn(from, to),
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.productId',
          quantity: { $sum: '$items.quantity' },
          revenue: { $sum: '$items.lineTotal' },
        },
      },
      { $sort: { quantity: -1, revenue: -1, _id: 1 } },
      { $limit: limit },
      { $lookup: { from: 'product', localField: '_id', foreignField: '_id', as: 'product' } },
      { $unwind: '$product' },
      { $project: { _id: 0, productId: '$_id', name: '$product.name', quantity: 1, revenue: 1 } },
    ]).exec();
  },

  newCustomers(from: Date, to: Date): Promise<number> {
    return AccountModel.countDocuments({
      role: 'CUSTOMER',
      createdAt: { $gte: from, $lt: to },
    }).exec();
  },

  /**
   * Tiền hàng từ gợi ý (BR-45): thành tiền các dòng của đơn Đã giao mà khách đã bấm sản phẩm đó ở
   * một khối gợi ý trong windowDays ngày trước lúc đặt.
   */
  async recommendedRevenue(from: Date, to: Date, windowDays: number): Promise<number> {
    const rows = await OrderModel.aggregate<{ revenue: number }>([
      deliveredIn(from, to),
      {
        $lookup: {
          from: 'product_event_log',
          localField: 'accountId',
          foreignField: 'accountId',
          let: {
            until: '$createdAt',
            since: { $subtract: ['$createdAt', windowDays * 86_400_000] },
          },
          pipeline: [
            {
              $match: {
                eventType: 'RECOMMENDATION_CLICKED',
                $expr: {
                  $and: [{ $lte: ['$createdAt', '$$until'] }, { $gte: ['$createdAt', '$$since'] }],
                },
              },
            },
            { $project: { productId: 1 } },
          ],
          as: 'clicks',
        },
      },
      { $unwind: '$items' },
      { $match: { $expr: { $in: ['$items.productId', '$clicks.productId'] } } },
      { $group: { _id: null, revenue: { $sum: '$items.lineTotal' } } },
    ]).exec();
    return rows[0]?.revenue ?? 0;
  },
};
