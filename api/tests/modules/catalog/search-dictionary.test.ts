import { describe, expect, it } from 'vitest';
import { searchTerms } from '../../../src/modules/catalog/catalog.service.js';

const prefix = (text: string) => [{ field: 'NAME_PREFIX', text }];
const word = (text: string) => ({ field: 'NAME_WORD', text });
const matches = (keyword: string) => searchTerms(keyword).flat();

/** Đổi cách gọi thông dụng của khách sang điều kiện tìm (US-02). */
describe('bảng từ đồng nghĩa của ô tìm kiếm', () => {
  it('từ lạ giữ cách khớp đầu từ', () => {
    expect(searchTerms('Giày vortan')).toEqual([prefix('Giày'), prefix('vortan')]);
  });

  it('gõ có dấu hay không dấu đều hiểu', () => {
    expect(searchTerms('mũ')).toEqual([[word('nón'), word('mũ')]]);
    expect(searchTerms('MU')).toEqual(searchTerms('mũ'));
    expect(matches('kinh ram')).toContainEqual(word('kính mát'));
  });

  it('ưu tiên cụm dài nhất', () => {
    expect(matches('xanh navy')).toContainEqual({ field: 'COLOR', text: 'xanh navy' });
    expect(matches('xanh navy')).not.toContainEqual({ field: 'COLOR', text: 'xanh' });
    expect(searchTerms('quần bò nữ')).toHaveLength(3);
  });

  it('"đỏ" phải gõ đủ dấu vì bỏ dấu trùng "đồ"', () => {
    expect(matches('đỏ')).toContainEqual({ field: 'COLOR', text: 'đỏ' });
    expect(searchTerms('do')).toEqual([prefix('do')]);
    expect(searchTerms('đồ')).toEqual([prefix('đồ')]);
  });

  it('bỏ từ đệm, trừ khi không còn từ nào khác', () => {
    expect(searchTerms('balo đi học')).toEqual([prefix('balo')]);
    expect(searchTerms('đi học')).toEqual([prefix('đi'), prefix('học')]);
    expect(searchTerms(' %_ ')).toEqual([]);
    expect(searchTerms(null)).toEqual([]);
  });

  it('"nam" nhận cả danh mục dùng chung', () => {
    expect(matches('nam')).toEqual([word('nam'), { field: 'UNISEX_CATEGORY', text: '' }]);
  });
});
