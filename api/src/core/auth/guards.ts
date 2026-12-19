import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../http/errors.js';
import { type Principal, type Role, verifyToken } from './jwt.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** Người gọi đã xác thực; undefined nếu không gửi token. */
    principal?: Principal;
  }
}

/**
 * Đọc header Authorization. Có token mà sai hoặc hết hạn thì 401 ngay, kể cả API công khai (giống
 * resource server của Spring; frontend gặp 401 thì xóa token cũ).
 */
export const authenticate: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header) return next();
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const principal = match ? verifyToken(match[1].trim()) : null;
  if (!principal)
    return next(new UnauthorizedError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn'));
  req.principal = principal;
  next();
};

/** Bắt buộc đăng nhập (mọi vai trò). */
export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.principal) return next(new UnauthorizedError());
  next();
};

/** Bắt buộc đúng vai trò: không token 401, sai vai trò 403. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.principal) return next(new UnauthorizedError());
    if (!roles.includes(req.principal.role)) return next(new ForbiddenError());
    next();
  };
}

/** Mã tài khoản của người gọi (chỉ dùng sau requireAuth/requireRole). */
export function currentAccountId(req: Request): number {
  if (!req.principal) throw new UnauthorizedError();
  return req.principal.accountId;
}

/** Mã khách hàng nếu người gọi là CUSTOMER, ngược lại null (API công khai ghi theo khách). */
export function optionalCustomerId(req: Request): number | null {
  return req.principal?.role === 'CUSTOMER' ? req.principal.accountId : null;
}
