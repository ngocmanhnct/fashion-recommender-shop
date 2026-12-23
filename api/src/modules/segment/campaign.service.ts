import { randomInt } from 'node:crypto';
import { withTransaction } from '../../core/db/transaction.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';
import { toLocalDateTime } from '../../core/time/vn.js';
import { isDuplicateKey } from '../auth/auth.service.js';
import type { Voucher } from '../voucher/voucher.model.js';
import { recipientRepository, voucherRepository } from '../voucher/voucher.repository.js';
import { toVoucherResponse, voucherService } from '../voucher/voucher.service.js';
import type { SegmentCampaign } from './campaign.model.js';
import {
  campaignRepository,
  entryRepository,
  type GroupBehavior,
  type Outcome,
} from './campaign.repository.js';
import type { CampaignRequest } from './campaign.schemas.js';
import type { CustomerSegment } from './segment.model.js';
import { segmentRepository } from './segment.repository.js';
import { segmentService } from './segment.service.js';

const MAX_CAMPAIGNS = 50;
const AUTO_RUNNING =
  'Nhóm đang có chương trình tự tặng mã. Dừng chương trình đó trước khi bật chương trình mới';

const round1 = (value: number) => Math.round(value * 10) / 10;

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Tỷ lệ khách đã mua (%), làm tròn 1 chữ số; null khi nhóm không có khách. */
function rate(group: GroupBehavior | undefined): number | null {
  return !group || group.customers === 0 ? null : round1((group.buyers * 100) / group.customers);
}

/**
 * Lãi tăng thêm nhờ mã: (tiền hàng của khách nhận mã − tiền hàng của khách bị giữ lại quy về cùng số
 * khách) × lãi gộp − tiền đã giảm. Null khi không có nhóm đối chứng hoặc chưa nhập lãi gộp.
 */
export function incrementalProfit(
  treated: GroupBehavior | undefined,
  held: GroupBehavior | undefined,
  marginPercent: number | null,
  discount: number
): number | null {
  if (!treated || !held || held.customers === 0 || marginPercent === null) return null;
  const baseline = (held.goods * treated.customers) / held.customers;
  return Math.round(((treated.goods - baseline) * marginPercent) / 100 - discount);
}

function toResponse(
  c: SegmentCampaign,
  voucher: Voucher,
  outcome: Outcome | undefined,
  behaviors: GroupBehavior[]
) {
  const treated = behaviors.find((b) => !b.heldOut);
  const held = behaviors.find((b) => b.heldOut);
  const purchaseRate = rate(treated);
  const holdoutPurchaseRate = rate(held);
  const buyers = outcome?.buyers ?? 0;
  const revenue = outcome?.revenue ?? 0;
  const discount = outcome?.discount ?? 0;
  return {
    id: c._id,
    segmentCode: c.segmentCode,
    segmentName: c.segmentName,
    target: c.target,
    validDays: c.validDays,
    autoEnabled: c.autoEnabled,
    createdAt: toLocalDateTime(c.createdAt),
    recipientCount: c.recipientCount,
    voucher: toVoucherResponse(voucher),
    buyers,
    conversionRate: c.recipientCount === 0 ? 0 : round1((buyers * 100) / c.recipientCount),
    orders: outcome?.orders ?? 0,
    revenue,
    discount,
    revenuePerDiscount: discount === 0 ? null : round1(revenue / discount),
    holdoutPercent: c.holdoutPercent,
    holdoutCount: c.holdoutCount,
    maxRecipients: c.maxRecipients,
    grossMarginPercent: c.grossMarginPercent,
    purchaseRate,
    holdoutPurchaseRate,
    liftPoints:
      purchaseRate === null || holdoutPurchaseRate === null
        ? null
        : round1(purchaseRate - holdoutPurchaseRate),
    incrementalProfit: incrementalProfit(treated, held, c.grossMarginPercent, discount),
  };
}
export type CampaignResponse = ReturnType<typeof toResponse>;

/** Ghép chiến dịch với mã và kết quả tính đến lúc gọi. */
async function withResults(campaigns: SegmentCampaign[]): Promise<CampaignResponse[]> {
  if (campaigns.length === 0) return [];
  const voucherIds = campaigns.map((c) => c.voucherId);
  const [vouchers, outcomes, behaviors] = await Promise.all([
    voucherRepository.findByIds(voucherIds),
    campaignRepository.outcomes(voucherIds),
    campaignRepository.behaviors(voucherIds),
  ]);
  return campaigns.map((c) =>
    toResponse(
      c,
      vouchers.find((v) => v._id === c.voucherId)!,
      outcomes.find((o) => o.voucherId === c.voucherId),
      behaviors.filter((b) => b.voucherId === c.voucherId)
    )
  );
}

/**
 * Bật tự tặng: ghi trước nhóm hiện tại của mọi khách, để khách đang ở trong nhóm lúc bật không bị
 * coi là khách mới vào.
 */
