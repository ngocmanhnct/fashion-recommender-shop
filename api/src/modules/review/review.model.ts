import mongoose, { Schema } from 'mongoose';

/** Đánh giá sản phẩm (collection review): mỗi khách 1 đánh giá mỗi sản phẩm (BR-18). */
export interface Review {
  _id: number;
  accountId: number;
  productId: number;
  orderId: number;
  orderItemId: number;
  variantLabel: string | null;
  rating: number;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Review>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    productId: { type: Number, required: true },
    orderId: { type: Number, required: true },
    orderItemId: { type: Number, required: true },
    variantLabel: { type: String, default: null },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
schema.index({ accountId: 1, productId: 1 }, { unique: true });
schema.index({ productId: 1, updatedAt: -1, _id: -1 });

export const ReviewModel = mongoose.model<Review>('Review', schema, 'review');
