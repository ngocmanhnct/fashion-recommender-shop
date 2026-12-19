import { type Request, type Response, Router } from 'express';
import { logger } from '../../core/logger.js';
import { paymentService } from './payment.service.js';

function params(req: Request): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.query)) {
    if (typeof v === 'string') result[k] = v;
  }
  return result;
}

/** API VNPay gọi về (công khai). */
export const paymentController = {
  /** Trang /payment/vnpay-return của frontend gọi để biết kết quả. */
  async handleReturn(req: Request, res: Response) {
    const r = await paymentService.handleCallback(params(req));
    switch (r.outcome) {
      case 'PAID':
      case 'ALREADY_CONFIRMED':
        res.json({ orderId: r.orderId, paid: true, message: 'Thanh toán thành công' });
        return;
      case 'PAID_AFTER_CANCEL':
        res.json({
          orderId: r.orderId,
          paid: false,
          message:
            'Đơn hàng đã bị hủy trước khi thanh toán xong. Cửa hàng sẽ hoàn lại tiền cho bạn.',
        });
        return;
      case 'PAYMENT_FAILED':
        res.json({
          orderId: r.orderId,
          paid: false,
          message: 'Thanh toán chưa thành công. Bạn có thể thanh toán lại trong hạn của đơn hàng.',
        });
        return;
      default:
        res.json({ orderId: null, paid: false, message: 'Dữ liệu thanh toán không hợp lệ' });
    }
  },

  /** VNPay gọi máy chủ tới máy chủ (chỉ tới được khi backend có địa chỉ công khai). */
  async handleIpn(req: Request, res: Response) {
    const r = await paymentService.handleCallback(params(req));
    logger.info(`Nhận IPN VNPay: đơn ${r.orderId}, kết quả ${r.outcome}`);
    const map: Record<string, [string, string]> = {
      PAID: ['00', 'Confirm Success'],
      PAID_AFTER_CANCEL: ['00', 'Confirm Success'],
      PAYMENT_FAILED: ['00', 'Confirm Success'],
      ALREADY_CONFIRMED: ['02', 'Order already confirmed'],
      ORDER_NOT_FOUND: ['01', 'Order not found'],
      INVALID_AMOUNT: ['04', 'Invalid amount'],
      INVALID_SIGNATURE: ['97', 'Invalid signature'],
    };
    const [RspCode, Message] = map[r.outcome];
    res.json({ RspCode, Message });
  },
};

export const paymentRouter = Router();
paymentRouter.get('/return', paymentController.handleReturn);
paymentRouter.get('/ipn', paymentController.handleIpn);
