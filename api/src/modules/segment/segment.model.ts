import mongoose, { Schema } from 'mongoose';

/**
 * Một lần huấn luyện mô hình phân nhóm (collection segment_model, BR-23). Chỉ ml-service ghi; API
 * chỉ đọc. mean/std là tham số chuẩn hóa ln(1 + R/F/M).
 */
export interface SegmentTraining {
  _id: number;
  clusterCount: number;
  elbowClusterCount: number;
  customerCount: number;
  silhouette: number;
  logRecencyMean: number;
  logRecencyStd: number;
  logFrequencyMean: number;
  logFrequencyStd: number;
  logMonetaryMean: number;
  logMonetaryStd: number;
  trainedAt: Date;
}

const number = { type: Number, required: true } as const;

export const SegmentTrainingModel = mongoose.model<SegmentTraining>(
  'SegmentTraining',
  new Schema<SegmentTraining>(
    {
      _id: number,
      clusterCount: number,
      elbowClusterCount: number,
      customerCount: number,
      silhouette: number,
      logRecencyMean: number,
      logRecencyStd: number,
      logFrequencyMean: number,
      logFrequencyStd: number,
      logMonetaryMean: number,
      logMonetaryStd: number,
      trainedAt: { type: Date, required: true },
    },
    { versionKey: false }
  ),
  'segment_model'
);

/** Một nhóm của lần huấn luyện mới nhất (collection customer_segment). Chỉ ml-service ghi. */
export interface CustomerSegment {
  _id: number;
  modelId: number;
  /** VIP, LOYAL, SAVER, NEW, AT_RISK, LOST. */
  code: string;
  name: string;
  /** Ý nghĩa, số liệu trung bình và gợi ý chăm sóc. */
  description: string;
  centerRecency: number;
  centerFrequency: number;
  centerMonetary: number;
  computedAt: Date;
}

export const CustomerSegmentModel = mongoose.model<CustomerSegment>(
  'CustomerSegment',
  new Schema<CustomerSegment>(
    {
      _id: number,
      modelId: number,
      code: { type: String, required: true, unique: true },
      name: { type: String, required: true },
      description: { type: String, required: true },
      centerRecency: number,
      centerFrequency: number,
      centerMonetary: number,
      computedAt: { type: Date, required: true },
    },
    { versionKey: false }
  ),
  'customer_segment'
);

/**
 * Nhóm hiện tại của một khách và R, F, M lúc xếp nhóm (collection account_segment, `_id` là mã tài
 * khoản). Khách chưa có đơn Đã giao không có bản ghi (BR-24). Chỉ ml-service ghi.
 */
export interface AccountSegment {
  _id: number;
  segmentId: number;
  rfmRecency: number;
  rfmFrequency: number;
  rfmMonetary: number;
  computedAt: Date;
}

const accountSegmentSchema = new Schema<AccountSegment>(
  {
    _id: number,
    segmentId: number,
    rfmRecency: number,
    rfmFrequency: number,
    rfmMonetary: number,
    computedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
accountSegmentSchema.index({ segmentId: 1 });

export const AccountSegmentModel = mongoose.model<AccountSegment>(
  'AccountSegment',
  accountSegmentSchema,
  'account_segment'
);
