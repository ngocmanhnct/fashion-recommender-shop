import type { Request, Response } from 'express';
import { currentAccountId } from '../../core/auth/guards.js';
import { InvalidRequestError } from '../../core/http/errors.js';
import { enumParam, optionalInt, optionalString } from '../../core/http/page.js';
import { idParam, parseBody } from '../../core/http/validate.js';
import { paymentService } from '../payment/payment.service.js';
import { ORDER_STATUSES, REFUND_STATUSES } from './order.model.js';
import { orderAdminService } from './order-admin.service.js';
import { orderStatusSchema, placeOrderSchema } from './order.schemas.js';
import { orderService } from './order.service.js';

/** Địa chỉ IPv4 của khách; IPv6 (kể cả loopback) đổi thành 127.0.0.1 cho VNPay. */
function clientIp(req: Request): string {
  const ip = (req.ip ?? '').replace(/^::ffff:/, '');
  return !ip || ip.includes(':') ? '127.0.0.1' : ip;
}

/** API /api/orders của khách (chỉ CUSTOMER). */
export const orderController = {
  async preview(req: Request, res: Response) {
    const voucherCode = optionalString(req, 'voucherCode');
    if (voucherCode !== null && voucherCode.length > 50) {
      throw new InvalidRequestError('Mã giảm giá tối đa 50 ký tự');
    }
    res.json(await orderService.preview(currentAccountId(req), voucherCode));
  },
  async place(req: Request, res: Response) {
    const result = await orderService.placeOrder(
      currentAccountId(req),
      parseBody(placeOrderSchema, req)
    );
    res.status(result.created ? 201 : 200).json(result.order);
  },
  async list(req: Request, res: Response) {
    res.json(
      await orderService.list(
        currentAccountId(req),
        optionalInt(req, 'page') ?? 0,
        optionalInt(req, 'size') ?? 10
      )
    );
  },
  async get(req: Request, res: Response) {
    res.json(await orderService.get(currentAccountId(req), idParam(req)));
  },
  async cancel(req: Request, res: Response) {
    res.json(await orderService.cancel(currentAccountId(req), idParam(req)));
  },
  async paymentUrl(req: Request, res: Response) {
    res.json(
      await paymentService.createPaymentUrl(currentAccountId(req), idParam(req), clientIp(req))
    );
  },
};

/** API /api/admin/orders (US-17). */
export const orderAdminController = {
  async list(req: Request, res: Response) {
    res.json(
      await orderAdminService.list(
        enumParam(req, 'status', ORDER_STATUSES, null),
        optionalString(req, 'keyword'),
        enumParam(req, 'refundStatus', REFUND_STATUSES, null),
        optionalInt(req, 'page') ?? 0,
        optionalInt(req, 'size') ?? 20
      )
    );
  },
  async get(req: Request, res: Response) {
    res.json(await orderAdminService.get(idParam(req)));
  },
  async changeStatus(req: Request, res: Response) {
    res.json(
      await orderAdminService.changeStatus(idParam(req), parseBody(orderStatusSchema, req).status)
    );
  },
  async completeRefund(req: Request, res: Response) {
    res.json(await orderAdminService.completeRefundManually(idParam(req)));
  },
};
