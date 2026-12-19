import mongoose, { Schema } from 'mongoose';

/** Sản phẩm yêu thích của khách (collection wishlist_item). */
export interface WishlistItem {
  _id: number;
  accountId: number;
  productId: number;
  createdAt: Date;
}

const schema = new Schema<WishlistItem>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    productId: { type: Number, required: true },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);
schema.index({ accountId: 1, productId: 1 }, { unique: true });

export const WishlistItemModel = mongoose.model<WishlistItem>(
  'WishlistItem',
  schema,
  'wishlist_item'
);
