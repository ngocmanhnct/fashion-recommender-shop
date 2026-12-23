import { OrderModel } from '../order/order.model.js';
import {
  type AccountSegment,
  AccountSegmentModel,
  type CustomerSegment,
  CustomerSegmentModel,
  type SegmentTraining,
  SegmentTrainingModel,
} from './segment.model.js';

/** Số khách và R, F, M trung bình của một nhóm. */
export interface SegmentStats {
  _id: number;
  customers: number;
  recency: number;
  frequency: number;
  monetary: number;
}

/** Lịch sử mua của 1 khách: chỉ đơn Đã giao. */
export interface Purchases {
  accountId: number;
  orders: number;
  firstOrderAt: Date;
  lastOrderAt: Date;
}

/** Đọc kết quả phân nhóm và thống kê đơn Đã giao theo nhóm hiện tại của khách. */
export const segmentRepository = {
  latestTraining(): Promise<SegmentTraining | null> {
    return SegmentTrainingModel.findOne().sort({ _id: -1 }).lean<SegmentTraining>().exec();
  },
  findAll(): Promise<CustomerSegment[]> {
    return CustomerSegmentModel.find().sort({ _id: 1 }).lean<CustomerSegment[]>().exec();
  },
  findByCode(code: string): Promise<CustomerSegment | null> {
    return CustomerSegmentModel.findOne({ code }).lean<CustomerSegment>().exec();
  },
  findById(id: number): Promise<CustomerSegment | null> {
    return CustomerSegmentModel.findById(id).lean<CustomerSegment>().exec();
  },
  assignmentOf(accountId: number): Promise<AccountSegment | null> {
    return AccountSegmentModel.findById(accountId).lean<AccountSegment>().exec();
  },
  assignmentsOf(accountIds: number[]): Promise<AccountSegment[]> {
    return AccountSegmentModel.find({ _id: { $in: accountIds } })
      .lean<AccountSegment[]>()
      .exec();
  },
  allAssignments(): Promise<AccountSegment[]> {
    return AccountSegmentModel.find().lean<AccountSegment[]>().exec();
  },
  countAssigned(): Promise<number> {
    return AccountSegmentModel.countDocuments().exec();
  },
  /** Mã tài khoản mọi khách hiện thuộc nhóm; null là mọi khách đã phân nhóm. */
  async memberIds(segmentId: number | null): Promise<number[]> {
    const rows = await AccountSegmentModel.find(segmentId === null ? {} : { segmentId }, { _id: 1 })
      .sort({ _id: 1 })
      .lean()
      .exec();
    return rows.map((r) => r._id);
  },
  stats(): Promise<SegmentStats[]> {
    return AccountSegmentModel.aggregate<SegmentStats>([
      {
        $group: {
          _id: '$segmentId',
          customers: { $sum: 1 },
          recency: { $avg: '$rfmRecency' },
          frequency: { $avg: '$rfmFrequency' },
          monetary: { $avg: '$rfmMonetary' },
        },
      },
    ]).exec();
  },
  /** Doanh thu (tổng tiền đơn Đã giao) theo mã nhóm. */
  async revenueBySegment(): Promise<Map<number, number>> {
    const rows = await OrderModel.aggregate<{ _id: number; revenue: number }>([
      { $match: { status: 'DELIVERED' } },
      { $group: { _id: '$accountId', revenue: { $sum: '$totalAmount' } } },
      {
        $lookup: {
          from: 'account_segment',
          localField: '_id',
          foreignField: '_id',
          as: 'segment',
        },
      },
      { $unwind: '$segment' },
      { $group: { _id: '$segment.segmentId', revenue: { $sum: '$revenue' } } },
    ]).exec();
    return new Map(rows.map((r) => [r._id, r.revenue]));
  },
  /** Lịch sử mua của từng khách (khách có ít nhất 1 đơn Đã giao). */
  purchases(accountIds: number[]): Promise<Purchases[]> {
    return OrderModel.aggregate<Purchases>([
      { $match: { accountId: { $in: accountIds }, status: 'DELIVERED' } },
      {
        $group: {
          _id: '$accountId',
          orders: { $sum: 1 },
          firstOrderAt: { $min: '$createdAt' },
          lastOrderAt: { $max: '$createdAt' },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, accountId: '$_id', orders: 1, firstOrderAt: 1, lastOrderAt: 1 } },
    ]).exec();
  },
  /** Số sản phẩm các khách đã mua theo danh mục, nhiều trước. */
  categoryQuantities(accountIds: number[]): Promise<{ name: string; quantity: number }[]> {
    return OrderModel.aggregate<{ name: string; quantity: number }>([
      { $match: { accountId: { $in: accountIds }, status: 'DELIVERED' } },
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', quantity: { $sum: '$items.quantity' } } },
      { $lookup: { from: 'product', localField: '_id', foreignField: '_id', as: 'product' } },
      { $unwind: '$product' },
      { $group: { _id: '$product.categoryId', quantity: { $sum: '$quantity' } } },
      { $lookup: { from: 'category', localField: '_id', foreignField: '_id', as: 'category' } },
      { $unwind: '$category' },
      { $project: { _id: 0, name: '$category.name', quantity: 1 } },
      { $sort: { quantity: -1, name: 1 } },
    ]).exec();
  },
};
