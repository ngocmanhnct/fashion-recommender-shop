import mongoose, { Schema } from 'mongoose';

/** Dòng giỏ hàng của khách đã đăng nhập (collection cart_item). */
export interface CartItem {
  _id: number;
  accountId: number;
  variantId: number;
  quantity: number;
  updatedAt: Date;
}

const schema = new Schema<CartItem>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    variantId: { type: Number, required: true },
    quantity: { type: Number, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
schema.index({ accountId: 1, variantId: 1 }, { unique: true });
schema.index({ variantId: 1 });

export const CartItemModel = mongoose.model<CartItem>('CartItem', schema, 'cart_item');
