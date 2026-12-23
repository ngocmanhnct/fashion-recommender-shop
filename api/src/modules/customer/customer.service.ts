import { InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { type Page, pageOf } from '../../core/http/page.js';
import { toLocalDateTime } from '../../core/time/vn.js';
import type { Account } from '../auth/account.model.js';
import { accountRepository } from '../auth/account.repository.js';
import { toOrderSummary } from '../order/order.mapper.js';
import { orderQueries } from '../order/order.queries.js';
import { orderRepository } from '../order/order.repository.js';
import { MAX_PAGE_SIZE } from '../order/order.service.js';
import { MAX_KEYWORD_LENGTH } from '../order/order-admin.service.js';
import { segmentRepository } from '../segment/segment.repository.js';

/** Giá trị lọc "chưa được phân nhóm" (BR-24) của tham số segment. */
const UNSEGMENTED = 'NONE';

function checkPage(page: number, size: number): void {
  if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
    throw new InvalidRequestError(`Trang bắt đầu từ 0, mỗi trang từ 1 đến ${MAX_PAGE_SIZE} khách`);
  }
}

async function requireCustomer(id: number): Promise<Account> {
  const account = await accountRepository.findById(id);
  if (account?.role !== 'CUSTOMER') throw new NotFoundError('Không tìm thấy khách hàng');
  return account;
}

/** Điều kiện lọc mã tài khoản theo nhóm; null là không lọc. */
async function segmentFilter(code: string): Promise<{ $in: number[] } | { $nin: number[] } | null> {
  if (!code) return null;
  if (!/^[A-Z_]{1,20}$/.test(code)) throw new InvalidRequestError('Mã nhóm không hợp lệ');
  if (code === UNSEGMENTED) return { $nin: await segmentRepository.memberIds(null) };
  const segment = await segmentRepository.findByCode(code);
  return { $in: segment ? await segmentRepository.memberIds(segment._id) : [] };
}

/** Xem khách hàng cho admin (US-18). Chỉ đọc. */
export const customerService = {
  /** Danh sách khách, mới đăng ký trước; keyword khớp một phần họ tên (bỏ dấu) hoặc email. */
  async list(keyword: string | null, segment: string | null, page: number, size: number) {
    checkPage(page, size);
    const cleaned = (keyword ?? '').trim();
    if (cleaned.length > MAX_KEYWORD_LENGTH) {
      throw new InvalidRequestError(`Từ khóa tối đa ${MAX_KEYWORD_LENGTH} ký tự`);
    }
    const ids = await segmentFilter((segment ?? '').trim());
    const { rows, total } = await accountRepository.searchCustomers(
      cleaned,
      ids,
      page * size,
      size
    );
    const accountIds = rows.map((a) => a._id);
    const [counts, assignments, segments] = await Promise.all([
      orderQueries.countByAccounts(accountIds),
      segmentRepository.assignmentsOf(accountIds),
      segmentRepository.findAll(),
    ]);
    const labels = new Map(segments.map((s) => [s._id, { code: s.code, name: s.name }]));
    const segmentOf = new Map(assignments.map((a) => [a._id, labels.get(a.segmentId)]));
    return pageOf(
      rows.map((a) => ({
        id: a._id,
        fullName: a.fullName,
        email: a.email,
        createdAt: toLocalDateTime(a.createdAt),
        orderCount: counts.get(a._id) ?? 0,
        segment: segmentOf.get(a._id) ?? null,
      })),
      page,
      size,
      total
    );
  },

  /** Thông tin, thống kê đơn và nhóm hiện tại của một khách. */
  async get(id: number) {
    const account = await requireCustomer(id);
    const [totals, assignment] = await Promise.all([
      orderQueries.totalsForAccount(id),
      segmentRepository.assignmentOf(id),
    ]);
    const segment = assignment && (await segmentRepository.findById(assignment.segmentId));
    return {
      id: account._id,
      fullName: account.fullName,
      email: account.email,
      gender: account.gender,
      birthdate: account.birthdate,
      createdAt: toLocalDateTime(account.createdAt),
      orderCount: totals.orders,
      deliveredOrderCount: totals.delivered,
      deliveredTotal: totals.deliveredAmount,
      segment:
        assignment && segment
          ? {
              code: segment.code,
              name: segment.name,
              description: segment.description,
              recency: assignment.rfmRecency,
              frequency: assignment.rfmFrequency,
              monetary: assignment.rfmMonetary,
              computedAt: toLocalDateTime(assignment.computedAt),
            }
          : null,
    };
  },

  /** Lịch sử đơn của một khách, mới nhất trước. */
  async orders(
    id: number,
    page: number,
    size: number
  ): Promise<Page<ReturnType<typeof toOrderSummary>>> {
    checkPage(page, size);
    await requireCustomer(id);
    const { rows, total } = await orderRepository.page({ accountId: id }, page * size, size);
    return pageOf(rows.map(toOrderSummary), page, size, total);
  },
};
