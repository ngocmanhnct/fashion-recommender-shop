import { describe, expect, it } from 'vitest';
import { segmentMeaning } from '../../src/services/segmentText';

describe('segmentMeaning', () => {
  it('chỉ giữ câu đầu, bỏ phần nhắc lại số liệu', () => {
    expect(
      segmentMeaning(
        'Mua đều đặn, chi tiêu khá. 148 khách; trung bình 6,8 đơn đã giao. Gợi ý: Tích điểm.'
      )
    ).toBe('Mua đều đặn, chi tiêu khá.');
  });

  it('không có dấu chấm thì giữ nguyên, rỗng thì trả chuỗi rỗng', () => {
    expect(segmentMeaning('Mua nhiều, chi nhiều')).toBe('Mua nhiều, chi nhiều');
    expect(segmentMeaning(null)).toBe('');
  });

  it('không cắt ở số thập phân viết bằng dấu chấm', () => {
    expect(segmentMeaning('Mua 1.5 đơn mỗi tháng. Còn lại')).toBe('Mua 1.5 đơn mỗi tháng.');
  });
});
