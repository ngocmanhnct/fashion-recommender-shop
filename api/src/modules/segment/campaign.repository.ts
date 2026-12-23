import { nextId } from '../../core/db/counters.js';
import { OrderModel } from '../order/order.model.js';
import { VoucherRecipientModel } from '../voucher/voucher.model.js';
import {
  type SegmentCampaign,
  SegmentCampaignModel,
  type SegmentEntry,
  SegmentEntryModel,
} from './campaign.model.js';
import { segmentRepository } from './segment.repository.js';

/** Mỗi khách nhận tối đa 1 mã tự tặng trong chừng này ngày, dù đổi nhóm nhiều lần (BR-43). */
export const AUTO_OFFER_COOLDOWN_DAYS = 30;

/** Kết quả một mã: đơn chưa hủy dùng mã. */
export interface Outcome {
  voucherId: number;
  orders: number;
  buyers: number;
  revenue: number;
  discount: number;
}

/** Hành vi mua của khách nhận mã (heldOut = false) hoặc khách bị giữ lại của một mã. */
export interface GroupBehavior {
  voucherId: number;
  heldOut: boolean;
  customers: number;
  /** Số khách đặt ít nhất 1 đơn chưa hủy trong khoảng đo, dùng mã hay không. */
  buyers: number;
  /** Tổng tiền hàng trước giảm của các đơn đó. */
  goods: number;
}

/** Truy cập segment_campaign và kết quả của chiến dịch. */
export const campaignRepository = {
  findById(id: number): Promise<SegmentCampaign | null> {
    return SegmentCampaignModel.findById(id).lean<SegmentCampaign>().exec();
  },
  async insert(campaign: Omit<SegmentCampaign, '_id'>): Promise<SegmentCampaign> {
    const doc = await SegmentCampaignModel.create({
      _id: await nextId('segment_campaign'),
      ...campaign,
    });
    return doc.toObject();
  },
  async hasRunningAuto(segmentCode: string): Promise<boolean> {
    return (await SegmentCampaignModel.exists({ segmentCode, autoEnabled: true })) !== null;
  },
  stopAuto(id: number): Promise<SegmentCampaign | null> {
    return SegmentCampaignModel.findByIdAndUpdate(
      id,
      { $set: { autoEnabled: false } },
      { returnDocument: 'after' }
    )
      .lean<SegmentCampaign>()
      .exec();
  },
  /** Mới nhất trước; segmentCode rỗng là mọi nhóm. */
  latest(segmentCode: string, limit: number): Promise<SegmentCampaign[]> {
    return SegmentCampaignModel.find(segmentCode ? { segmentCode } : {})
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean<SegmentCampaign[]>()
      .exec();
  },
  /** Chương trình tự tặng đang bật, cũ nhất trước. */
  runningAutos(): Promise<SegmentCampaign[]> {
    return SegmentCampaignModel.find({ autoEnabled: true })
      .sort({ _id: 1 })
      .lean<SegmentCampaign[]>()
      .exec();
  },
  async addCounts(id: number, recipients: number, heldOut: number): Promise<void> {
    await SegmentCampaignModel.updateOne(
      { _id: id },
      { $inc: { recipientCount: recipients, holdoutCount: heldOut } }
    );
  },
  outcomes(voucherIds: number[]): Promise<Outcome[]> {
    return OrderModel.aggregate<Outcome>([
      { $match: { voucherId: { $in: voucherIds }, status: { $ne: 'CANCELLED' } } },
      {
        $group: {
          _id: '$voucherId',
          orders: { $sum: 1 },
          accounts: { $addToSet: '$accountId' },
          revenue: { $sum: '$totalAmount' },
          discount: { $sum: '$discountAmount' },
        },
      },
      {
        $project: {
          _id: 0,
          voucherId: '$_id',
          orders: 1,
          buyers: { $size: '$accounts' },
          revenue: 1,
          discount: 1,
        },
      },
    ]).exec();
  },
  /**
   * So khách nhận mã với khách bị giữ lại: đơn chưa hủy đặt từ lúc nhận đến hạn riêng (không có thì
   * hạn của mã). Mỗi mã tối đa 2 dòng.
   */
  behaviors(voucherIds: number[]): Promise<GroupBehavior[]> {
    return VoucherRecipientModel.aggregate<GroupBehavior>([
      { $match: { voucherId: { $in: voucherIds } } },
      { $lookup: { from: 'voucher', localField: 'voucherId', foreignField: '_id', as: 'voucher' } },
      { $unwind: '$voucher' },
      {
        $lookup: {
          from: 'orders',
          localField: 'accountId',
          foreignField: 'accountId',
          let: { from: '$grantedAt', to: { $ifNull: ['$expiresAt', '$voucher.validUntil'] } },
          pipeline: [
            {
              $match: {
                status: { $ne: 'CANCELLED' },
                $expr: {
                  $and: [{ $gte: ['$createdAt', '$$from'] }, { $lte: ['$createdAt', '$$to'] }],
                },
              },
            },
            { $project: { subtotalAmount: 1 } },
          ],
          as: 'orders',
        },
      },
      {
        $group: {
          _id: { voucherId: '$voucherId', heldOut: '$heldOut' },
          customers: { $sum: 1 },
          buyers: { $sum: { $cond: [{ $gt: [{ $size: '$orders' }, 0] }, 1, 0] } },
          goods: { $sum: { $sum: '$orders.subtotalAmount' } },
        },
      },
      {
        $project: {
          _id: 0,
          voucherId: '$_id.voucherId',
          heldOut: '$_id.heldOut',
          customers: 1,
          buyers: 1,
          goods: 1,
        },
      },
    ]).exec();
  },
};

