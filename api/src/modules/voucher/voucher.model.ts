import mongoose, { Schema } from 'mongoose';

export type DiscountType = 'PERCENT' | 'FIXED';

/** Mã giảm giá (collection voucher, BR-30–BR-33). Thời hạn là thời điểm thật (UTC). */
export interface Voucher {
  _id: number;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minOrderAmount: number | null;
  maxDiscountAmount: number | null;
  validFrom: Date;
  validUntil: Date;
  usageLimitTotal: number | null;
  usageLimitPerAccount: number | null;
  /** Chỉ đổi bằng câu cập nhật có điều kiện (tryUse/release). */
  usedCount: number;
  active: boolean;
  /** Mã riêng: chỉ khách có trong voucher_recipient dùng được (US-24). */
  recipientsOnly: boolean;
  createdAt: Date;
}

const voucherSchema = new Schema<Voucher>(
  {
    _id: { type: Number, required: true },
    code: { type: String, required: true, unique: true },
    discountType: { type: String, enum: ['PERCENT', 'FIXED'], required: true },
    discountValue: { type: Number, required: true },
    minOrderAmount: { type: Number, default: null },
    maxDiscountAmount: { type: Number, default: null },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    usageLimitTotal: { type: Number, default: null },
    usageLimitPerAccount: { type: Number, default: null },
    usedCount: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    recipientsOnly: { type: Boolean, default: false },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);
voucherSchema.index({ createdAt: -1, _id: -1 });

export const VoucherModel = mongoose.model<Voucher>('Voucher', voucherSchema, 'voucher');

/** Khách được tặng mã riêng (collection voucher_recipient). */
export interface VoucherRecipient {
  _id: string;
  voucherId: number;
  accountId: number;
  heldOut: boolean;
  grantedAt: Date;
  /** Hạn riêng của khách (mã tự tặng), null = theo hạn của mã. */
  expiresAt: Date | null;
}

const recipientSchema = new Schema<VoucherRecipient>(
  {
    _id: { type: String, required: true },
    voucherId: { type: Number, required: true },
    accountId: { type: Number, required: true },
    heldOut: { type: Boolean, default: false },
    grantedAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null },
  },
  { versionKey: false }
);
recipientSchema.index({ accountId: 1, voucherId: 1 });
recipientSchema.index({ voucherId: 1 });

export const VoucherRecipientModel = mongoose.model<VoucherRecipient>(
  'VoucherRecipient',
  recipientSchema,
  'voucher_recipient'
);
