import mongoose, { Schema } from 'mongoose';

/** Cả nhóm, chỉ khách cần chăm sóc (BR-44), hoặc tự tặng cho khách mới vào nhóm. */
export const CAMPAIGN_TARGETS = ['ALL', 'CARE', 'AUTO'] as const;
export type CampaignTarget = (typeof CAMPAIGN_TARGETS)[number];

/**
 * Một lần tặng mã riêng cho nhóm khách (collection segment_campaign, US-24). Mã và tên nhóm là bản
 * sao lúc tặng, vì ml-service ghi đè bảng nhóm mỗi lần huấn luyện lại.
 */
export interface SegmentCampaign {
  _id: number;
  segmentCode: string;
  segmentName: string;
  target: CampaignTarget;
  /** AUTO: số ngày mỗi khách được dùng mã kể từ lúc nhận. */
  validDays: number | null;
  autoEnabled: boolean;
  /** Phần trăm khách đủ điều kiện giữ lại làm nhóm đối chứng, không nhận mã. */
  holdoutPercent: number;
  /** AUTO: trần số khách, kể cả khách bị giữ lại. */
  maxRecipients: number | null;
  /** Lãi gộp trên tiền hàng (%), null là không tính lãi. */
  grossMarginPercent: number | null;
  voucherId: number;
  recipientCount: number;
  holdoutCount: number;
  createdAt: Date;
}

const campaignSchema = new Schema<SegmentCampaign>(
  {
    _id: { type: Number, required: true },
    segmentCode: { type: String, required: true },
    segmentName: { type: String, required: true },
    target: { type: String, enum: CAMPAIGN_TARGETS, required: true },
    validDays: { type: Number, default: null },
    autoEnabled: { type: Boolean, default: false },
    holdoutPercent: { type: Number, default: 0 },
    maxRecipients: { type: Number, default: null },
    grossMarginPercent: { type: Number, default: null },
    voucherId: { type: Number, required: true, unique: true },
    recipientCount: { type: Number, required: true },
    holdoutCount: { type: Number, default: 0 },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);
campaignSchema.index({ createdAt: -1, _id: -1 });
// Mỗi nhóm tối đa 1 chương trình tự tặng đang chạy, kể cả khi 2 request bật cùng lúc.
campaignSchema.index(
  { segmentCode: 1 },
  { unique: true, partialFilterExpression: { autoEnabled: true } }
);

export const SegmentCampaignModel = mongoose.model<SegmentCampaign>(
  'SegmentCampaign',
  campaignSchema,
  'segment_campaign'
);

/**
 * Lúc khách vào nhóm hiện tại (collection segment_entry, `_id` là mã tài khoản), do API ghi khi
 * thấy account_segment đổi.
 */
export interface SegmentEntry {
  _id: number;
  segmentCode: string;
  enteredAt: Date;
  modelId: number;
  rfmFrequency: number;
  rfmMonetary: number;
  /** Đổi nhóm chỉ vì huấn luyện lại (khách không mua thêm): chương trình tự tặng bỏ qua. */
  movedByModel: boolean;
}

const entrySchema = new Schema<SegmentEntry>(
  {
    _id: { type: Number, required: true },
    segmentCode: { type: String, required: true },
    enteredAt: { type: Date, required: true },
    modelId: { type: Number, required: true },
    rfmFrequency: { type: Number, required: true },
    rfmMonetary: { type: Number, required: true },
    movedByModel: { type: Boolean, default: false },
  },
  { versionKey: false }
);
entrySchema.index({ segmentCode: 1, enteredAt: 1 });

export const SegmentEntryModel = mongoose.model<SegmentEntry>(
  'SegmentEntry',
  entrySchema,
  'segment_entry'
);
