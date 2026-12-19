import { nextId } from '../../core/db/counters.js';
import {
  type ProductEventLog,
  ProductEventLogModel,
  type ProductEventType,
  ProductViewLogModel,
} from './activity.model.js';

/** Truy cập product_view_log và product_event_log. */
export const activityRepository = {
  async insertView(accountId: number, productId: number, viewedAt: Date): Promise<void> {
    await ProductViewLogModel.create({
      _id: await nextId('product_view_log'),
      accountId,
      productId,
      viewedAt,
    });
  },

  async viewedSince(accountId: number, productId: number, since: Date): Promise<boolean> {
    return (
      (await ProductViewLogModel.exists({ accountId, productId, viewedAt: { $gte: since } })) !==
      null
    );
  },

  async countDistinctViewedSince(accountId: number, since: Date): Promise<number> {
    const ids = await ProductViewLogModel.distinct('productId', {
      accountId,
      viewedAt: { $gte: since },
    });
    return ids.length;
  },

  /** Lượt xem mới nhất của tài khoản từ thời điểm cho trước. */
  latestView(accountId: number, since: Date) {
    return ProductViewLogModel.findOne({ accountId, viewedAt: { $gte: since } })
      .sort({ viewedAt: -1, _id: -1 })
      .lean()
      .exec();
  },

  async insertEvents(events: Omit<ProductEventLog, '_id'>[]): Promise<void> {
    if (events.length === 0) return;
    const first = await nextId('product_event_log', events.length);
    await ProductEventLogModel.insertMany(events.map((e, i) => ({ _id: first + i, ...e })));
  },

  async insertEvent(
    accountId: number | null,
    productId: number,
    eventType: ProductEventType,
    createdAt: Date
  ): Promise<void> {
    await this.insertEvents([
      {
        accountId,
        productId,
        eventType,
        placement: null,
        source: null,
        rankPosition: null,
        createdAt,
      },
    ]);
  },
};
