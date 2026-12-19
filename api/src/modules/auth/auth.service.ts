import bcrypt from 'bcrypt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { expirationSeconds, issueToken } from '../../core/auth/jwt.js';
import { afterCommit, withTransaction } from '../../core/db/transaction.js';
import {
  AppError,
  ConflictError,
  InvalidRequestError,
  NotFoundError,
} from '../../core/http/errors.js';
import { logger } from '../../core/logger.js';
import { sendEmailAsync } from '../../core/mail/email.js';
import { nfc } from '../../core/text/normalize.js';
import { now } from '../../core/time/clock.js';
import type { Account } from './account.model.js';
import { accountRepository, resetTokenRepository } from './account.repository.js';
import { type AccountResponse, toAccountResponse } from './auth.mapper.js';
import type {
  ChangePasswordRequest,
  LoginRequest,
  ProfileRequest,
  RegisterRequest,
} from './auth.schemas.js';
import * as attempts from './login-attempts.js';

const BCRYPT_ROUNDS = 10;
const EMAIL_TAKEN = 'Email đã được sử dụng cho một tài khoản khác';

/** Bcrypt của chuỗi ngẫu nhiên: email không tồn tại vẫn chạy bcrypt, không đo thời gian dò email. */
const dummyHash = bcrypt.hashSync(randomUUID(), BCRYPT_ROUNDS);

export const TOKEN_LIFETIME_MS = 30 * 60_000;
export const RESEND_INTERVAL_MS = 60_000;
export const MAX_EMAILS_PER_HOUR = 5;
export const RESET_SUBJECT = 'Đặt lại mật khẩu Fashion Shop';
export const INVALID_LINK =
  'Liên kết đặt lại mật khẩu không hợp lệ, đã dùng hoặc đã hết hạn. Hãy xin liên kết mới.';

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  account: AccountResponse;
}

/** Bỏ khoảng trắng hai đầu và đổi về chữ thường. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Mã lỗi trùng khóa duy nhất của MongoDB. */
export function isDuplicateKey(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
}

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

function toAuthResponse(account: Account): AuthResponse {
  return {
    accessToken: issueToken(account._id, account.role),
    tokenType: 'Bearer',
    expiresIn: expirationSeconds,
    account: toAccountResponse(account),
  };
}

