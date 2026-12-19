import { Router } from 'express';
import { requireRole } from '../../core/auth/guards.js';
import { voucherController as c } from './voucher.controller.js';

/** /api/admin/vouchers. */
export const voucherAdminRouter = Router();
voucherAdminRouter.get('/', c.list);
voucherAdminRouter.post('/', c.create);
voucherAdminRouter.put('/:id', c.update);
voucherAdminRouter.put('/:id/active', c.setActive);

/** /api/vouchers. */
export const voucherRouter = Router();
voucherRouter.get('/me', requireRole('CUSTOMER'), c.mine);
