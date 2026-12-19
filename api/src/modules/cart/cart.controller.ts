import type { Request, Response } from 'express';
import { currentAccountId } from '../../core/auth/guards.js';
import { AppError } from '../../core/http/errors.js';
import { parseBody } from '../../core/http/validate.js';
import { cartItemSchema, cartLinesSchema, cartQuantitySchema } from './cart.schemas.js';
import { cartService } from './cart.service.js';

function variantIdParam(req: Request): number {
  const value = Number(req.params.variantId);
  if (!Number.isSafeInteger(value) || String(value) !== req.params.variantId) {
    throw new AppError(400, 'Giá trị của tham số variantId không hợp lệ');
  }
  return value;
}

/** API /api/cart: mọi thao tác chỉ cho CUSTOMER, trừ /preview công khai. */
export const cartController = {
  async get(req: Request, res: Response) {
    res.json(await cartService.getCart(currentAccountId(req)));
  },
  async add(req: Request, res: Response) {
    res.json(await cartService.addItem(currentAccountId(req), parseBody(cartItemSchema, req)));
  },
  async update(req: Request, res: Response) {
    const { quantity } = parseBody(cartQuantitySchema, req);
    res.json(
      await cartService.updateQuantity(currentAccountId(req), variantIdParam(req), quantity)
    );
  },
  async remove(req: Request, res: Response) {
    res.json(await cartService.removeItem(currentAccountId(req), variantIdParam(req)));
  },
  async merge(req: Request, res: Response) {
    res.json(await cartService.merge(currentAccountId(req), parseBody(cartLinesSchema, req).items));
  },
  async preview(req: Request, res: Response) {
    res.json(await cartService.preview(parseBody(cartLinesSchema, req).items));
  },
};
