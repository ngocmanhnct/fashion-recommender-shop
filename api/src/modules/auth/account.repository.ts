import { nextId } from '../../core/db/counters.js';
import type { Role } from '../../core/auth/jwt.js';
import { type Account, AccountModel, type Gender } from './account.model.js';
import { type PasswordResetToken, PasswordResetTokenModel } from './password-reset-token.model.js';

/** Truy cập collection account và password_reset_token. */
export const accountRepository = {
  findById(id: number): Promise<Account | null> {
    return AccountModel.findById(id).lean<Account>().exec();
  },

  findByEmail(email: string): Promise<Account | null> {
    return AccountModel.findOne({ email }).lean<Account>().exec();
  },

  async existsByEmail(email: string): Promise<boolean> {
    return (await AccountModel.exists({ email })) !== null;
  },

  async findByIds(ids: number[]): Promise<Account[]> {
    return AccountModel.find({ _id: { $in: ids } })
      .lean<Account[]>()
      .exec();
  },

  /** Tạo tài khoản; email trùng thì MongoServerError 11000. */
  async create(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    gender?: Gender | null;
    birthdate?: string | null;
    role: Role;
  }): Promise<Account> {
    const _id = await nextId('account');
    const doc = await AccountModel.create({
      _id,
      gender: null,
      birthdate: null,
      ...data,
    });
    return doc.toObject();
  },

  async update(
    id: number,
    fields: Partial<Pick<Account, 'fullName' | 'gender' | 'birthdate' | 'passwordHash'>>
  ): Promise<Account | null> {
    return AccountModel.findByIdAndUpdate(id, { $set: fields }, { returnDocument: 'after' })
      .lean<Account>()
      .exec();
  },

  /**
   * "Khóa" tài khoản trong giao dịch đang chạy (ghi lockVersion): 2 giao dịch cùng khóa 1 tài
   * khoản thì 1 cái xung đột ghi và chạy lại sau.
   */
  async lock(id: number): Promise<boolean> {
    const result = await AccountModel.updateOne({ _id: id }, { $inc: { lockVersion: 1 } });
    return result.matchedCount > 0;
  },
};

/** Truy cập collection password_reset_token. */
export const resetTokenRepository = {
  async create(data: Omit<PasswordResetToken, '_id' | 'usedAt'>): Promise<void> {
    await PasswordResetTokenModel.create({ _id: await nextId('password_reset_token'), ...data });
  },

  findByHash(tokenHash: string): Promise<PasswordResetToken | null> {
    return PasswordResetTokenModel.findOne({ tokenHash }).lean<PasswordResetToken>().exec();
  },

  countCreatedSince(accountId: number, since: Date): Promise<number> {
    return PasswordResetTokenModel.countDocuments({ accountId, createdAt: { $gt: since } }).exec();
  },

  /** Đánh dấu mọi liên kết chưa dùng của tài khoản là đã dùng. */
  async markAllUsed(accountId: number, at: Date): Promise<void> {
    await PasswordResetTokenModel.updateMany({ accountId, usedAt: null }, { $set: { usedAt: at } });
  },

  /** Dùng liên kết: chỉ thành công nếu chưa dùng (chặn 2 request đồng thời cùng 1 liên kết). */
  async markUsed(id: number, at: Date): Promise<boolean> {
    const result = await PasswordResetTokenModel.updateOne(
      { _id: id, usedAt: null },
      { $set: { usedAt: at } }
    );
    return result.modifiedCount > 0;
  },
};
