import type { Account } from './account.model.js';

/** Thông tin tài khoản trả ra API (không có mật khẩu). */
export function toAccountResponse(account: Account) {
  return {
    id: account._id,
    email: account.email,
    fullName: account.fullName,
    gender: account.gender ?? null,
    birthdate: account.birthdate ?? null,
    role: account.role,
  };
}
export type AccountResponse = ReturnType<typeof toAccountResponse>;
