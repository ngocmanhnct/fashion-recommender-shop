import { screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import AccountLayout from '../../src/components/AccountLayout';
import AuthLayout from '../../src/components/AuthLayout';
import NotFoundPage from '../../src/pages/NotFoundPage';
import { authValue, renderWithContext, users } from '../renderWithContext';

function renderAccount(user) {
  return renderWithContext(
    <Routes>
      <Route element={<AccountLayout />}>
        <Route path="*" element={<p>Nội dung trang</p>} />
      </Route>
    </Routes>,
    { auth: authValue({ user }) }
  );
}

describe('Khung trang', () => {
  it('trang tài khoản của khách có menu bên cạnh nội dung', () => {
    renderAccount(users.CUSTOMER);
    const menu = screen.getByRole('navigation', { name: 'Tài khoản của tôi' });
    const hrefs = within(menu)
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual(['/profile', '/orders', '/addresses', '/wishlist', '/offers']);
    expect(screen.getByText('Nội dung trang')).toBeInTheDocument();
  });

  it.each([
    ['quản trị viên', users.ADMIN],
    ['người chưa đăng nhập', null],
  ])('%s chỉ thấy nội dung, không có menu của khách', (_, user) => {
    renderAccount(user);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByText('Nội dung trang')).toBeInTheDocument();
  });

  it.each([
    ['/login', 'dang-nhap'],
    ['/register', 'dang-ky'],
  ])('trang %s hiện form cạnh hình minh họa riêng', (path, art) => {
    const { container } = renderWithContext(
      <Routes>
        <Route element={<AuthLayout />}>
          <Route path="*" element={<p>Form</p>} />
        </Route>
      </Routes>,
      { path }
    );
    expect(screen.getByText('Form')).toBeInTheDocument();
    expect(container.querySelector('.auth-art')).toHaveAttribute(
      'src',
      `/anh-dang-nhap/${art}.webp`
    );
    expect(screen.getByRole('link', { name: 'Fashion Shop' })).toHaveAttribute('href', '/');
  });

  it('trang 404 có đường về trang chủ', () => {
    renderWithContext(<NotFoundPage />);
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
  });
});
