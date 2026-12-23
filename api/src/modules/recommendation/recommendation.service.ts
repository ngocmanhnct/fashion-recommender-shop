import { z } from 'zod';
import { InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { addDays, startOfVnDay, vnToday } from '../../core/time/vn.js';
import { ProductEventLogModel } from '../activity/activity.model.js';
import { activityRepository } from '../activity/activity.repository.js';
import { VIEW_THRESHOLD, VIEW_WINDOW_DAYS } from '../activity/view.service.js';
import { cartRepository } from '../cart/cart.repository.js';
import { productRepository, variantRepository } from '../catalog/catalog.repository.js';
import {
  availableCards,
  BEST_SELLER,
  bestSellers,
  catalogService,
  type RelatedProduct,
  toCards,
} from '../catalog/catalog.service.js';
import { orderQueries } from '../order/order.queries.js';
import { RecomputeRequestModel } from '../recompute/recompute.model.js';
import { type Recommendation, RecommendationModel } from './recommendation.model.js';

export const HOME_LIMIT = 8;
export const RECENT_WINDOW_HOURS = 24;
export const DEFAULT_CTR_DAYS = 30;
export const PLACEMENTS = ['HOME', 'HOME_RECENT', 'PRODUCT_DETAIL', 'SURVEY_RESULT', 'CART'];

export const eventSchema = z.object({
  type: z
    .string({ error: 'Chưa có loại sự kiện' })
    .refine((v) => v === 'SHOWN' || v === 'CLICKED', {
      message: 'Loại sự kiện là SHOWN hoặc CLICKED',
    }),
  placement: z.string({ error: 'Chưa có vị trí gợi ý' }).refine((v) => PLACEMENTS.includes(v), {
    message: 'Vị trí gợi ý là HOME, HOME_RECENT, PRODUCT_DETAIL, SURVEY_RESULT hoặc CART',
  }),
  items: z
    .array(
      z.object(
        {
          productId: z
            .number({ error: 'Chưa có mã sản phẩm' })
            .int({ message: 'Mã sản phẩm không hợp lệ' })
            .positive({ message: 'Mã sản phẩm không hợp lệ' }),
          source: z
            .string({ error: 'Chưa có nguồn gợi ý' })
            .refine((v) => v.trim() !== '', { message: 'Chưa có nguồn gợi ý' })
            .refine((v) => /^[A-Z_]{1,30}$/.test(v), { message: 'Nguồn gợi ý không hợp lệ' }),
          rank: z
            .number({ error: 'Chưa có thứ hạng' })
            .int({ message: 'Thứ hạng từ 1 đến 100' })
            .min(1, { message: 'Thứ hạng từ 1 đến 100' })
            .max(100, { message: 'Thứ hạng từ 1 đến 100' }),
        },
        { error: 'Sản phẩm không được để trống' }
      ),
      { error: 'Chưa có sản phẩm nào' }
    )
    .min(1, { message: 'Chưa có sản phẩm nào' })
    .max(20, { message: 'Tối đa 20 sản phẩm mỗi lần' }),
});
export type EventRequest = z.infer<typeof eventSchema>;

/** Hàng "Vì bạn vừa xem / vừa thêm vào giỏ": món mới nhất trong 24 giờ và sản phẩm liên quan. */
async function recentActivity(accountId: number) {
  const since = new Date(now().getTime() - RECENT_WINDOW_HOURS * 3_600_000);
  const [view, cart] = await Promise.all([
    activityRepository.latestView(accountId, since),
    cartRepository.latestSince(accountId, since),
  ]);
  let latest: { productId: number; kind: 'VIEW' | 'CART' } | null = null;
  if (cart) {
    const variant = await variantRepository.findById(cart.variantId);
    // Bằng giờ thì CART đứng trước (như ORDER BY at DESC, kind của bản MySQL).
    if (variant && (!view || cart.updatedAt >= view.viewedAt)) {
      latest = { productId: variant.productId, kind: 'CART' };
    }
  }
  if (!latest && view) latest = { productId: view.productId, kind: 'VIEW' };
  if (!latest) return null;
  let related: RelatedProduct[];
  try {
    related = await catalogService.related(latest.productId);
  } catch (err) {
    if (err instanceof NotFoundError) return null;
    throw err;
  }
  const cartLines = await cartRepository.findCartOf(accountId);
  const inCart = new Set(
    (await variantRepository.findByIds(cartLines.map((c) => c.variantId))).map((v) => v.productId)
  );
  const products = related.filter((p) => p.source !== 'POPULAR' && !inCart.has(p.product.id));
  if (products.length === 0) return null;
  return {
    product: await catalogService.getCard(latest.productId),
    kind: latest.kind,
    products,
  };
}

/** Ngưỡng "đủ dữ liệu hành vi" BR-19, cùng cách đếm với lượt xem và ml-service. */
async function hasEnoughBehaviour(accountId: number): Promise<boolean> {
  if ((await orderQueries.countDelivered(accountId)) > 0) return true;
  const since = new Date(now().getTime() - VIEW_WINDOW_DAYS * 86_400_000);
  return (await activityRepository.countDistinctViewedSince(accountId, since)) >= VIEW_THRESHOLD;
}

/** Lượt hiện, lượt bấm gợi ý của một cặp vị trí, nguồn. */
export interface RecommendationEventCount {
  placement: string | null;
  source: string | null;
  shown: number;
  clicked: number;
}

/** Đếm lượt hiện, lượt bấm gợi ý trong [from, to) theo vị trí và nguồn. */
export function countRecommendationEvents(
  from: Date,
  to: Date
): Promise<RecommendationEventCount[]> {
  const count = (type: string) => ({ $sum: { $cond: [{ $eq: ['$eventType', type] }, 1, 0] } });
  return ProductEventLogModel.aggregate<RecommendationEventCount>([
    {
      $match: {
        eventType: { $in: ['RECOMMENDATION_SHOWN', 'RECOMMENDATION_CLICKED'] },
        createdAt: { $gte: from, $lt: to },
      },
    },
    {
      $group: {
        _id: { placement: '$placement', source: '$source' },
        shown: count('RECOMMENDATION_SHOWN'),
        clicked: count('RECOMMENDATION_CLICKED'),
      },
    },
    {
      $project: {
        _id: 0,
        placement: '$_id.placement',
        source: '$_id.source',
        shown: 1,
        clicked: 1,
      },
    },
  ]).exec();
}

/** Một dòng tỷ lệ bấm (%), làm tròn 2 chữ số; chưa có lượt hiện thì ctr null. */
export function ctrRow(
  placement: string | null,
  source: string | null,
  shown: number,
  clicked: number
) {
  const ctr = shown === 0 ? null : Math.round((clicked * 10000) / shown) / 100;
  return { placement, source, shown, clicked, ctr };
}

/** Gợi ý trang chủ (US-12, BR-19–BR-22) và thống kê lượt hiện, lượt bấm. */
export const recommendationService = {
  async forAccount(accountId: number) {
    const recent = await recentActivity(accountId);
    const inRecent = new Set(recent?.products.map((p) => p.product.id) ?? []);
    const updating =
      (await RecomputeRequestModel.countDocuments({ accountId, taskType: 'RECOMMENDATION' })) > 0;
    const rows = await RecommendationModel.find({ accountId })
      .sort({ rankPosition: 1 })
      .lean<Recommendation[]>()
      .exec();
    const cards = await availableCards(rows.map((r) => r.productId));
    const shown = rows
      .filter((r) => cards.has(r.productId) && !inRecent.has(r.productId))
      .slice(0, HOME_LIMIT);
    if (shown.length === 0) {
      const popular = (await toCards(await bestSellers(inRecent, {}, HOME_LIMIT))).map((card) => ({
        product: card,
        reason: BEST_SELLER,
        source: 'POPULAR',
      }));
      return { source: 'POPULAR', products: popular, recent, updatedSecondsAgo: null, updating };
    }
    const source = (await hasEnoughBehaviour(accountId)) ? 'BEHAVIOR' : 'SURVEY';
    const products = shown.map((r) => ({
      product: cards.get(r.productId)!,
      reason: r.reason,
      source,
    }));
    const updatedSecondsAgo = Math.max(
      0,
      Math.floor((now().getTime() - shown[0].generatedAt.getTime()) / 1000)
    );
    return { source, products, recent, updatedSecondsAgo, updating };
  },

  /** Ghi lượt hiện / lượt bấm; sản phẩm không tồn tại thì bỏ qua. */
  async record(accountId: number | null, request: EventRequest): Promise<void> {
    const eventType = request.type === 'SHOWN' ? 'RECOMMENDATION_SHOWN' : 'RECOMMENDATION_CLICKED';
    const existing = new Set(
      (await productRepository.findByIds([...new Set(request.items.map((i) => i.productId))])).map(
        (p) => p._id
      )
    );
    const at = now();
    await activityRepository.insertEvents(
      request.items
        .filter((i) => existing.has(i.productId))
        .map((i) => ({
          accountId,
          productId: i.productId,
          eventType,
          placement: request.placement,
          source: i.source,
          rankPosition: i.rank,
          createdAt: at,
        }))
    );
  },

  /** Tỷ lệ bấm theo vị trí rồi nguồn, mặc định 30 ngày gần nhất (giờ Việt Nam). */
  async ctr(from: string | null, to: string | null) {
    const end = to ?? vnToday(now());
    const start = from ?? addDays(end, -(DEFAULT_CTR_DAYS - 1));
    if (start > end) {
      throw new InvalidRequestError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }
    const counts = await countRecommendationEvents(
      startOfVnDay(start),
      startOfVnDay(addDays(end, 1))
    );
    const sortKey = (c: RecommendationEventCount) => `${c.placement}\u0000${c.source}`;
    const rows = counts
      .sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1))
      .map((c) => ctrRow(c.placement, c.source, c.shown, c.clicked));
    const total = ctrRow(
      null,
      null,
      counts.reduce((sum, c) => sum + c.shown, 0),
      counts.reduce((sum, c) => sum + c.clicked, 0)
    );
    return { from: start, to: end, total, rows };
  },
};
