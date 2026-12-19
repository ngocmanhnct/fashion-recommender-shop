import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { logger } from '../logger.js';
import { now } from '../time/clock.js';

export type Role = 'CUSTOMER' | 'ADMIN';

/** Người gọi API, lấy từ JWT. */
export interface Principal {
  accountId: number;
  role: Role;
}

const ISSUER = 'fashionshop';
const MIN_SECRET_BYTES = 32;

function resolveKey(): Buffer {
  const secret = env.JWT_SECRET;
  if (!secret) {
    if (env.NODE_ENV !== 'test') {
      logger.warn(
        'JWT_SECRET chưa được đặt: dùng khóa ngẫu nhiên, token mất hiệu lực khi khởi động lại.' +
          ' Môi trường thật phải đặt JWT_SECRET.'
      );
    }
    return randomBytes(MIN_SECRET_BYTES);
  }
  const bytes = Buffer.from(secret, 'utf8');
  if (bytes.length < MIN_SECRET_BYTES) {
    throw new Error(`JWT_SECRET phải dài tối thiểu ${MIN_SECRET_BYTES} byte (HS256)`);
  }
  return bytes;
}

const key = resolveKey();

/** Số giây token còn hiệu lực kể từ lúc cấp. */
export const expirationSeconds = env.JWT_EXPIRATION_SECONDS;

/** Cấp JWT HS256: sub = mã tài khoản, role = CUSTOMER/ADMIN. */
export function issueToken(accountId: number, role: Role): string {
  const iat = Math.floor(now().getTime() / 1000);
  return jwt.sign({ role, iat, exp: iat + expirationSeconds }, key, {
    algorithm: 'HS256',
    issuer: ISSUER,
    subject: String(accountId),
  });
}

/** Kiểm tra chữ ký, hạn dùng; sai thì trả null. */
export function verifyToken(token: string): Principal | null {
  try {
    const payload = jwt.verify(token, key, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      clockTimestamp: Math.floor(now().getTime() / 1000),
    });
    if (typeof payload === 'string') return null;
    const accountId = Number(payload.sub);
    const role = payload.role;
    if (!Number.isSafeInteger(accountId) || (role !== 'CUSTOMER' && role !== 'ADMIN')) return null;
    return { accountId, role };
  } catch {
    return null;
  }
}
