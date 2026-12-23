import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import Icon from './Icon';

// Tên ở đây cố ý khác các liên kết trên thanh trên cùng: test E2E tìm liên kết theo tên.
const LINKS = [
  { to: '/profile', icon: 'user', label: 'Thông tin tài khoản' },
  { to: '/orders', icon: 'receipt', label: 'Đơn đã đặt' },
  { to: '/addresses', icon: 'pin', label: 'Địa chỉ nhận hàng' },
  { to: '/wishlist', icon: 'heart', label: 'Sản phẩm yêu thích' },
  { to: '/offers', icon: 'ticket', label: 'Mã của tôi' },
];

/**
 * Khung các trang tài khoản của khách hàng: menu bên trái, nội dung trang bên phải. Chưa đăng nhập
 * hoặc là quản trị viên thì chỉ hiện nội dung (trang tự chặn bằng RequireCustomer, RequireLogin).
 */
function AccountLayout() {
  const { user } = useAuth();
  if (user?.role !== 'CUSTOMER') return <Outlet />;
  return (
    <div className="account">
      <aside className="account-side">
        <div className="account-who">
          <span className="account-avatar" aria-hidden="true">
            {user.fullName.trim().split(/\s+/).at(-1).charAt(0).toUpperCase()}
          </span>
          <div>
            <strong>{user.fullName}</strong>
            <span className="muted small">{user.email}</span>
          </div>
        </div>
        <nav aria-label="Tài khoản của tôi">
          <ul>
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to}>
                  <Icon name={link.icon} size={18} />
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="account-content">
        <Outlet />
      </div>
    </div>
  );
}

export default AccountLayout;
