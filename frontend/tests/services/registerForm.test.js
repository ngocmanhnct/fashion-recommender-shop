import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  birthdateError,
  birthdateToIso,
  passwordError,
  typeBirthdate,
} from '../../src/services/registerForm';

describe('registerForm', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['', ''],
    ['abc1', 'Mật khẩu phải từ 8 đến 72 ký tự'],
    [`${'a'.repeat(72)}1`, 'Mật khẩu phải từ 8 đến 72 ký tự'],
    ['12345678', 'Mật khẩu phải có ít nhất 1 chữ cái và 1 chữ số'],
    ['matkhau1', ''],
  ])('mật khẩu "%s"', (password, error) => {
    expect(passwordError(password)).toBe(error);
  });

  it.each([
    ['25', '25'],
    ['250', '25/0'],
    ['25/082', '25/08/2'],
    ['5/', '05/'],
    ['05/8/', '05/08/'],
    ['25-08-2003', '25/08/2003'],
    ['2/08/2003', '2/08/2003'],
    ['25/08/20031', '25/08/2003'],
  ])('gõ "%s" thành "%s"', (typed, shown) => {
    expect(typeBirthdate(typed)).toBe(shown);
  });

  it.each([
    ['29/02/2004', '2004-02-29'],
    ['5/8/2003', '2003-08-05'],
    ['29/02/2003', null],
    ['25/08', null],
    ['01/01/0200', null],
  ])('đổi "%s" sang dạng của backend', (text, iso) => {
    expect(birthdateToIso(text)).toBe(iso);
  });

  it('gõ thiếu chỉ báo khi đã xong; hôm nay và tương lai không hợp lệ', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 10));
    expect(birthdateError('25/08', false)).toBe('');
    expect(birthdateError('25/08', true)).toMatch(/Nhập đủ/);
    expect(birthdateError('23/12/2026', false)).toBe('Ngày sinh phải trước hôm nay');
    expect(birthdateError('22/12/2026', true)).toBe('');
  });
});
