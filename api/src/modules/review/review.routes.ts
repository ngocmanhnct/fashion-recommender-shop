import { type Request, type Response, Router } from 'express';
import { currentAccountId, requireRole } from '../../core/auth/guards.js';
import { optionalInt } from '../../core/http/page.js';
import { idParam, parseBody } from '../../core/http/validate.js';
import { reviewSchema, reviewService } from './review.service.js';

/** API đánh giá sản phẩm (US-15). */
export const reviewController = {
  async reviews(req: Request, res: Response) {
    res.json(
      await reviewService.reviews(
        idParam(req, 'productId'),
        optionalInt(req, 'page') ?? 0,
        optionalInt(req, 'size') ?? 5
      )
    );
  },
  async mine(req: Request, res: Response) {
    res.json(await reviewService.myReview(currentAccountId(req), idParam(req, 'productId')));
  },
  async save(req: Request, res: Response) {
    res.json(
      await reviewService.save(
        currentAccountId(req),
        idParam(req, 'productId'),
        parseBody(reviewSchema, req)
      )
    );
  },
  async pending(req: Request, res: Response) {
    res.json(await reviewService.pending(currentAccountId(req)));
  },
};

/** /api/products/:productId/reviews. */
export const productReviewRouter = Router({ mergeParams: true });
productReviewRouter.get('/', reviewController.reviews);
productReviewRouter.get('/me', requireRole('CUSTOMER'), reviewController.mine);
productReviewRouter.put('/me', requireRole('CUSTOMER'), reviewController.save);

/** /api/reviews. */
export const reviewRouter = Router();
reviewRouter.get('/pending', requireRole('CUSTOMER'), reviewController.pending);
