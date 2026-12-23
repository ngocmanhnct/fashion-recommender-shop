import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WishlistButton from '../../src/components/WishlistButton';
import WishlistProvider from '../../src/context/WishlistProvider';
import { rememberWish } from '../../src/services/pendingWish';
import { addToWishlist, getWishlistIds, removeFromWishlist } from '../../src/services/wishlistApi';
import { authValue, renderWithContext, users } from '../renderWithContext';

vi.mock('../../src/services/wishlistApi');

function renderButton(user = users.CUSTOMER) {
  return renderWithContext(
    <WishlistProvider>
      <WishlistButton productId={3} />
    </WishlistProvider>,
    { auth: authValue({ user }), path: '/products/3' }
  );
}

describe('WishlistButton', () => {
  beforeEach(() => {
    sessionStorage.clear();
    getWishlistIds.mockResolvedValue([1]);
    addToWishlist.mockResolvedValue([1, 3]);
    removeFromWishlist.mockResolvedValue([1]);
  });

  it('khách hàng bấm để thêm rồi bỏ yêu thích', async () => {
    renderButton();
    const button = await screen.findByRole('button', { name: /Yêu thích/ });
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(button);
    expect(addToWishlist).toHaveBeenCalledWith(3);
    expect(await screen.findByRole('button', { name: /Đã yêu thích/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await userEvent.click(screen.getByRole('button', { name: /Đã yêu thích/ }));
    expect(removeFromWishlist).toHaveBeenCalledWith(3);
    expect(await screen.findByRole('button', { name: 'Yêu thích' })).toBeInTheDocument();
  });

  it('sản phẩm đã có trong danh sách thì hiện "Đã yêu thích"; lỗi hiện ngay dưới nút', async () => {
    getWishlistIds.mockResolvedValue([3]);
    removeFromWishlist.mockRejectedValue({ response: { data: { detail: 'Lỗi máy chủ' } } });
    renderButton();
    const button = await screen.findByRole('button', { name: /Đã yêu thích/ });
    await userEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi máy chủ');
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('tải danh sách yêu thích lỗi thì nút vẫn bấm được và có nút thử lại', async () => {
    getWishlistIds.mockRejectedValueOnce(new Error('Network Error'));
    renderButton();
    await userEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(getWishlistIds).toHaveBeenCalledTimes(2);
    const button = await screen.findByRole('button', { name: 'Yêu thích' });
    expect(button).toBeEnabled();
  });

  it('khách chưa đăng nhập bấm thì đăng nhập rồi quay lại sản phẩm', async () => {
    renderButton(null);
    await userEvent.click(screen.getByRole('button', { name: /Yêu thích/ }));
    expect(getWishlistIds).not.toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/login {"from":"/products/3"}');
  });

  it('món đã bấm trước khi đăng nhập được lưu ngay khi quay lại, chỉ 1 lần', async () => {
    rememberWish(3);
    const { unmount } = renderButton();
    expect(await screen.findByRole('button', { name: /Đã yêu thích/ })).toBeInTheDocument();
    expect(addToWishlist).toHaveBeenCalledExactlyOnceWith(3);
    unmount();
    renderButton();
    await screen.findByRole('button', { name: /Yêu thích/ });
    expect(addToWishlist).toHaveBeenCalledTimes(1);
  });

  it('rời trang đăng nhập mà chưa đăng nhập thì bỏ lần bấm trước', async () => {
    rememberWish(3);
    renderButton(null).unmount();
    renderButton();
    await waitFor(() => expect(screen.getByRole('button')).toBeEnabled());
    expect(addToWishlist).not.toHaveBeenCalled();
  });

  it('lưu món đã bấm bị lỗi thì báo dưới nút', async () => {
    rememberWish(3);
    addToWishlist.mockRejectedValue({ response: { data: { detail: 'Danh sách đã đủ 100' } } });
    renderButton();
    expect(await screen.findByRole('alert')).toHaveTextContent('Danh sách đã đủ 100');
  });

  it('quản trị viên không thấy nút', () => {
    renderButton(users.ADMIN);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