function sha256(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

async function findAccount(accountId: number): Promise<Account> {
  const account = await accountRepository.findById(accountId);
  if (!account) throw new NotFoundError('Không tìm thấy tài khoản');
  return account;
}

/** Nghiệp vụ đăng ký, đăng nhập, hồ sơ, đổi và đặt lại mật khẩu (US-04, US-05; BR-01–BR-04, BR-47). */
export const authService = {
  /**
   * Đăng ký tài khoản Khách hàng rồi tự đăng nhập. Vai trò luôn CUSTOMER (BR-04). Email trùng chặn
   * 2 lớp: kiểm tra trước và chỉ mục duy nhất (2 request đồng thời).
   */
  async register(request: RegisterRequest): Promise<AuthResponse> {
    const email = normalizeEmail(request.email);
    if (await accountRepository.existsByEmail(email)) throw new ConflictError(EMAIL_TAKEN);
    try {
      const account = await accountRepository.create({
        email,
        passwordHash: await hashPassword(request.password),
        fullName: nfc(request.fullName.trim()),
        gender: request.gender ?? null,
        birthdate: request.birthdate ?? null,
        role: 'CUSTOMER',
      });
      return toAuthResponse(account);
    } catch (err) {
      if (isDuplicateKey(err)) throw new ConflictError(EMAIL_TAKEN);
      throw err;
    }
  },

  /** Đăng nhập; sai email hay sai mật khẩu đều cùng 1 lỗi, email đang khóa thì 429. */
  async login(request: LoginRequest): Promise<AuthResponse> {
    const email = normalizeEmail(request.email);
    attempts.startAttempt(email);
    let recorded = false;
    try {
      const account = await accountRepository.findByEmail(email);
      const matches = await bcrypt.compare(request.password, account?.passwordHash ?? dummyHash);
      recorded = true;
      if (!account || !matches) {
        attempts.recordFailure(email);
        throw new AppError(401, 'Email hoặc mật khẩu không đúng');
      }
      attempts.recordSuccess(email);
      return toAuthResponse(account);
    } finally {
      if (!recorded) attempts.release(email);
    }
  },

  /** Tài khoản đang đăng nhập. */
  async getAccount(accountId: number): Promise<AccountResponse> {
    return toAccountResponse(await findAccount(accountId));
  },

  /** Sửa họ tên, giới tính, ngày sinh (để trống là bỏ thông tin đã khai). */
  async updateProfile(accountId: number, request: ProfileRequest): Promise<AccountResponse> {
    const updated = await accountRepository.update(accountId, {
      fullName: nfc(request.fullName.trim()),
      gender: request.gender ?? null,
      birthdate: request.birthdate ?? null,
    });
    if (!updated) throw new NotFoundError('Không tìm thấy tài khoản');
    return toAccountResponse(updated);
  },

  /**
   * Đổi mật khẩu khi biết mật khẩu hiện tại. Sai mật khẩu hiện tại tính như đăng nhập sai. Đổi
   * xong thì mọi liên kết đặt lại mật khẩu chưa dùng hết hiệu lực.
   */
  async changePassword(accountId: number, request: ChangePasswordRequest): Promise<void> {
    const account = await findAccount(accountId);
    attempts.startAttempt(account.email);
    let recorded = false;
    try {
      const matches = await bcrypt.compare(request.currentPassword, account.passwordHash);
      recorded = true;
      if (!matches) {
        attempts.recordFailure(account.email);
        throw new InvalidRequestError('Mật khẩu hiện tại không đúng');
      }
      attempts.recordSuccess(account.email);
      if (request.newPassword === request.currentPassword) {
        throw new InvalidRequestError('Mật khẩu mới phải khác mật khẩu hiện tại');
      }
      const passwordHash = await hashPassword(request.newPassword);
      await withTransaction(async () => {
        await accountRepository.update(accountId, { passwordHash });
        await resetTokenRepository.markAllUsed(accountId, now());
      });
    } finally {
      if (!recorded) attempts.release(account.email);
    }
  },

  /**
   * Xin liên kết đặt lại mật khẩu. Không báo email có tài khoản hay không; tối đa 1 thư/60 giây, 5
   * thư/giờ mỗi tài khoản. Chỉ gửi sau khi liên kết đã lưu.
   */
  async requestReset(rawEmail: string): Promise<void> {
    const email = normalizeEmail(rawEmail);
    const account = await accountRepository.findByEmail(email);
    if (!account) return;
    const at = now();
    const recent = await resetTokenRepository.countCreatedSince(
      account._id,
      new Date(at.getTime() - RESEND_INTERVAL_MS)
    );
    const lastHour = await resetTokenRepository.countCreatedSince(
      account._id,
      new Date(at.getTime() - 3_600_000)
    );
    if (recent > 0 || lastHour >= MAX_EMAILS_PER_HOUR) return;
    const token = randomBytes(32).toString('base64url');
    await resetTokenRepository.create({
      accountId: account._id,
      tokenHash: sha256(token),
      createdAt: at,
      expiresAt: new Date(at.getTime() + TOKEN_LIFETIME_MS),
    });
    const link = `${env.FRONTEND_URL.replace(/\/+$/, '')}/reset-password?token=${token}`;
    await afterCommit(() => sendEmailAsync(email, RESET_SUBJECT, resetEmailText(account, link)));
  },

  /** Đặt mật khẩu mới bằng liên kết (dùng 1 lần); gỡ luôn khóa đăng nhập. */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const at = now();
    const found = await resetTokenRepository.findByHash(sha256(token));
    if (!found || found.usedAt || found.expiresAt.getTime() <= at.getTime()) {
      throw new InvalidRequestError(INVALID_LINK);
    }
    const passwordHash = await hashPassword(newPassword);
    const account = await withTransaction(async () => {
      if (!(await resetTokenRepository.markUsed(found._id, at))) {
        throw new InvalidRequestError(INVALID_LINK);
      }
      await resetTokenRepository.markAllUsed(found.accountId, at);
      return accountRepository.update(found.accountId, { passwordHash });
    });
    if (account) attempts.recordSuccess(account.email);
  },

  /** Tạo tài khoản Quản trị viên từ ADMIN_EMAIL/ADMIN_PASSWORD nếu chưa có (BR-04). */
  async ensureAdminAccount(): Promise<void> {
    if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) return;
    const email = normalizeEmail(env.ADMIN_EMAIL);
    if (await accountRepository.existsByEmail(email)) return;
    try {
      await accountRepository.create({
        email,
        passwordHash: await hashPassword(env.ADMIN_PASSWORD),
        fullName: 'Quản trị viên',
        role: 'ADMIN',
      });
      logger.info(`Đã tạo tài khoản Quản trị viên ${email}`);
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
    }
  },
};

function resetEmailText(account: Account, link: string): string {
  return [
    `Xin chào ${account.fullName},`,
    '',
    `Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu cho tài khoản ${account.email} tại Fashion Shop.`,
    'Mở liên kết dưới đây để đặt mật khẩu mới:',
    '',
    link,
    '',
    `Liên kết dùng được 1 lần và hết hạn sau ${TOKEN_LIFETIME_MS / 60_000} phút. Nếu bạn không yêu cầu, hãy bỏ qua email này, mật khẩu của bạn vẫn giữ nguyên.`,
    '',
    'Fashion Shop',
    '',
  ].join('\n');
}
