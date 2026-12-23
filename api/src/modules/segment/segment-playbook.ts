import type { DiscountType } from '../voucher/voucher.model.js';
import type { CampaignTarget } from './campaign.model.js';

/** Mức làm tròn lên của đơn tối thiểu gợi ý. */
const MIN_ORDER_STEP = 50_000;

/** Việc nên làm với một nhóm và ưu đãi gợi ý (US-24); admin sửa được trước khi tặng. */
export interface CampaignSuggestion {
  goal: string;
  reason: string;
  target: CampaignTarget;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number | null;
  validDays: number;
}

interface Play extends Omit<CampaignSuggestion, 'minOrderAmount'> {
  /** Đơn tối thiểu = số này × giá trị đơn trung bình của nhóm; không có thì không yêu cầu. */
  minOrderFactor?: number;
}

/** Cách chăm sóc theo mã nhóm ml-service đặt. Các con số là gợi ý ban đầu (giả định). */
const PLAYS: Record<string, Play> = {
  VIP: {
    goal: 'Giữ chân nhóm mang lại nhiều doanh thu nhất',
    reason:
      'Nhóm mang lại nhiều doanh thu nhất và vẫn mua đều. Mã nhỏ như lời cảm ơn là đủ, giảm sâu chỉ làm mất lợi nhuận.',
    target: 'ALL',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscountAmount: 200_000,
    validDays: 14,
  },
  LOYAL: {
    goal: 'Tăng giá trị mỗi đơn',
    reason:
      'Khách mua đều đặn. Mã cho đơn lớn hơn mức họ hay mua giúp mỗi lần mua mang về nhiều hơn.',
    target: 'ALL',
    discountType: 'FIXED',
    discountValue: 50_000,
    maxDiscountAmount: null,
    minOrderFactor: 1.3,
    validDays: 14,
  },
  SAVER: {
    goal: 'Khuyến khích đơn lớn hơn',
    reason:
      'Khách mua khá thường xuyên nhưng đơn nhỏ. Mức tối thiểu cao hơn đơn quen thuộc kéo giá trị đơn lên.',
    target: 'ALL',
    discountType: 'FIXED',
    discountValue: 30_000,
    maxDiscountAmount: null,
    minOrderFactor: 1.5,
    validDays: 7,
  },
  NEW: {
    goal: 'Có đơn thứ hai',
    reason:
      'Khách mới mua 1-2 đơn. Đơn thứ hai là lúc quyết định họ có thành khách quen hay không.',
    target: 'ALL',
    discountType: 'PERCENT',
    discountValue: 15,
    maxDiscountAmount: 50_000,
    validDays: 14,
  },
  AT_RISK: {
    goal: 'Kéo khách quay lại trước khi mất hẳn',
    reason:
      'Nhóm từng mua khá nhiều nhưng lâu chưa quay lại. Ưu tiên khách đã quá nhịp mua của chính họ; ưu đãi đủ mạnh, hạn ngắn để họ quyết định sớm.',
    target: 'CARE',
    discountType: 'PERCENT',
    discountValue: 20,
    maxDiscountAmount: 100_000,
    validDays: 7,
  },
  LOST: {
    goal: 'Thử kéo lại với chi phí thấp',
    reason:
      'Khách đã rất lâu không mua nên ít người quay lại. Tặng một lần, hạn ngắn, xem kết quả rồi mới tặng tiếp.',
    target: 'ALL',
    discountType: 'PERCENT',
    discountValue: 25,
    maxDiscountAmount: 80_000,
    validDays: 7,
  },
};

const DEFAULT_PLAY: Play = {
  goal: 'Chăm sóc nhóm khách',
  reason: 'Tặng ưu đãi nhỏ rồi xem bao nhiêu khách quay lại mua.',
  target: 'ALL',
  discountType: 'PERCENT',
  discountValue: 10,
  maxDiscountAmount: 50_000,
  validDays: 14,
};

const playOf = (code: string): Play => (Object.hasOwn(PLAYS, code) ? PLAYS[code] : DEFAULT_PLAY);

/** Mục tiêu ngắn gọn của nhóm, hiện trên thẻ nhóm. */
export const goalOf = (code: string): string => playOf(code).goal;

/** Đơn tối thiểu bằng factor lần giá trị đơn trung bình, làm tròn lên bội 50.000đ. */
export function aboveAverage(avgOrderValue: number, factor: number): number | null {
  if (avgOrderValue <= 0) return null;
  return Math.ceil(Math.ceil(avgOrderValue * factor) / MIN_ORDER_STEP) * MIN_ORDER_STEP;
}

/** Gợi ý cho nhóm; avgOrderValue là giá trị đơn trung bình của nhóm (0 nếu chưa có đơn). */
export function suggest(code: string, avgOrderValue: number): CampaignSuggestion {
  const { minOrderFactor, ...play } = playOf(code);
  return {
    ...play,
    minOrderAmount: minOrderFactor ? aboveAverage(avgOrderValue, minOrderFactor) : null,
  };
}
