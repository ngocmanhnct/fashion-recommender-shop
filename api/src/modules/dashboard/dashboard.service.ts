import { InvalidRequestError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { addDays, startOfVnDay, vnToday } from '../../core/time/vn.js';
import { ORDER_STATUSES } from '../order/order.model.js';
import {
  countRecommendationEvents,
  ctrRow,
  type RecommendationEventCount,
} from '../recommendation/recommendation.service.js';
import { dashboardRepository, type DayStatusRow } from './dashboard.repository.js';

const DEFAULT_DAYS = 30;
const MAX_DAYS = 366;
const TOP_PRODUCTS = 10;
/** Bấm gợi ý trong chừng này ngày trước lúc đặt thì tiền hàng được tính là từ gợi ý. */
const RECOMMENDATION_WINDOW_DAYS = 7;

const total = (rows: DayStatusRow[], field: 'orders' | 'total' | 'goods') =>
  rows.reduce((sum, r) => sum + r[field], 0);

/** Cộng lượt hiện, lượt bấm theo khóa (vị trí hoặc nguồn), xếp theo tên khóa. */
function group(counts: RecommendationEventCount[], key: 'placement' | 'source') {
  const groups = new Map<string, [number, number]>();
  for (const c of counts) {
    const name = String(c[key]);
    const [shown, clicked] = groups.get(name) ?? [0, 0];
    groups.set(name, [shown + c.shown, clicked + c.clicked]);
  }
  return [...groups].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** Trang tổng quan của admin (US-26, BR-45); ngày tính theo giờ Việt Nam. */
export const dashboardService = {
  /** Số liệu từ đầu ngày from đến hết ngày to; bỏ trống thì 30 ngày gần nhất. */
  async overview(from: string | null, to: string | null) {
    const end = to ?? vnToday(now());
    const start = from ?? addDays(end, -(DEFAULT_DAYS - 1));
    if (start > end) {
      throw new InvalidRequestError('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
    }
    if (addDays(start, MAX_DAYS) <= end) {
      throw new InvalidRequestError(`Chỉ xem được tối đa ${MAX_DAYS} ngày mỗi lần`);
    }
    const startAt = startOfVnDay(start);
    const endAt = startOfVnDay(addDays(end, 1));
    const [rows, topProducts, newCustomers, recommendedRevenue, events] = await Promise.all([
      dashboardRepository.byDayAndStatus(startAt, endAt),
      dashboardRepository.topProducts(startAt, endAt, TOP_PRODUCTS),
      dashboardRepository.newCustomers(startAt, endAt),
      dashboardRepository.recommendedRevenue(startAt, endAt, RECOMMENDATION_WINDOW_DAYS),
      countRecommendationEvents(startAt, endAt),
    ]);

    const delivered = rows.filter((r) => r.status === 'DELIVERED');
    const days = [];
    for (let date = start; date <= end; date = addDays(date, 1)) {
      const ofDay = rows.filter((r) => r.day === date);
      const deliveredOfDay = ofDay.filter((r) => r.status === 'DELIVERED');
      days.push({
        date,
        revenue: total(deliveredOfDay, 'total'),
        deliveredOrders: total(deliveredOfDay, 'orders'),
        orders: total(ofDay, 'orders'),
      });
    }
    const revenue = total(delivered, 'total');
    const deliveredOrders = total(delivered, 'orders');
    const goodsRevenue = total(delivered, 'goods');
    return {
      from: start,
      to: end,
      summary: {
        revenue,
        deliveredOrders,
        orders: total(rows, 'orders'),
        averageOrderValue: deliveredOrders === 0 ? null : Math.floor(revenue / deliveredOrders),
        newCustomers,
        goodsRevenue,
        recommendedRevenue,
        recommendedShare:
          goodsRevenue === 0 ? null : Math.round((recommendedRevenue * 10000) / goodsRevenue) / 100,
      },
      days,
      ordersByStatus: ORDER_STATUSES.map((status) => ({
        status,
        count: total(
          rows.filter((r) => r.status === status),
          'orders'
        ),
      })),
      topProducts,
      recommendations: {
        total: ctrRow(
          null,
          null,
          events.reduce((s, e) => s + e.shown, 0),
          events.reduce((s, e) => s + e.clicked, 0)
        ),
        byPlacement: group(events, 'placement').map(([name, v]) => ctrRow(name, null, ...v)),
        bySource: group(events, 'source').map(([name, v]) => ctrRow(null, name, ...v)),
      },
    };
  },
};
