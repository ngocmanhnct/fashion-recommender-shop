import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ProductArt from '../../src/components/ProductArt';

describe('ProductArt', () => {
  it('vẽ hình riêng cho quần, quần short, váy, chân váy và hình chung cho áo', () => {
    const paths = (categoryName) => {
      const { container, unmount } = render(
        <ProductArt productId={7} categoryName={categoryName} />
      );
      const d = [...container.querySelectorAll('g path')].map((p) => p.getAttribute('d')).join('|');
      unmount();
      return d;
    };
    const drawings = [
      'Quần dài nam',
      'Quần short nữ',
      'Váy đầm nữ',
      'Chân váy nữ',
      'Áo thun nam',
    ].map(paths);
    expect(new Set(drawings).size).toBe(5);
    expect(drawings[4]).toBe(paths('Đồ ngủ nữ'));
  });
});
