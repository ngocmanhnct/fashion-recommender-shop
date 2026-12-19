import { Router } from 'express';
import { requireRole } from '../../core/auth/guards.js';
import { orderAdminController as a, orderController as c } from './order.controller.js';

export const orderRouter = Router();
orderRouter.use(requireRole('CUSTOMER'));
orderRouter.get('/preview', c.preview);
orderRouter.post('/', c.place);
orderRouter.get('/', c.list);
orderRouter.get('/:id', c.get);
orderRouter.post('/:id/cancel', c.cancel);
orderRouter.post('/:id/payment-url', c.paymentUrl);

export const orderAdminRouter = Router();
orderAdminRouter.get('/', a.list);
orderAdminRouter.get('/:id', a.get);
orderAdminRouter.put('/:id/status', a.changeStatus);
orderAdminRouter.put('/:id/refund/complete', a.completeRefund);
