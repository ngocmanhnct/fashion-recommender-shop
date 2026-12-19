import { ConflictError, InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { type Page, pageOf } from '../../core/http/page.js';
import { now } from '../../core/time/clock.js';
import { toLocalDateTime, VN_OFFSET_MS } from '../../core/time/vn.js';
import { isDuplicateKey } from '../auth/auth.service.js';
import { orderQueries } from '../order/order.queries.js';
import type { Voucher } from './voucher.model.js';
import { recipientRepository, voucherRepository } from './voucher.repository.js';
import type { VoucherRequest } from './voucher.schemas.js';

/** Tổng thanh toán sau giảm giá không dưới mức này (BR-32). */
export const MIN_ORDER_TOTAL = 5_000;
export const MAX_PAGE_SIZE = 50;
const DUPLICATE_CODE = 'Mã này đã có, hãy chọn mã khác';

/** Kết quả kiểm tra mã cho 1 đơn. */
export interface VoucherCheck {
  voucher: Voucher | null;
  discount: number;
  error: string | null;
}

/** Chữ hoa, bỏ khoảng trắng 2 đầu. */
export const normalizeCode = (code: string) => code.trim().toUpperCase();

/** "1.234.567". */
export const money = (amount: number) =>
  Math.trunc(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "HH:mm dd/MM/yyyy" giờ Việt Nam. */
function formatTime(date: Date): string {
  const d = new Date(date.getTime() + VN_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCHours())}:${p(d.getUTCMinutes())} ${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** Số tiền giảm trước khi áp trần BR-32. */
function rawDiscountFor(v: Voucher, subtotal: number): number {
  if (v.discountType === 'FIXED') return v.discountValue;
  const discount = Math.floor((subtotal * v.discountValue) / 100);
  return v.maxDiscountAmount === null ? discount : Math.min(discount, v.maxDiscountAmount);
}

/** Số tiền giảm thực nhận: không vượt tổng tiền hàng trừ mức sàn 5.000đ (BR-32). */
export function discountFor(v: Voucher, subtotal: number): number {
  return Math.min(rawDiscountFor(v, subtotal), Math.max(0, subtotal - MIN_ORDER_TOTAL));
}

const hasTotalUsesLeft = (v: Voucher) =>
  v.usageLimitTotal === null || v.usedCount < v.usageLimitTotal;

function statusOf(v: Voucher, at: Date): string {
  if (!v.active) return 'DISABLED';
  if (at > v.validUntil) return 'EXPIRED';
  if (!hasTotalUsesLeft(v)) return 'USED_UP';
  return at < v.validFrom ? 'SCHEDULED' : 'ACTIVE';
}

/** Mã cho trang quản trị. */
export function toVoucherResponse(v: Voucher, at: Date = now()) {
  return {
    id: v._id,
    code: v.code,
    discountType: v.discountType,
    discountValue: v.discountValue,
    minOrderAmount: v.minOrderAmount,
    maxDiscountAmount: v.maxDiscountAmount,
    validFrom: toLocalDateTime(v.validFrom),
    validUntil: toLocalDateTime(v.validUntil),
    usageLimitTotal: v.usageLimitTotal,
    usageLimitPerAccount: v.usageLimitPerAccount,
    usedCount: v.usedCount,
    remaining: v.usageLimitTotal === null ? null : Math.max(0, v.usageLimitTotal - v.usedCount),
    active: v.active,
    recipientsOnly: v.recipientsOnly,
    status: statusOf(v, at),
    createdAt: toLocalDateTime(v.createdAt),
  };
}
export type VoucherResponse = ReturnType<typeof toVoucherResponse>;

function validate(r: VoucherRequest): void {
  if (r.discountType === 'PERCENT' && r.discountValue > 100) {
    throw new InvalidRequestError('Giảm theo phần trăm chỉ từ 1 đến 100%');
  }
  if (r.discountType === 'FIXED' && r.maxDiscountAmount != null) {
    throw new InvalidRequestError('Trần giảm chỉ dùng cho mã giảm theo phần trăm');
  }
  if (r.validUntil <= r.validFrom) {
    throw new InvalidRequestError('Thời điểm hết hạn phải sau thời điểm bắt đầu');
  }
  if (
    r.usageLimitTotal != null &&
    r.usageLimitPerAccount != null &&
    r.usageLimitPerAccount > r.usageLimitTotal
  ) {
    throw new InvalidRequestError('Lượt dùng mỗi khách không được nhiều hơn tổng lượt dùng');
  }
}

function configOf(r: VoucherRequest) {
  return {
    discountType: r.discountType,
    discountValue: r.discountValue,
    minOrderAmount: !r.minOrderAmount ? null : r.minOrderAmount,
    maxDiscountAmount: r.maxDiscountAmount ?? null,
    validFrom: r.validFrom,
    validUntil: r.validUntil,
    usageLimitTotal: r.usageLimitTotal ?? null,
    usageLimitPerAccount: r.usageLimitPerAccount ?? null,
  };
}

async function get(id: number): Promise<Voucher> {
  const v = await voucherRepository.findById(id);
  if (!v) throw new NotFoundError('Không tìm thấy mã giảm giá');
  return v;
}

/** Lý do mã không dùng được cho khách với tiền hàng này, null nếu dùng được. */
async function problemOf(v: Voucher, accountId: number, subtotal: number): Promise<string | null> {
  const at = now();
  if (v.recipientsOnly) {
    const grant = await recipientRepository.find(v._id, accountId);
    if (!grant) return 'Mã này chỉ dành cho khách được tặng';
    if (grant.expiresAt && at > grant.expiresAt) return 'Mã giảm giá đã hết hạn';
  }
  if (!v.active) return 'Mã giảm giá đã ngừng áp dụng';
  if (at < v.validFrom) return `Mã giảm giá áp dụng từ ${formatTime(v.validFrom)}`;
  if (at > v.validUntil) return 'Mã giảm giá đã hết hạn';
  if (!hasTotalUsesLeft(v)) return 'Mã giảm giá đã hết lượt dùng';
  if (
    v.usageLimitPerAccount !== null &&
    (await orderQueries.countVoucherUses(accountId, v._id)) >= v.usageLimitPerAccount
  ) {
    return 'Bạn đã dùng hết lượt của mã này';
  }
  if (v.minOrderAmount !== null && subtotal < v.minOrderAmount) {
    return `Mã áp dụng cho đơn từ ${money(v.minOrderAmount)}đ, đơn của bạn còn thiếu ${money(v.minOrderAmount - subtotal)}đ`;
  }
  return null;
}

/** Mã giảm giá (US-21, US-22; BR-30–BR-33). */
export const voucherService = {
  async list(keyword: string | null, page: number, size: number): Promise<Page<VoucherResponse>> {
    if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
      throw new InvalidRequestError(`Trang bắt đầu từ 0, mỗi trang từ 1 đến ${MAX_PAGE_SIZE} mã`);
    }
    const term = (keyword ?? '').trim();
    if (term.length > 50) throw new InvalidRequestError('Từ khóa tối đa 50 ký tự');
    const { rows, total } = await voucherRepository.search(term, page * size, size);
    const at = now();
    return pageOf(
      rows.map((v) => toVoucherResponse(v, at)),
      page,
      size,
      total
    );
  },

  async create(request: VoucherRequest): Promise<VoucherResponse> {
    return toVoucherResponse(await this.createVoucher(request, false));
  },

  /** Tạo mã (công khai hoặc riêng cho người được tặng). */
  async createVoucher(request: VoucherRequest, recipientsOnly: boolean): Promise<Voucher> {
    validate(request);
    const code = normalizeCode(request.code);
    if (await voucherRepository.existsByCode(code)) throw new ConflictError(DUPLICATE_CODE);
    try {
      return await voucherRepository.create({
        code,
        ...configOf(request),
        active: true,
        recipientsOnly,
        createdAt: now(),
      });
    } catch (err) {
      if (isDuplicateKey(err)) throw new ConflictError(DUPLICATE_CODE);
      throw err;
    }
  },

  async update(id: number, request: VoucherRequest): Promise<VoucherResponse> {
    validate(request);
    const voucher = await get(id);
    const code = normalizeCode(request.code);
    if (code !== voucher.code) {
      if (voucher.usedCount > 0) {
        throw new ConflictError('Mã đã có người dùng nên không đổi được chuỗi mã');
      }
      if (await voucherRepository.existsByCode(code, id)) throw new ConflictError(DUPLICATE_CODE);
    }
    try {
      return toVoucherResponse(
        (await voucherRepository.update(id, { code, ...configOf(request) }))!
      );
    } catch (err) {
      if (isDuplicateKey(err)) throw new ConflictError(DUPLICATE_CODE);
      throw err;
    }
  },

  async setActive(id: number, active: boolean): Promise<VoucherResponse> {
    await get(id);
    return toVoucherResponse((await voucherRepository.update(id, { active }))!);
  },

  /** Kiểm tra mã cho đơn của khách. */
  async check(accountId: number, rawCode: string, subtotal: number): Promise<VoucherCheck> {
    const voucher = await voucherRepository.findByCode(normalizeCode(rawCode));
    if (!voucher) return { voucher: null, discount: 0, error: 'Mã giảm giá không đúng' };
    const problem = await problemOf(voucher, accountId, subtotal);
    if (problem) return { voucher: null, discount: 0, error: problem };
    return { voucher, discount: discountFor(voucher, subtotal), error: null };
  },

  /** Mã riêng được tặng còn dùng được ("Ưu đãi của bạn"). */
  async myVouchers(accountId: number) {
    const grants = await recipientRepository.grantsOf(accountId);
    if (grants.length === 0) return [];
    const expiries = new Map(grants.map((g) => [g.voucherId, g.expiresAt]));
    const vouchers = await voucherRepository.findByIds([...expiries.keys()]);
    const result = [];
    for (const v of vouchers) {
      if ((await problemOf(v, accountId, Number.MAX_SAFE_INTEGER)) !== null) continue;
      const own = expiries.get(v._id);
      const validUntil = own && own < v.validUntil ? own : v.validUntil;
      result.push({
        code: v.code,
        discountType: v.discountType,
        discountValue: v.discountValue,
        maxDiscountAmount: v.maxDiscountAmount,
        minOrderAmount: v.minOrderAmount,
        validUntilDate: validUntil,
      });
    }
    return result
      .sort((a, b) => a.validUntilDate.getTime() - b.validUntilDate.getTime())
      .map(({ validUntilDate, ...rest }) => ({
        ...rest,
        validUntil: toLocalDateTime(validUntilDate),
      }));
  },
};
