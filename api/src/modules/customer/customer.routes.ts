import { type Request, type Response, Router } from 'express';
import { optionalInt, optionalString } from '../../core/http/page.js';
import { idParam } from '../../core/http/validate.js';
import { customerService } from './customer.service.js';

/** API xem khách hàng cho admin (US-18). */
const customerController = {
  async list(req: Request, res: Response) {
    res.json(
      await customerService.list(
        optionalString(req, 'keyword'),
        optionalString(req, 'segment'),
        optionalInt(req, 'page') ?? 0,
        optionalInt(req, 'size') ?? 20
      )
    );
  },
  async get(req: Request, res: Response) {
    res.json(await customerService.get(idParam(req)));
  },
  async orders(req: Request, res: Response) {
    res.json(
      await customerService.orders(
        idParam(req),
        optionalInt(req, 'page') ?? 0,
        optionalInt(req, 'size') ?? 10
      )
    );
  },
};

/** /api/admin/customers. */
export const customerAdminRouter = Router();
customerAdminRouter.get('/', customerController.list);
customerAdminRouter.get('/:id', customerController.get);
customerAdminRouter.get('/:id/orders', customerController.orders);
