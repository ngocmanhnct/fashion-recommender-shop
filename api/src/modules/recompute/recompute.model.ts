import mongoose, { Schema } from 'mongoose';

export type RecomputeTask = 'RECOMMENDATION' | 'SEGMENT_ASSIGN';

/**
 * Yêu cầu tính lại cho ml-service (collection recompute_request, BR-20). Mỗi (tài khoản, loại việc)
 * 1 bản ghi; ghi thêm thì giữ hạn sớm hơn và tăng version để ml-service biết có yêu cầu mới.
 */
export interface RecomputeRequest {
  _id: string;
  accountId: number;
  taskType: RecomputeTask;
  dueAt: Date;
  version: number;
  attempts: number;
  createdAt: Date;
}

const schema = new Schema<RecomputeRequest>(
  {
    _id: { type: String, required: true },
    accountId: { type: Number, required: true },
    taskType: { type: String, enum: ['RECOMMENDATION', 'SEGMENT_ASSIGN'], required: true },
    dueAt: { type: Date, required: true },
    version: { type: Number, required: true },
    attempts: { type: Number, default: 0 },
    createdAt: { type: Date, required: true },
  },
  { versionKey: false }
);
schema.index({ dueAt: 1 });
schema.index({ accountId: 1, taskType: 1 }, { unique: true });

export const RecomputeRequestModel = mongoose.model<RecomputeRequest>(
  'RecomputeRequest',
  schema,
  'recompute_request'
);
