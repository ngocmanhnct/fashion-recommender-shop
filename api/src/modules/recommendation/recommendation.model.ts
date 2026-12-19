import mongoose, { Schema } from 'mongoose';

/** Danh sách gợi ý riêng của khách, chỉ ml-service ghi (collection recommendation). */
export interface Recommendation {
  _id: unknown;
  accountId: number;
  productId: number;
  rankPosition: number;
  score: number;
  reason: string;
  generatedAt: Date;
}

const schema = new Schema<Recommendation>(
  {
    _id: { type: Schema.Types.Mixed },
    accountId: { type: Number, required: true },
    productId: { type: Number, required: true },
    rankPosition: { type: Number, required: true },
    score: { type: Number, required: true },
    reason: { type: String, required: true },
    generatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
schema.index({ accountId: 1, rankPosition: 1 });

export const RecommendationModel = mongoose.model<Recommendation>(
  'Recommendation',
  schema,
  'recommendation'
);
