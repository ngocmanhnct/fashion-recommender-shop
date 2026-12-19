import { nextId } from '../../core/db/counters.js';
import { escapeRegex } from '../../core/text/normalize.js';
import {
  type Voucher,
  VoucherModel,
  type VoucherRecipient,
  VoucherRecipientModel,
} from './voucher.model.js';

/** Truy cập voucher, voucher_recipient. */
export const voucherRepository = {
  findById(id: number): Promise<Voucher | null> {
    return VoucherModel.findById(id).lean<Voucher>().exec();
  },
  findByIds(ids: number[]): Promise<Voucher[]> {
    return VoucherModel.find({ _id: { $in: ids } })
      .lean<Voucher[]>()
      .exec();
  },
  findByCode(code: string): Promise<Voucher | null> {
    return VoucherModel.findOne({ code }).lean<Voucher>().exec();
  },
  async existsByCode(code: string, exceptId?: number): Promise<boolean> {
    const filter: Record<string, unknown> = { code };
    if (exceptId !== undefined) filter._id = { $ne: exceptId };
    return (await VoucherModel.exists(filter)) !== null;
  },
  async search(keyword: string, skip: number, limit: number) {
    const filter = keyword ? { code: { $regex: escapeRegex(keyword), $options: 'i' } } : {};
    const [rows, total] = await Promise.all([
      VoucherModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean<Voucher[]>()
        .exec(),
      VoucherModel.countDocuments(filter).exec(),
    ]);
    return { rows, total };
  },
  async create(data: Omit<Voucher, '_id' | 'usedCount'>): Promise<Voucher> {
    const doc = await VoucherModel.create({ _id: await nextId('voucher'), usedCount: 0, ...data });
    return doc.toObject();
  },
  update(id: number, fields: Partial<Voucher>): Promise<Voucher | null> {
    return VoucherModel.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after' })
      .lean<Voucher>()
      .exec();
  },
  /** Cộng 1 lượt dùng nếu còn lượt (2 khách cùng dùng lượt cuối thì chỉ 1 người được). */
  async tryUse(id: number): Promise<boolean> {
    const result = await VoucherModel.updateOne(
      {
        _id: id,
        $or: [{ usageLimitTotal: null }, { $expr: { $lt: ['$usedCount', '$usageLimitTotal'] } }],
      },
      { $inc: { usedCount: 1 } }
    );
    return result.modifiedCount > 0;
  },
  /** Trả 1 lượt khi đơn dùng mã bị hủy (BR-33). */
  async release(id: number): Promise<void> {
    await VoucherModel.updateOne({ _id: id, usedCount: { $gt: 0 } }, { $inc: { usedCount: -1 } });
  },
};

/** Truy cập voucher_recipient. */
export const recipientRepository = {
  find(voucherId: number, accountId: number): Promise<VoucherRecipient | null> {
    return VoucherRecipientModel.findOne({ voucherId, accountId, heldOut: false })
      .lean<VoucherRecipient>()
      .exec();
  },
  grantsOf(accountId: number): Promise<VoucherRecipient[]> {
    return VoucherRecipientModel.find({ accountId, heldOut: false })
      .lean<VoucherRecipient[]>()
      .exec();
  },
  async addAll(
    voucherId: number,
    accountIds: number[],
    grantedAt: Date,
    expiresAt: Date | null = null,
    heldOut = false
  ): Promise<void> {
    if (accountIds.length === 0) return;
    await VoucherRecipientModel.insertMany(
      accountIds.map((accountId) => ({
        _id: `${voucherId}:${accountId}`,
        voucherId,
        accountId,
        heldOut,
        grantedAt,
        expiresAt,
      }))
    );
  },
  byVouchers(voucherIds: number[]): Promise<VoucherRecipient[]> {
    return VoucherRecipientModel.find({ voucherId: { $in: voucherIds } })
      .lean<VoucherRecipient[]>()
      .exec();
  },
};
