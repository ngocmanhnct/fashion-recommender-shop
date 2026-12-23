import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from '../../src/pages/LoginPage';
import RegisterPage from '../../src/pages/RegisterPage';
import { authValue, renderWithContext, users } from '../renderWithContext';

const badRequest = (detail, errors) => ({ response: { status: 400, data: { detail, errors } } });

describe('LoginPage', () => {
  it('gửi email đã bỏ khoảng trắng và mật khẩu', async () => {
    const auth = authValue({ login: vi.fn(() => Promise.resolve(users.CUSTOMER)) });
    renderWithContext(<LoginPage />, { auth, path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), '  khach@example.com ');
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'MatKhau123');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(auth.login).toHaveBeenCalledWith('khach@example.com', 'MatKhau123', true);
  });

  it('bỏ chọn "Ghi nhớ đăng nhập" thì báo cho phần đăng nhập biết', async () => {
    const auth = authValue({ login: vi.fn(() => Promise.resolve(users.CUSTOMER)) });
    renderWithContext(<LoginPage />, { auth, path: '/login' });
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.vn');
    await userEvent.type(screen.getByLabelText('Mật khẩu'), 'MatKhau123');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ghi nhớ đăng nhập' }));
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(auth.login).toHaveBeenCalledWith('a@b.vn', 'MatKhau123', false);
  });

  it('bấm Google thì báo chưa hỗ trợ, không gửi đăng nhập', async () => {
    const auth = authValue();
    renderWithContext(<LoginPage />, { auth, path: '/login' });
    await userEvent.click(screen.getByRole('button', { name: 'Google' }));
    expect(screen.getByRole('status')).toHaveTextContent('Chưa hỗ trợ đăng nhập bằng Google');
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('nút con mắt hiện rồi ẩn lại mật khẩu', async () => {
    renderWithContext(<LoginPage />, { path: '/login' });
    const password = screen.getByLabelText('Mật khẩu');
    expect(password).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }));
    expect(password).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Ẩn mật khẩu' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('hiện thông báo lỗi của backend và lỗi từng trường', async () => {
    const auth = authValue({
      login: vi.fn(() =>
        Promise.reject(badRequest('Dữ liệu không hợp lệ', { email: 'Email không hợp lệ' }))
      ),
    });
    renderWithContext(<LoginPage />, { auth, path: '/login' });
    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Dữ liệu không hợp lệ')).toBeInTheDocument();
    expect(screen.getByText('Email không hợp lệ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled();
  });

  it('đã đăng nhập thì về trang đang muốn vào, không có thì theo vai trò', () => {
    const { unmount } = renderWithContext(<LoginPage />, {
      auth: authValue({ user: users.CUSTOMER }),
      path: '/login',
      state: { from: '/checkout' },
    });
    expect(screen.getByTestId('location')).toHaveTextContent('/checkout');
    unmount();
    renderWithContext(<LoginPage />, { auth: authValue({ user: users.ADMIN }), path: '/login' });
    expect(screen.getByTestId('location')).toHaveTextContent('/admin');
  });

  it('admin bấm đăng nhập khi đang xem cửa hàng vẫn vào trang quản trị', () => {
    renderWithContext(<LoginPage />, {
      auth: authValue({ user: users.ADMIN }),
      path: '/login',
      state: { from: '/products/5' },
    });
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/admin$/);
  });

  it('liên kết đăng ký giữ trang đang muốn vào', async () => {
    renderWithContext(<LoginPage />, { path: '/login', state: { from: '/checkout' } });
    await userEvent.click(screen.getByRole('link', { name: 'Đăng ký ngay' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/register {"from":"/checkout"}');
  });
});

describe('RegisterPage', () => {
  async function fill(confirm = 'MatKhau123') {
    await userEvent.type(screen.getByLabelText('Họ và tên'), ' Khách Mới ');
    await userEvent.type(screen.getByLabelText('Email'), 'moi@example.com');
    await userEvent.type(screen.getByLabelText(/^Mật khẩu/), 'MatKhau123');
    await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu'), confirm);
  }

  it('mật khẩu nhập lại không khớp thì không gửi', async () => {
    const auth = authValue();
    renderWithContext(<RegisterPage />, { auth, path: '/register' });
    await fill('KhacNhau1');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect(screen.getByText('Mật khẩu nhập lại không khớp')).toBeInTheDocument();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('gửi thông tin đăng ký, trường không bắt buộc để trống là null', async () => {
    const auth = authValue({ register: vi.fn(() => Promise.resolve(users.CUSTOMER)) });
    renderWithContext(<RegisterPage />, { auth, path: '/register' });
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect(auth.register).toHaveBeenCalledWith({
      fullName: 'Khách Mới',
      email: 'moi@example.com',
      password: 'MatKhau123',
      gender: null,
      birthdate: null,
    });
  });

  it('báo lỗi mật khẩu ngay khi đang gõ, gõ đúng thì hết', async () => {
    const auth = authValue();
    renderWithContext(<RegisterPage />, { auth, path: '/register' });
    const password = screen.getByLabelText(/^Mật khẩu/);
    await userEvent.type(password, 'abc');
    expect(screen.getByText('Mật khẩu phải từ 8 đến 72 ký tự')).toBeInTheDocument();
    await userEvent.type(password, 'defgh');
    expect(screen.getByText('Mật khẩu phải có ít nhất 1 chữ cái và 1 chữ số')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu'), 'abcdefgh');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect(auth.register).not.toHaveBeenCalled();
    await userEvent.type(password, '1');
    expect(password).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('Mật khẩu nhập lại không khớp')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nhập lại mật khẩu'), '1');
    expect(screen.queryByText('Mật khẩu nhập lại không khớp')).not.toBeInTheDocument();
  });

  it('gõ ngày sinh dạng dd/mm/yyyy, gửi dạng của backend; gõ sai thì không gửi', async () => {
    const auth = authValue({ register: vi.fn(() => Promise.resolve(users.CUSTOMER)) });
    renderWithContext(<RegisterPage />, { auth, path: '/register' });
    await fill();
    const birthdate = screen.getByLabelText('Ngày sinh (không bắt buộc)');
    await userEvent.type(birthdate, '31022003');
    expect(birthdate).toHaveValue('31/02/2003');
    expect(screen.getByText(/Ngày sinh không đúng/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect(auth.register).not.toHaveBeenCalled();
    await userEvent.clear(birthdate);
    await userEvent.type(birthdate, '25082003');
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect(auth.register).toHaveBeenCalledWith(
      expect.objectContaining({ birthdate: '2003-08-25' })
    );
  });

  it('gửi giới tính đã chọn và hiện lỗi của backend', async () => {
    const auth = authValue({
      register: vi.fn(() => Promise.reject(badRequest('Email đã được sử dụng'))),
    });
    renderWithContext(<RegisterPage />, { auth, path: '/register' });
    await fill();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    await userEvent.click(screen.getByRole('radio', { name: 'Nam' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Nam' }));
    expect(screen.getByRole('radio', { name: 'Nam' })).not.toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Nữ' }));
    await userEvent.click(screen.getByRole('button', { name: 'Đăng ký' }));
    expect(auth.register).toHaveBeenCalledWith(expect.objectContaining({ gender: 'FEMALE' }));
    expect(await screen.findByText('Email đã được sử dụng')).toBeInTheDocument();
  });

  it('đã đăng nhập thì về trang chủ', () => {
    renderWithContext(<RegisterPage />, {
      auth: authValue({ user: users.CUSTOMER }),
      path: '/register',
    });
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });
});
