import { describe, expect, it } from 'vitest';
import { fitsGender, genderOf } from '../../../src/modules/survey/product-gender.js';

describe('giới tính sản phẩm', () => {
  it.each([
    ['Giày thể thao nam', 'Giày chạy bộ', 'MALE'],
    ['Balo thời trang', 'Balo nữ dễ thương', 'FEMALE'],
    ['Balo thời trang', 'Balo unisex nam nữ', null],
    ['Ví nam', 'Ví da cho phái đẹp', 'MALE'],
    ['Ví', 'Ví da cho phái đẹp', 'FEMALE'],
    ['Balo thời trang', 'Balo Việt Nam', null],
    ['Balo thời trang', 'Balo nữa giá', null],
  ])('%s / %s → %s', (category, name, expected) => {
    expect(genderOf(category, name)).toBe(expected);
  });

  it('chưa chọn giới tính thì mọi sản phẩm đều hợp', () => {
    expect(fitsGender(null, 'Giày nữ', 'x')).toBe(true);
    expect(fitsGender('MALE', 'Giày thể thao nữ', 'x')).toBe(false);
  });
});
