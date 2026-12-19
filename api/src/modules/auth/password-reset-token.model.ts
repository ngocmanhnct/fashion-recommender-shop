import mongoose, { Schema } from 'mongoose';

/** Liên kết đặt lại mật khẩu (BR-47); chỉ lưu SHA-256 của mã. */
export interface PasswordResetToken {
  _id: number;
  accountId: number;
  tokenHash: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
}

const schema = new Schema<PasswordResetToken>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    tokenHash: { type: String, required: true, unique: true },
    createdAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { versionKey: false }
);
schema.index({ accountId: 1, createdAt: -1 });

export const PasswordResetTokenModel = mongoose.model<PasswordResetToken>(
  'PasswordResetToken',
  schema,
  'password_reset_token'
);
