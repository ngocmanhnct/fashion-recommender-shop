import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../src/hooks/useToast';
import { renderWithContext } from '../renderWithContext';

function Buttons() {
  const showToast = useToast();
  return (
    <>
      <button type="button" onClick={() => showToast('Đã lưu')}>
        Lưu
      </button>
      <button type="button" onClick={() => showToast('Đã thêm', { to: '/cart', label: 'Xem giỏ' })}>
        Thêm
      </button>
    </>
  );
}

const press = (name) => fireEvent.click(screen.getByRole('button', { name }));
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    renderWithContext(<Buttons />);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hiện rồi tự tắt sau 5 giây; đang rê chuột thì chưa tắt', () => {
    press('Lưu');
    wait(4900);
    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('Đã lưu');
    fireEvent.mouseEnter(toast.parentElement);
    wait(10000);
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.mouseLeave(toast.parentElement);
    wait(5000);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('thông báo mới thay cái cũ và tính lại thời gian; bấm ✕ thì tắt', () => {
    press('Lưu');
    wait(4000);
    press('Lưu');
    wait(4000);
    expect(screen.getByRole('status')).toHaveTextContent('Đã lưu');
    press('Thêm');
    expect(screen.getByRole('status')).toHaveTextContent('Đã thêm');
    press('Tắt thông báo');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('bấm liên kết thì chuyển trang và tắt', () => {
    press('Thêm');
    fireEvent.click(screen.getByRole('link', { name: 'Xem giỏ' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/cart');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
