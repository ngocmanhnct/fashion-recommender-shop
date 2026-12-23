import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { usePressRipple } from '../hooks/usePressRipple';
import ThemeSwitch from './ThemeSwitch';

const SCENES = {
  login: { art: 'dang-nhap', title: ['Mặc đẹp', 'mỗi ngày.'] },
  register: { art: 'dang-ky', title: ['Thời trang', 'thông minh'] },
};

/**
 * Khung các trang đăng nhập, đăng ký, quên và đặt lại mật khẩu, chiếm trọn màn hình thay cho Layout
 * (không có đầu trang, chân trang): ảnh người mẫu trên nền tím, tên cửa hàng (bấm để về trang chủ) và
 * khẩu hiệu bên trái, thẻ form bên phải. Màn hình hẹp chỉ còn tên cửa hàng và thẻ form.
 */
function AuthLayout() {
  const { pathname } = useLocation();
  const { art, title } = pathname === '/register' ? SCENES.register : SCENES.login;
  usePressRipple();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <main className="auth-layout">
      <img className="auth-art" src={`/anh-dang-nhap/${art}.webp`} alt="" />
      <div className="auth-intro">
        <Link to="/" className="auth-brand">
          <img src="/favicon.png" alt="" width={56} height={56} />
          Fashion Shop
        </Link>
        <p className="auth-slogan">
          {title[0]}
          <br />
          {title[1]}
        </p>
      </div>
      <ThemeSwitch className="auth-theme-switch" />
      <Outlet />
    </main>
  );
}

export default AuthLayout;
