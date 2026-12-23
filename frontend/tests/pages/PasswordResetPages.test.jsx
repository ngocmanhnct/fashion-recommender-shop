import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ForgotPasswordPage from '../../src/pages/ForgotPasswordPage';
import LoginPage from '../../src/pages/LoginPage';
import ResetPasswordPage from '../../src/pages/ResetPasswordPage';
import * as authApi from '../../src/services/authApi';
import { authValue, renderWithContext, users } from '../renderWithContext';

vi.mock('../../src/services/authApi');

const badRequest = (detail, errors) => ({ response: { status: 400, data: { detail, errors } } });

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    authApi.requestPasswordReset.mockResolvedValue({});
  });

  it('gửi email rồi báo kiểm tra hộp thư, không nói email có tài khoản hay không', async () => {
    renderWithContext(<ForgotPasswordPage />, { path: '/forgot-password' });
    await userEvent.type(screen.getByLabelText('Email'), ' khach@example.com ');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
    expect(authApi.requestPasswordReset).toHaveBeenCalledWith('khach@example.com');
    expect(await screen.findByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Nếu khach@example.com có tài khoản, liên kết đặt lại mật khẩu đã được gửi'
    );

    await userEvent.click(screen.getByRole('button', { name: 'Gửi lại' }));
    expect(screen.getByLabelText('Email')).toHaveValue('khach@example.com');
  });

  it('giữ trang đang muốn vào: quay lại đăng nhập và nhớ cho tab mở từ email', async () => {
    renderWithContext(<ForgotPasswordPage />, {
      path: '/forgot-password',
      state: { from: '/checkout' },
    });
    await userEvent.type(screen.getByLabelText('Email'), 'khach@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
    expect(JSON.parse(localStorage.getItem('fashionshop.return-path')).path).toBe('/checkout');
    await userEvent.click(await screen.findByRole('link', { name: 'Quay lại đăng nhập' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/login {"from":"/checkout"}');
    localStorage.clear();
  });

  it('email sai định dạng thì hiện lỗi dưới ô', async () => {
    authApi.requestPasswordReset.mockRejectedValue(
      badRequest('Dữ liệu không hợp lệ', { email: 'Email không đúng định dạng' })
    );
    renderWithContext(<ForgotPasswordPage />, { path: '/forgot-password' });
    await userEvent.type(screen.getByLabelText('Email'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
    expect(await screen.findByText('Email không đúng định dạng')).toBeInTheDocument();
  });
});

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    authApi.resetPassword.mockResolvedValue({});
  });

  afterEach(() => {
    localStorage.clear();
  });

  async function fill(password, confirm = password) {
    await userEvent.type(screen.getByLabelText(/^Mật khẩu mới/), password);
    await userEvent.type(screen.getByLabelText(/^Nhập lại mật khẩu mới/), confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Đặt mật khẩu mới' }));
  }

  it('đặt mật khẩu mới bằng mã trong liên kết rồi về trang đăng nhập kèm lời báo', async () => {
    renderWithContext(<ResetPasswordPage />, { path: '/reset-password?token=abc_123' });
    await fill('matkhaumoi2', 'khac');
    expect(screen.getByText('Mật khẩu nhập lại không khớp')).toBeInTheDocument();
    expect(authApi.resetPassword).not.toHaveBeenCalled();

    const confirm = screen.getByLabelText(/^Nhập lại mật khẩu mới/);
    await userEvent.clear(confirm);
    await userEvent.type(confirm, 'matkhaumoi2');
    await userEvent.click(screen.getByRole('button', { name: 'Đặt mật khẩu mới' }));
    expect(authApi.resetPassword).toHaveBeenCalledWith('abc_123', 'matkhaumoi2');
    expect(await screen.findByTestId('location')).toHaveTextContent(
      '/login {"notice":"Đã đặt mật khẩu mới. Hãy đăng nhập bằng mật khẩu mới."}'
    );
  });

  it('đang đăng nhập tài khoản khác thì báo trước, đặt xong đăng xuất để đăng nhập lại', async () => {
    const auth = authValue({ user: users.ADMIN });
    renderWithContext(<ResetPasswordPage />, { auth, path: '/reset-password?token=abc' });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Bạn đang đăng nhập bằng admin@example.com'
    );
    await fill('matkhaumoi2');
    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId('location')).toHaveTextContent('/login');
  });

  it('chưa đăng nhập thì không đăng xuất; về lại trang đã nhớ lúc xin liên kết', async () => {
    localStorage.setItem(
      'fashionshop.return-path',
      JSON.stringify({ path: '/checkout', at: Date.now() })
    );
    const auth = authValue();
    renderWithContext(<ResetPasswordPage />, { auth, path: '/reset-password?token=abc' });
    await fill('matkhaumoi2');
    expect(auth.logout).not.toHaveBeenCalled();
    expect(await screen.findByTestId('location')).toHaveTextContent(
      '/login {"notice":"Đã đặt mật khẩu mới. Hãy đăng nhập bằng mật khẩu mới.","from":"/checkout"}'
    );
    expect(localStorage.getItem('fashionshop.return-path')).toBeNull();
  });

  it('liên kết hết hạn thì báo lỗi và mời xin liên kết mới', async () => {
    authApi.resetPassword.mockRejectedValue(
      badRequest('Liên kết đặt lại mật khẩu không hợp lệ, đã dùng hoặc đã hết hạn.')
    );
    renderWithContext(<ResetPasswordPage />, { path: '/reset-password?token=cu' });
    await fill('matkhaumoi2');
    expect(await screen.findByText(/đã dùng hoặc đã hết hạn/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xin liên kết mới' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('mật khẩu yếu thì lỗi hiện dưới ô, không mời xin liên kết mới', async () => {
    authApi.resetPassword.mockRejectedValue(
      badRequest('Dữ liệu không hợp lệ', { newPassword: 'Mật khẩu phải từ 8 đến 72 ký tự' })
    );
    renderWithContext(<ResetPasswordPage />, { path: '/reset-password?token=abc' });
    await fill('ngan1');
    expect(await screen.findByText('Mật khẩu phải từ 8 đến 72 ký tự')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Xin liên kết mới' })).toBeNull();
  });

  it('thiếu mã trong liên kết thì không hiện ô nhập', () => {
    renderWithContext(<ResetPasswordPage />, { path: '/reset-password' });
    expect(screen.getByText(/Liên kết thiếu mã/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Mật khẩu mới/)).toBeNull();
  });
});

describe('LoginPage sau khi đặt lại mật khẩu', () => {
  it('hiện lời báo và có liên kết quên mật khẩu', () => {
    renderWithContext(<LoginPage />, {
      path: '/login',
      state: { notice: 'Đã đặt mật khẩu mới. Hãy đăng nhập bằng mật khẩu mới.' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('Đã đặt mật khẩu mới');
    expect(screen.getByRole('link', { name: 'Quên mật khẩu?' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
  });

  it('liên kết quên mật khẩu giữ trang đang muốn vào', async () => {
    renderWithContext(<LoginPage />, { path: '/login', state: { from: '/orders' } });
    await userEvent.click(screen.getByRole('link', { name: 'Quên mật khẩu?' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/forgot-password {"from":"/orders"}');
  });

  it('đăng nhập xong đúng tài khoản vừa đặt lại thì về trang đã nhớ', () => {
    renderWithContext(<LoginPage />, {
      auth: authValue({ user: users.CUSTOMER }),
      path: '/login',
      state: { notice: 'Đã đặt mật khẩu mới.', from: '/checkout' },
    });
    expect(screen.getByTestId('location')).toHaveTextContent('/checkout');
  });
});
