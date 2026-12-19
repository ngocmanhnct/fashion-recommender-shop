import mongoose, { Schema } from 'mongoose';
import type { Role } from '../../core/auth/jwt.js';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

/** Tài khoản người dùng (collection account). */
export interface Account {
  _id: number;
  email: string;
  passwordHash: string;
  fullName: string;
  gender: Gender | null;
  /** Ngày sinh YYYY-MM-DD. */
  birthdate: string | null;
  role: Role;
  /**
   * Tăng mỗi khi giao dịch cần "khóa" tài khoản (giỏ hàng, đặt đơn...): 2 giao dịch cùng ghi trường
   * này thì 1 cái bị xung đột và chạy lại, thay SELECT … FOR UPDATE trên dòng account.
   */
  lockVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<Account>(
  {
    _id: { type: Number, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true },
    gender: { type: String, enum: ['MALE', 'FEMALE', 'OTHER'], default: null },
    birthdate: { type: String, default: null },
    role: { type: String, enum: ['CUSTOMER', 'ADMIN'], required: true, default: 'CUSTOMER' },
    lockVersion: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false }
);
schema.index({ role: 1, createdAt: 1 });

export const AccountModel = mongoose.model<Account>('Account', schema, 'account');