/** Truy cập segment_entry: lúc khách vào nhóm và khách đủ điều kiện tự tặng. */
export const entryRepository = {
  /**
   * Ghi nhóm hiện tại của mọi khách đã phân nhóm: khách mới phân nhóm hoặc vừa đổi nhóm có lúc vào
   * nhóm là `at`, khách vẫn ở nhóm cũ giữ nguyên. Đổi nhóm khi mô hình đã khác lần ghi trước mà F, M
   * không đổi thì chỉ là do huấn luyện lại (movedByModel). Chỉ ghi các khách có thay đổi.
   */
  async sync(at: Date): Promise<void> {
    const segments = new Map((await segmentRepository.findAll()).map((s) => [s._id, s]));
    const assignments = await segmentRepository.allAssignments();
    const entries = new Map(
      (await SegmentEntryModel.find().lean<SegmentEntry[]>().exec()).map((e) => [e._id, e])
    );
    const changed: SegmentEntry[] = [];
    for (const a of assignments) {
      const segment = segments.get(a.segmentId);
      if (!segment) continue;
      const old = entries.get(a._id);
      const sameModel = old?.modelId === segment.modelId;
      const samePurchases =
        old?.rfmFrequency === a.rfmFrequency && old?.rfmMonetary === a.rfmMonetary;
      const stayed = old?.segmentCode === segment.code;
      if (stayed && sameModel && samePurchases) continue;
      changed.push({
        _id: a._id,
        segmentCode: segment.code,
        enteredAt: old && stayed ? old.enteredAt : at,
        modelId: segment.modelId,
        rfmFrequency: a.rfmFrequency,
        rfmMonetary: a.rfmMonetary,
        movedByModel: old ? (stayed ? old.movedByModel : !sameModel && samePurchases) : false,
      });
    }
    if (changed.length === 0) return;
    await SegmentEntryModel.bulkWrite(
      changed.map(({ _id, ...fields }) => ({
        updateOne: { filter: { _id }, update: { $set: fields }, upsert: true },
      }))
    );
  },

  /**
   * Khách nhận được mã của chương trình tự tặng: đang thuộc nhóm, vào nhóm sau lúc bật (không tính
   * đổi nhóm chỉ vì huấn luyện lại), chưa có trong danh sách của mã này và chưa nhận (hay bị giữ
   * lại ở) chương trình tự tặng nào trong 30 ngày qua. Vào nhóm sớm trước.
   */
  async eligibleForAuto(campaign: SegmentCampaign, at: Date, limit: number): Promise<number[]> {
    const entered = await SegmentEntryModel.find(
      {
        segmentCode: campaign.segmentCode,
        enteredAt: { $gt: campaign.createdAt },
        movedByModel: false,
      },
      { _id: 1 }
    )
      .sort({ enteredAt: 1, _id: 1 })
      .lean()
      .exec();
    if (entered.length === 0) return [];
    const ids = entered.map((e) => e._id);
    const assigned = new Set((await segmentRepository.assignmentsOf(ids)).map((a) => a._id));
    const autoVoucherIds = (
      await SegmentCampaignModel.find({ target: 'AUTO' }, { voucherId: 1 }).lean().exec()
    ).map((c) => c.voucherId);
    const blocked = await VoucherRecipientModel.distinct('accountId', {
      accountId: { $in: ids },
      $or: [
        { voucherId: campaign.voucherId },
        {
          voucherId: { $in: autoVoucherIds },
          grantedAt: { $gt: new Date(at.getTime() - AUTO_OFFER_COOLDOWN_DAYS * 86_400_000) },
        },
      ],
    }).exec();
    const excluded = new Set(blocked);
    return ids.filter((id) => assigned.has(id) && !excluded.has(id)).slice(0, limit);
  },
};
