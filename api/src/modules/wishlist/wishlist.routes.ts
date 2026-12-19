import { type Request, type Response, Router } from 'express';
import { currentAccountId, requireRole } from '../../core/auth/guards.js';
import { idParam } from '../../core/http/validate.js';
import { wishlistService } from './wishlist.service.js';

/** API /api/wishlist (chỉ CUSTOMER). */
export const wishlistController = {
  async list(req: Request, res: Response) {
    res.json(await wishlistService.list(currentAccountId(req)));
  },
  async ids(req: Request, res: Response) {
    res.json(await wishlistService.productIds(currentAccountId(req)));
  },
  async add(req: Request, res: Response) {
    res.json(await wishlistService.add(currentAccountId(req), idParam(req, 'productId')));
  },
  async remove(req: Request, res: Response) {
    res.json(await wishlistService.remove(currentAccountId(req), idParam(req, 'productId')));
  },
};

export const wishlistRouter = Router();
wishlistRouter.use(requireRole('CUSTOMER'));
wishlistRouter.get('/', wishlistController.list);
wishlistRouter.get('/ids', wishlistController.ids);
wishlistRouter.put('/:productId', wishlistController.add);
wishlistRouter.delete('/:productId', wishlistController.remove);
