import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GroupCover from '../../src/components/GroupCover';
import { groupPhotoUrls } from '../../src/services/groupPhotos';

describe('GroupCover: ảnh đại diện nhóm danh mục', () => {
  it('nhóm có ảnh thì ghép 3 ảnh sản phẩm thật', () => {
    const { container } = render(<GroupCover groupKey="giay" categoryName="Giày nam" artId={3} />);
    const srcs = [...container.querySelectorAll('.group-cover img')].map((img) =>
      img.getAttribute('src')
    );
    expect(srcs).toEqual(groupPhotoUrls('giay'));
    expect(srcs).toHaveLength(3);
    srcs.forEach((src) => expect(src).toMatch(/^\/anh-hm\/\d{10}\.webp$/));
  });

  it('nhóm chưa có ảnh thì hiện hình vẽ SVG', () => {
    const { container } = render(<GroupCover groupKey="khac" categoryName="Giày nam" artId={3} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('1 ảnh tải lỗi thì chỉ ô đó đổi sang hình thay thế', () => {
    const { container } = render(<GroupCover groupKey="tui" categoryName="Túi xách" artId={3} />);
    fireEvent.error(container.querySelector('.group-cover img'));
    expect(container.querySelectorAll('.group-cover img')).toHaveLength(2);
  });
});