async function createAuto(
  segment: CustomerSegment,
  request: CampaignRequest
): Promise<CampaignResponse> {
  if (request.validDays == null) {
    throw new InvalidRequestError('Chưa nhập số ngày khách được dùng mã');
  }
  if (await campaignRepository.hasRunningAuto(segment.code)) throw new ConflictError(AUTO_RUNNING);
  const at = now();
  await entryRepository.sync(at);
  const voucher = await voucherService.createVoucher(request.voucher, true);
  try {
    const campaign = await campaignRepository.insert({
      segmentCode: segment.code,
      segmentName: segment.name,
      target: 'AUTO',
      validDays: request.validDays,
      autoEnabled: true,
      holdoutPercent: request.holdoutPercent ?? 0,
      maxRecipients: request.maxRecipients ?? null,
      grossMarginPercent: request.grossMarginPercent ?? null,
      voucherId: voucher._id,
      recipientCount: 0,
      holdoutCount: 0,
      createdAt: at,
    });
    return toResponse(campaign, voucher, undefined, []);
  } catch (err) {
    if (isDuplicateKey(err)) throw new ConflictError(AUTO_RUNNING);
    throw err;
  }
}

/**
 * Chiến dịch ưu đãi theo nhóm (US-24, BR-43): tặng mã riêng cho cả nhóm, cho khách cần chăm sóc,
 * hoặc tự tặng cho khách mới vào nhóm; đo kết quả bằng đơn dùng mã và so với nhóm đối chứng.
 */
export const campaignService = {
  create(segmentCode: string, request: CampaignRequest): Promise<CampaignResponse> {
    return withTransaction(async () => {
      const segment = await segmentService.require(segmentCode);
      if (request.target === 'AUTO') return createAuto(segment, request);
      const recipients =
        request.target === 'ALL'
          ? await segmentRepository.memberIds(segment._id)
          : await segmentService.careAccountIds(segment._id);
      if (recipients.length === 0) {
        throw new ConflictError(
          request.target === 'ALL'
            ? 'Nhóm chưa có khách nào để tặng mã'
            : 'Nhóm hiện không có khách cần chăm sóc'
        );
      }
      const holdoutPercent = request.holdoutPercent ?? 0;
      const holdoutCount = Math.floor((recipients.length * holdoutPercent) / 100);
      const shuffled = shuffle(recipients);
      const held = shuffled.slice(0, holdoutCount);
      const treated = shuffled.slice(holdoutCount);
      const at = now();
      const voucher = await voucherService.createVoucher(request.voucher, true);
      await recipientRepository.addAll(voucher._id, treated, at);
      await recipientRepository.addAll(voucher._id, held, at, null, true);
      const campaign = await campaignRepository.insert({
        segmentCode: segment.code,
        segmentName: segment.name,
        target: request.target,
        validDays: null,
        autoEnabled: false,
        holdoutPercent,
        maxRecipients: null,
        grossMarginPercent: request.grossMarginPercent ?? null,
        voucherId: voucher._id,
        recipientCount: treated.length,
        holdoutCount: held.length,
        createdAt: at,
      });
      return toResponse(campaign, voucher, undefined, []);
    });
  },

  /** Dừng tự tặng: khách vào nhóm sau đó không nhận mã nữa, khách đã nhận vẫn dùng được. */
  async stopAuto(id: number): Promise<CampaignResponse> {
    const campaign = await campaignRepository.findById(id);
    if (!campaign) throw new NotFoundError('Không tìm thấy chiến dịch');
    if (campaign.target !== 'AUTO') {
      throw new InvalidRequestError('Chỉ dừng được chương trình tự tặng mã');
    }
    return (await withResults([(await campaignRepository.stopAuto(id))!]))[0];
  },

  /**
   * Một lượt tự tặng: ghi lúc vào nhóm của khách vừa đổi nhóm, rồi tặng mã của các chương trình đang
   * chạy cho khách vào nhóm sau lúc bật, không quá trần. Mỗi khách có xác suất bằng tỷ lệ giữ lại để
   * vào nhóm đối chứng. Trả về số khách vừa được tặng.
   */
  grantAutoOffers(): Promise<number> {
    return withTransaction(async () => {
      const at = now();
      await entryRepository.sync(at);
      let granted = 0;
      for (const campaign of await campaignRepository.runningAutos()) {
        const voucher = await voucherRepository.findById(campaign.voucherId);
        if (!voucher?.active || voucher.validFrom > at || voucher.validUntil <= at) continue;
        const limit =
          campaign.maxRecipients === null
            ? Infinity
            : campaign.maxRecipients - campaign.recipientCount - campaign.holdoutCount;
        if (limit <= 0) continue;
        const treated: number[] = [];
        const held: number[] = [];
        for (const accountId of await entryRepository.eligibleForAuto(campaign, at, limit)) {
          (randomInt(100) < campaign.holdoutPercent ? held : treated).push(accountId);
        }
        if (treated.length + held.length === 0) continue;
        const personal = new Date(at.getTime() + campaign.validDays! * 86_400_000);
        const expiresAt = personal < voucher.validUntil ? personal : voucher.validUntil;
        await recipientRepository.addAll(voucher._id, treated, at, expiresAt);
        await recipientRepository.addAll(voucher._id, held, at, expiresAt, true);
        await campaignRepository.addCounts(campaign._id, treated.length, held.length);
        granted += treated.length;
      }
      return granted;
    });
  },

  /** Các chiến dịch kèm kết quả, mới nhất trước (tối đa 50); mã nhóm trống là mọi nhóm. */
  async list(segmentCode: string | null): Promise<CampaignResponse[]> {
    const code = (segmentCode ?? '').trim();
    if (code.length > 20) throw new InvalidRequestError('Mã nhóm tối đa 20 ký tự');
    return withResults(await campaignRepository.latest(code, MAX_CAMPAIGNS));
  },
};
