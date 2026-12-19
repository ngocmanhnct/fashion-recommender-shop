import mongoose, { Schema } from 'mongoose';

/** Lượt xem sản phẩm của khách đã đăng nhập (collection product_view_log). */
export interface ProductViewLog {
  _id: number;
  accountId: number;
  productId: number;
  viewedAt: Date;
}

const viewSchema = new Schema<ProductViewLog>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    productId: { type: Number, required: true },
    viewedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
viewSchema.index({ accountId: 1, viewedAt: -1 });
viewSchema.index({ productId: 1, viewedAt: -1 });

export const ProductViewLogModel = mongoose.model<ProductViewLog>(
  'ProductViewLog',
  viewSchema,
  'product_view_log'
);

export const PRODUCT_EVENT_TYPES = [
  'ADD_TO_CART',
  'RECOMMENDATION_SHOWN',
  'RECOMMENDATION_CLICKED',
] as const;
export type ProductEventType = (typeof PRODUCT_EVENT_TYPES)[number];

/** Sự kiện sản phẩm: thêm giỏ, lượt hiện/bấm gợi ý (collection product_event_log). */
export interface ProductEventLog {
  _id: number;
  accountId: number | null;
  productId: number;
  eventType: ProductEventType;
  placement: string | null;
  source: string | null;
  rankPosition: number | null;
  createdAt: Date;
}

const eventSchema = new Schema<ProductEventLog>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, default: null },
    productId: { type: Number, required: true },
    eventType: { type: String, enum: PRODUCT_EVENT_TYPES, required: true },
    placement: { type: String, default: null },
    source: { type: String, default: null },
    rankPosition: { type: Number, default: null },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);
eventSchema.index({ eventType: 1, createdAt: -1 });
eventSchema.index({ accountId: 1, eventType: 1, createdAt: -1 });

export const ProductEventLogModel = mongoose.model<ProductEventLog>(
  'ProductEventLog',
  eventSchema,
  'product_event_log'
);
