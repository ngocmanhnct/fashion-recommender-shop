import { type Request, type Response, Router } from 'express';
import { currentAccountId, requireRole } from '../../core/auth/guards.js';
import { dateParam } from '../../core/http/page.js';
import { parseBody } from '../../core/http/validate.js';
import { eventSchema, recommendationService } from './recommendation.service.js';

/** API gợi ý (US-12) và thống kê tỷ lệ bấm cho admin. */
export const recommendationController = {
  async mine(req: Request, res: Response) {
    res.json(await recommendationService.forAccount(currentAccountId(req)));
  },
  /** Công khai: khách chưa đăng nhập ghi account NULL; token ADMIN thì bỏ qua, vẫn 204. */
  async recordEvent(req: Request, res: Response) {
    const request = parseBody(eventSchema, req);
    if (req.principal?.role !== 'ADMIN') {
      await recommendationService.record(req.principal?.accountId ?? null, request);
    }
    res.status(204).end();
  },
  async ctr(req: Request, res: Response) {
    res.json(await recommendationService.ctr(dateParam(req, 'from'), dateParam(req, 'to')));
  },
};

export const recommendationRouter = Router();
recommendationRouter.get('/me', requireRole('CUSTOMER'), recommendationController.mine);
recommendationRouter.post('/events', recommendationController.recordEvent);

export const recommendationAdminRouter = Router();
recommendationAdminRouter.get('/ctr', recommendationController.ctr);
