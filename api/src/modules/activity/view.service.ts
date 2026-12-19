import { withTransaction } from '../../core/db/transaction.js';
import { NotFoundError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { accountRepository } from '../auth/account.repository.js';
import { productRepository } from '../catalog/catalog.repository.js';
import { orderQueries } from '../order/order.queries.js';
import {
  requestRecompute,
  STRONG_ACTION_DELAY_MS,
  VIEW_DELAY_MS,
} from '../recompute/recompute.service.js';
import { activityRepository } from './activity.repository.js';

/** Số sản phẩm khác nhau đã xem để đạt ngưỡng "đủ dữ liệu hành vi" (BR-19). */
export const VIEW_THRESHOLD = 5;
/** Khoảng thời gian tính ngưỡng lượt xem (ngày). */
export const VIEW_WINDOW_DAYS = 30;

/** Ghi lượt xem sản phẩm của khách đã đăng nhập và yêu cầu tính lại gợi ý (BR-19, BR-20). */
export const viewService = {
  async recordView(accountId: number, productId: number): Promise<void> {
    await withTransaction(async () => {
      if (!(await accountRepository.lock(accountId))) {
        throw new NotFoundError('Không tìm thấy tài khoản');
      }
      if (!(await productRepository.existsForSale(productId))) {
        throw new NotFoundError('Không tìm thấy sản phẩm');
      }
      const at = now();
      const since = new Date(at.getTime() - VIEW_WINDOW_DAYS * 86_400_000);
      const alreadyViewed = await activityRepository.viewedSince(accountId, productId, since);
      const distinctBefore = await activityRepository.countDistinctViewedSince(accountId, since);
      await activityRepository.insertView(accountId, productId, at);
      const reaches =
        !alreadyViewed &&
        distinctBefore === VIEW_THRESHOLD - 1 &&
        (await orderQueries.countDelivered(accountId)) === 0;
      requestRecompute(
        accountId,
        'RECOMMENDATION',
        reaches ? STRONG_ACTION_DELAY_MS : VIEW_DELAY_MS
      );
    });
  },
};
