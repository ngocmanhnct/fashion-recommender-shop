import { nextId } from '../../core/db/counters.js';
import { type CartItem, CartItemModel } from './cart.model.js';

/** Truy cập cart_item. */
export const cartRepository = {
  findCartOf(accountId: number): Promise<CartItem[]> {
    return CartItemModel.find({ accountId }).sort({ _id: 1 }).lean<CartItem[]>().exec();
  },
  async insert(accountId: number, variantId: number, quantity: number, at: Date): Promise<void> {
    await CartItemModel.create({
      _id: await nextId('cart_item'),
      accountId,
      variantId,
      quantity,
      updatedAt: at,
    });
  },
  async setQuantity(id: number, quantity: number, at: Date): Promise<void> {
    await CartItemModel.updateOne({ _id: id }, { $set: { quantity, updatedAt: at } });
  },
  async delete(id: number): Promise<void> {
    await CartItemModel.deleteOne({ _id: id });
  },
  async clear(accountId: number): Promise<void> {
    await CartItemModel.deleteMany({ accountId });
  },
  async variantInAnyCart(variantId: number): Promise<boolean> {
    return (await CartItemModel.exists({ variantId })) !== null;
  },
  /** Dòng giỏ sửa gần nhất từ thời điểm cho trước. */
  latestSince(accountId: number, since: Date): Promise<CartItem | null> {
    return CartItemModel.findOne({ accountId, updatedAt: { $gte: since } })
      .sort({ updatedAt: -1, _id: -1 })
      .lean<CartItem>()
      .exec();
  },
};
