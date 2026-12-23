import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  landingPath,
  rememberReturnPath,
  returnState,
  safeReturnPath,
  takeReturnPath,
} from '../../src/services/returnPath';
import { users } from '../renderWithContext';

describe('returnPath', () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('chỉ nhận đường dẫn trong trang web, không phải trang đăng nhập', () => {
    expect(safeReturnPath('/checkout?b=1#x')).toBe('/checkout?b=1#x');
    expect(safeReturnPath('//evil.example')).toBeNull();
    expect(safeReturnPath('https://evil.example')).toBeNull();
    expect(safeReturnPath('/login')).toBeNull();
    expect(safeReturnPath('/reset-password?token=a')).toBeNull();
    expect(safeReturnPath(undefined)).toBeNull();
    expect(returnState('/orders')).toEqual({ from: '/orders' });
    expect(returnState('/register')).toBeUndefined();
  });

  it('nhớ trang cho tab mở từ email, lấy ra 1 lần, quá 30 phút thì bỏ', () => {
    rememberReturnPath('/checkout');
    expect(takeReturnPath()).toBe('/checkout');
    expect(takeReturnPath()).toBeNull();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T10:00:00Z'));
    rememberReturnPath('/orders');
    vi.setSystemTime(new Date('2026-12-21T10:31:00Z'));
    expect(takeReturnPath()).toBeNull();
  });

  it('không có trang hợp lệ thì xóa giá trị cũ; dữ liệu hỏng thì bỏ qua', () => {
    rememberReturnPath('/checkout');
    rememberReturnPath(undefined);
    expect(takeReturnPath()).toBeNull();
    localStorage.setItem('fashionshop.return-path', '{hỏng');
    expect(takeReturnPath()).toBeNull();
  });

  it('trang sau khi đăng nhập hợp với vai trò', () => {
    expect(landingPath(users.CUSTOMER, '/checkout')).toBe('/checkout');
    expect(landingPath(users.CUSTOMER, '/admin/orders')).toBe('/');
    expect(landingPath(users.CUSTOMER, undefined)).toBe('/');
    expect(landingPath(users.ADMIN, '/admin/orders')).toBe('/admin/orders');
    expect(landingPath(users.ADMIN, '/profile')).toBe('/profile');
    expect(landingPath(users.ADMIN, '/products/5')).toBe('/admin');
  });
});
