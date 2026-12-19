import request from 'supertest';
import { createApp } from '../src/app.js';
import { issueToken } from '../src/core/auth/jwt.js';
import { accountRepository } from '../src/modules/auth/account.repository.js';
import { hashPassword } from '../src/modules/auth/auth.service.js';

export const app = createApp();
export const api = () => request(app);

let seq = 0;

/** Tạo khách hàng trực tiếp trong CSDL, trả mã và token. */
export async function createCustomer(
  overrides: Partial<{ email: string; password: string; fullName: string }> = {}
) {
  seq++;
  const password = overrides.password ?? 'matkhau123';
  const account = await accountRepository.create({
    email: overrides.email ?? `khach${seq}_${Date.now()}@test.vn`,
    passwordHash: await hashPassword(password),
    fullName: overrides.fullName ?? `Khách ${seq}`,
    role: 'CUSTOMER',
  });
  return {
    id: account._id,
    email: account.email,
    password,
    token: issueToken(account._id, 'CUSTOMER'),
  };
}

/** Tạo quản trị viên, trả mã và token. */
export async function createAdmin() {
  seq++;
  const account = await accountRepository.create({
    email: `admin${seq}_${Date.now()}@test.vn`,
    passwordHash: 'x',
    fullName: 'Quản trị viên',
    role: 'ADMIN',
  });
  return { id: account._id, token: issueToken(account._id, 'ADMIN') };
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
