import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HomePage from '../../src/pages/HomePage';
import * as catalogApi from '../../src/services/catalogApi';
import * as productApi from '../../src/services/productApi';
import { getPendingReviews } from '../../src/services/reviewApi';
import { getMyVouchers } from '../../src/services/voucherApi';
import { authValue, renderWithContext, users } from '../renderWithContext';

vi.mock('../../src/services/productApi');
vi.mock('../../src/services/catalogApi');
vi.mock('../../src/services/voucherApi');
vi.mock('../../src/services/reviewApi');
// Khối gợi ý riêng có test riêng; ở đây chỉ cần biết nó được đặt vào trang.
vi.mock('../../src/components/PersonalRecommendations', () => ({
  default: () => <p>Khối gợi ý cho bạn</p>,
}));

const product = (id, name) => ({
  id,
  name,
  minPrice: 100000,
  maxPrice: 100000,
  inStock: true,
  categoryName: 'Giày tây nam',
});

describe('HomePage', () => {
  beforeEach(() => {
    vi.mocked(getPendingReviews).mockResolvedValue({ total: 0, items: [] });
    vi.mocked(productApi.searchProducts).mockResolvedValue({
      content: [product(5, 'Giày A'), product(6, 'Túi B'), product(7, 'Ví C'), product(8, 'Nón D')],
      page: 0,
      totalPages: 1,
      totalElements: 1050,
    });
    vi.mocked(catalogApi.getCategories).mockResolvedValue([
      { id: 1, name: 'Giày boots nam' },
      { id: 2, name: 'Giày boots nữ' },
      { id: 3, name: 'Giày tây nam' },
      { id: 4, name: 'Giày lười nam' },
      { id: 5, name: 'Giày lười nữ' },
      { id: 6, name: 'Khăn' },
      { id: 7, name: 'Balo thời trang' },
      { id: 8, name: 'Áo khoác nam' },
      { id: 9, name: 'Áo khoác nữ' },
      { id: 10, name: 'Đồ lót nữ' },
    ]);
  });

  it('phần mở đầu dẫn tới danh sách sản phẩm, 2 ô nhỏ lọc sẵn theo danh mục', async () => {
    renderWithContext(<HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Mặc đẹp mỗi ngày.' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Khám phá ngay' })).toHaveAttribute(
      'href',
      '/products'
    );
    await screen.findByRole('heading', { name: 'Khám phá danh mục' });
    expect(screen.getByRole('link', { name: /Dưới 500K/ })).toHaveAttribute(
      'href',
      '/products?categoryId=7&maxPrice=500000'
    );
    expect(screen.getByRole('link', { name: 'Khám phá bộ sưu tập' })).toHaveAttribute(
      'href',
      '/products?categoryId=8%2C9'
    );
    expect(screen.getByText('Khối gợi ý cho bạn')).toBeInTheDocument();
  });

  it('thẻ danh mục mở cả nhóm; nhóm đồ lót không hiện ở đây', async () => {
    renderWithContext(<HomePage />);
    const strip = (await screen.findByRole('heading', { name: 'Khám phá danh mục' })).closest(
      'section'
    );
    expect(within(strip).getByRole('link', { name: 'Giày' })).toHaveAttribute(
      'href',
      '/products?categoryId=1%2C2%2C3%2C4%2C5'
    );
    expect(within(strip).getByRole('link', { name: 'Phụ kiện' })).toHaveAttribute(
      'href',
      '/products?categoryId=6'
    );
    expect(within(strip).queryByRole('link', { name: /Đồ lót/ })).not.toBeInTheDocument();
  });

  it('sản phẩm nổi bật đổi danh sách theo nút đang chọn', async () => {
    renderWithContext(<HomePage />);
    expect(await screen.findByRole('link', { name: /Giày A/ })).toBeInTheDocument();
    const lastSearch = () => vi.mocked(productApi.searchProducts).mock.lastCall[0];
    expect(lastSearch()).toMatchObject({ size: '5' });
    const featured = screen.getByRole('heading', { name: 'Sản phẩm nổi bật' }).closest('section');
    expect(within(featured).getByRole('button', { name: 'Bán chạy' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await userEvent.click(within(featured).getByRole('button', { name: 'Dưới 300K' }));
    expect(lastSearch()).toMatchObject({ maxPrice: '300000', size: '5' });
    expect(within(featured).getByRole('link', { name: 'Xem tất cả' })).toHaveAttribute(
      'href',
      '/products?maxPrice=300000'
    );

    vi.mocked(productApi.searchProducts).mockRejectedValueOnce(new Error('Network Error'));
    await userEvent.click(within(featured).getByRole('button', { name: 'Hàng mới về' }));
    await userEvent.click(await within(featured).findByRole('button', { name: 'Thử lại' }));
    expect(lastSearch()).toMatchObject({ sort: 'NEWEST' });
    expect(await within(featured).findByRole('link', { name: /Giày A/ })).toBeInTheDocument();
  });

  it('khách có mã được tặng thì thấy dải báo dẫn tới "Ưu đãi của bạn"', async () => {
    vi.mocked(getMyVouchers).mockResolvedValue([
      {
        code: 'NEW-TUDONG-3110',
        discountType: 'PERCENT',
        discountValue: 15,
        maxDiscountAmount: 50000,
        validUntil: '2026-11-14T09:00:00',
      },
      { code: 'LOYAL-3110', discountType: 'FIXED', discountValue: 50000 },
    ]);
    renderWithContext(<HomePage />, { auth: authValue({ user: users.CUSTOMER }) });
    const banner = await screen.findByRole('link', { name: /Bạn có 2 mã giảm giá/ });
    expect(banner).toHaveAttribute('href', '/offers');
    expect(banner).toHaveTextContent('NEW-TUDONG-3110: Giảm 15%');
    expect(banner).toHaveTextContent('dùng đến 14/11/2026 09:00');
  });

  it('khách chưa có mã thì không có dải báo', async () => {
    vi.mocked(getMyVouchers).mockResolvedValue([]);
    renderWithContext(<HomePage />, { auth: authValue({ user: users.CUSTOMER }) });
    expect(await screen.findByRole('link', { name: /Giày A/ })).toBeInTheDocument();
    expect(getMyVouchers).toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: /mã giảm giá/ })).not.toBeInTheDocument();
  });

  it('khách có sản phẩm chờ đánh giá thì thấy dải nhắc dẫn tới mục Chờ đánh giá', async () => {
    vi.mocked(getPendingReviews).mockResolvedValue({
      total: 3,
      items: [{ productId: 5, productName: 'Giày A', orderId: 9 }],
    });
    renderWithContext(<HomePage />, { auth: authValue({ user: users.CUSTOMER }) });
    const banner = await screen.findByRole('link', { name: /3 sản phẩm đã nhận chờ đánh giá/ });
    expect(banner).toHaveAttribute('href', '/orders#cho-danh-gia');
    expect(banner).toHaveTextContent('Giày A và 2 sản phẩm khác');
  });

  it('không có sản phẩm chờ đánh giá hoặc chưa đăng nhập thì không có dải nhắc', async () => {
    vi.mocked(getPendingReviews).mockResolvedValue({ total: 0, items: [] });
    const { unmount } = renderWithContext(<HomePage />, {
      auth: authValue({ user: users.CUSTOMER }),
    });
    expect(await screen.findByRole('link', { name: /Giày A/ })).toBeInTheDocument();
    expect(getPendingReviews).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('link', { name: /chờ đánh giá/ })).not.toBeInTheDocument();
    unmount();

    renderWithContext(<HomePage />);
    expect(await screen.findByRole('link', { name: /Giày A/ })).toBeInTheDocument();
    expect(getPendingReviews).toHaveBeenCalledTimes(1);
  });

  it('lời mời khảo sát, cam kết giao hàng, các bước gợi ý được đánh số', () => {
    renderWithContext(<HomePage />);
    expect(screen.getByRole('link', { name: /Tìm đúng gu của bạn/ })).toHaveAttribute(
      'href',
      '/survey'
    );
    expect(screen.getByText(/Đồng giá 30\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Đơn từ 500\.000/)).toBeInTheDocument();
    const steps = screen
      .getByRole('heading', { name: 'Gợi ý hoạt động thế nào?' })
      .closest('section');
    expect(within(steps).getByText('02')).toBeInTheDocument();
  });

  it('quản trị viên có lối vào trang quản trị; chưa có danh mục, sản phẩm thì ẩn hoặc báo trống', async () => {
    vi.mocked(productApi.searchProducts).mockResolvedValue({
      content: [],
      page: 0,
      totalPages: 0,
      totalElements: 0,
    });
    vi.mocked(catalogApi.getCategories).mockResolvedValue([]);
    renderWithContext(<HomePage />, { auth: authValue({ user: users.ADMIN }) });
    expect(screen.getByRole('link', { name: 'Vào trang quản trị' })).toHaveAttribute(
      'href',
      '/admin'
    );
    expect(await screen.findByText('Chưa có sản phẩm nào.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Khám phá danh mục' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Khám phá bộ sưu tập' })).toHaveAttribute(
      'href',
      '/products'
    );
  });
});
