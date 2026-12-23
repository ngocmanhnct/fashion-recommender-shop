import { NotFoundError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { toLocalDateTime, vnToday } from '../../core/time/vn.js';
import type { Account } from '../auth/account.model.js';
import { accountRepository } from '../auth/account.repository.js';
import type { CustomerSegment } from './segment.model.js';
import { type Purchases, segmentRepository } from './segment.repository.js';
import { goalOf, suggest } from './segment-playbook.js';

/** Thứ tự hiện các nhóm: giá trị cao trước. Mã lạ (nếu ml-service thêm) đứng cuối. */
const SEGMENT_ORDER = ['VIP', 'LOYAL', 'SAVER', 'NEW', 'AT_RISK', 'LOST'];
const TOP_CATEGORIES = 5;
const CARE_LIST_SIZE = 20;
/** BR-44: quá nhịp mua khi số ngày chưa mua vượt 1,5 lần nhịp mua riêng... */
const CARE_FACTOR = 1.5;
/** ...và vượt 30 ngày, để khách mua dồn nhiều đơn trong vài ngày không bị báo nhầm. */
const CARE_MIN_DAYS = 30;
const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'];
const AGE_LIMITS: [number, string][] = [
  [18, 'UNDER_18'],
  [25, '18_24'],
  [35, '25_34'],
  [45, '35_44'],
  [55, '45_54'],
  [Infinity, '55_PLUS'],
];
const AGE_GROUPS = [...AGE_LIMITS.map(([, key]) => key), 'UNKNOWN'];
const DAY_MS = 86_400_000;

const percent = (part: number, total: number) =>
  total === 0 ? 0 : Math.round((part * 1000) / total) / 10;
const round1 = (value: number) => Math.round(value * 10) / 10;
const sum = (values: Iterable<number>) => [...values].reduce((a, b) => a + b, 0);
const average = (values: number[]) => (values.length === 0 ? 0 : sum(values) / values.length);
const days = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY_MS;

/** Nhóm tuổi tại ngày today; cả 2 ngày dạng YYYY-MM-DD. */
export function ageGroup(birthdate: string | null, today: string): string {
  if (!birthdate) return 'UNKNOWN';
  const hadBirthday = today.slice(5) >= birthdate.slice(5);
  const age = Number(today.slice(0, 4)) - Number(birthdate.slice(0, 4)) - (hadBirthday ? 0 : 1);
  return AGE_LIMITS.find(([limit]) => age < limit)![1];
}

function buckets(keys: string[], values: string[]) {
  return keys.map((key) => {
    const count = values.filter((v) => v === key).length;
    return { key, count, share: percent(count, values.length) };
  });
}

/** Nhịp mua riêng của khách mua từ 2 đơn: số ngày trung bình giữa 2 đơn liên tiếp. */
const intervalDays = (p: Purchases) => days(p.firstOrderAt, p.lastOrderAt) / (p.orders - 1);

/** Khách mua từ 2 đơn đang cần chăm sóc (BR-44), quá nhịp mua nhiều nhất trước. */
function needingCare(purchases: Purchases[], at: Date): Purchases[] {
  const overdue = (p: Purchases) => days(p.lastOrderAt, at) / Math.max(intervalDays(p), 1);
  return purchases
    .filter(
      (p) =>
        p.orders > 1 &&
        days(p.lastOrderAt, at) > Math.max(CARE_FACTOR * intervalDays(p), CARE_MIN_DAYS)
    )
    .sort((a, b) => overdue(b) - overdue(a));
}

function careCustomer(p: Purchases, account: Account | undefined, at: Date) {
  return {
    accountId: p.accountId,
    fullName: account?.fullName ?? null,
    email: account?.email ?? null,
    orders: p.orders,
    lastOrderAt: toLocalDateTime(p.lastOrderAt),
    purchaseIntervalDays: round1(intervalDays(p)),
    daysSinceLastOrder: Math.floor(days(p.lastOrderAt, at)),
  };
}

const displayOrder = (s: CustomerSegment) => {
  const index = SEGMENT_ORDER.indexOf(s.code);
  return index < 0 ? SEGMENT_ORDER.length : index;
};

/** Kết quả phân nhóm (US-19) và hồ sơ nhóm (US-25). Chỉ đọc: nhóm do ml-service ghi (BR-23). */
export const segmentService = {
  /** Nhóm theo mã; không có thì 404. */
  async require(code: string): Promise<CustomerSegment> {
    const segment = await segmentRepository.findByCode(code);
    if (!segment) throw new NotFoundError('Không tìm thấy nhóm khách hàng');
    return segment;
  },

  /** Lần huấn luyện gần nhất, các nhóm kèm số liệu hiện tại, số khách chưa phân nhóm (BR-24). */
  async overview() {
    const [training, segments, statRows, revenue, customers] = await Promise.all([
      segmentRepository.latestTraining(),
      segmentRepository.findAll(),
      segmentRepository.stats(),
      segmentRepository.revenueBySegment(),
      accountRepository.countCustomers(),
    ]);
    const stats = new Map(statRows.map((s) => [s._id, s]));
    const segmented = sum(statRows.map((s) => s.customers));
    const totalRevenue = sum(revenue.values());
    return {
      model: training && {
        clusterCount: training.clusterCount,
        elbowClusterCount: training.elbowClusterCount,
        customerCount: training.customerCount,
        silhouette: training.silhouette,
        trainedAt: toLocalDateTime(training.trainedAt),
      },
      segments: segments
        .sort((a, b) => displayOrder(a) - displayOrder(b))
        .map((s) => {
          const stat = stats.get(s._id);
          const own = revenue.get(s._id) ?? 0;
          return {
            code: s.code,
            name: s.name,
            description: s.description,
            customerCount: stat?.customers ?? 0,
            share: percent(stat?.customers ?? 0, segmented),
            avgRecency: round1(stat?.recency ?? 0),
            avgFrequency: round1(stat?.frequency ?? 0),
            avgMonetary: Math.round(stat?.monetary ?? 0),
            revenue: own,
            revenueShare: percent(own, totalRevenue),
            goal: goalOf(s.code),
          };
        }),
      segmentedCount: segmented,
      unsegmentedCount: Math.max(0, customers - segmented),
    };
  },

  /** Hồ sơ một nhóm: doanh thu, giá trị đơn, nhịp mua, danh mục, giới tính, tuổi, khách cần chăm. */
  async profile(code: string) {
    const segment = await this.require(code);
    const at = now();
    const memberIds = await segmentRepository.memberIds(segment._id);
    const [members, purchases, categories, revenues, assigned] = await Promise.all([
      accountRepository.findByIds(memberIds),
      segmentRepository.purchases(memberIds),
      segmentRepository.categoryQuantities(memberIds),
      segmentRepository.revenueBySegment(),
      segmentRepository.countAssigned(),
    ]);
    const accounts = new Map(members.map((a) => [a._id, a]));
    const revenue = revenues.get(segment._id) ?? 0;
    const orders = sum(purchases.map((p) => p.orders));
    const repeat = purchases.filter((p) => p.orders > 1);
    const avgOrderValue = orders === 0 ? 0 : Math.round(revenue / orders);
    const totalQuantity = sum(categories.map((c) => c.quantity));
    const care = needingCare(repeat, at);
    const today = vnToday(at);
    return {
      code: segment.code,
      name: segment.name,
      description: segment.description,
      customerCount: members.length,
      customerShare: percent(members.length, assigned),
      revenue,
      revenueShare: percent(revenue, sum(revenues.values())),
      deliveredOrders: orders,
      avgOrderValue,
      avgPurchaseIntervalDays:
        repeat.length === 0 ? null : round1(average(repeat.map(intervalDays))),
      repeatCustomers: repeat.length,
      avgTenureDays: round1(average(purchases.map((p) => days(p.firstOrderAt, at)))),
      topCategories: categories
        .slice(0, TOP_CATEGORIES)
        .map((c) => ({ ...c, share: percent(c.quantity, totalQuantity) })),
      genders: buckets(
        GENDERS,
        members.map((a) => a.gender ?? 'UNKNOWN')
      ),
      ageGroups: buckets(
        AGE_GROUPS,
        members.map((a) => ageGroup(a.birthdate, today))
      ),
      careCount: care.length,
      careList: care
        .slice(0, CARE_LIST_SIZE)
        .map((p) => careCustomer(p, accounts.get(p.accountId), at)),
      suggestion: suggest(segment.code, avgOrderValue),
    };
  },

  /** Mã tài khoản mọi khách cần chăm sóc của nhóm (BR-44), để tặng mã (US-24). */
  async careAccountIds(segmentId: number): Promise<number[]> {
    const purchases = await segmentRepository.purchases(
      await segmentRepository.memberIds(segmentId)
    );
    return needingCare(purchases, now()).map((p) => p.accountId);
  },
};
