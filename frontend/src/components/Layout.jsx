import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useConfirm } from '../hooks/useConfirm';
import { usePressRipple } from '../hooks/usePressRipple';
import { getCategories } from '../services/catalogApi';
import { groupCategories } from '../services/categoryGroups';
import { formatPrice } from '../services/format';
import { productsPath } from '../services/productQuery';
import { returnState } from '../services/returnPath';
import { FREE_SHIPPING_FROM } from '../services/shipping';
import AccountMenu from './AccountMenu';
import CategoryMenu from './CategoryMenu';
import Icon from './Icon';
import PromoBar from './PromoBar';
import SearchBox from './SearchBox';
import SurveyNotice from './SurveyNotice';
import ThemeSwitch from './ThemeSwitch';

// Trang hiện thông báo mời làm khảo sát: nơi khách bắt đầu xem hàng. Không hiện ở trang có nút
// thao tác chính (chi tiết, giỏ, thanh toán) để thông báo không đè lên nút.
const SURVEY_NOTICE_PATHS = new Set(['/', '/products']);

// Nút ✕ trên dải thông báo ẩn dải trong phiên này; đóng trình duyệt mở lại thì hiện lại.
const PROMO_KEY = 'fashionshop.promo-hidden';

function isPromoHidden() {
  try {
    return sessionStorage.getItem(PROMO_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Khung chung của mọi trang: dải thông báo ẩn được, thanh chính (logo, ô tìm, lối tắt tài
 * khoản, giỏ hàng), hàng menu danh mục (chỉ ở trang danh sách sản phẩm), nội dung trang (hiện dần mỗi lần chuyển trang) và chân
 * trang. Màn hình hẹp thì menu thu vào ngăn kéo mở bằng nút ☰.
 */
function Layout() {
  const { user, logout } = useAuth();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const { pathname } = location;
  // Ngăn kéo đang mở gắn với lượt chuyển trang lúc mở: sang trang khác là tự đóng.
  const [drawerFor, setDrawerFor] = useState(null);
  const drawerOpen = drawerFor === location.key;
  const drawerId = useId();
  const [promoHidden, setPromoHidden] = useState(isPromoHidden);
  usePressRipple();

  // BrowserRouter không tự cuộn khi chuyển trang (ScrollRestoration cần data router): sang trang
  // khác thì cuộn lên đầu, nếu không mở sản phẩm ở cuối danh sách sẽ thấy ngay phần cuối trang.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const hidePromo = () => {
    setPromoHidden(true);
    try {
      sessionStorage.setItem(PROMO_KEY, '1');
    } catch {
      /* sessionStorage bị chặn: chỉ ẩn đến lần tải trang sau. */
    }
  };

  const handleLogout = async () => {
    const title = 'Bạn có muốn đăng xuất không?';
    if (!(await confirm({ title, confirmLabel: 'Đăng xuất' }))) return;
    setDrawerFor(null);
    logout();
    navigate('/');
  };

  // Trang quản trị tự làm hiệu ứng cho phần nội dung, để menu bên trái đứng yên khi đổi mục.
  const transitionKey = pathname.startsWith('/admin') ? '/admin' : pathname;

  return (
    <div className={promoHidden ? 'app is-promo-hidden' : 'app'}>
      <a href="#noi-dung" className="skip-link">
        Bỏ qua menu
      </a>
      <header className="site-header">
        {!promoHidden && <PromoBar freeShippingFrom={FREE_SHIPPING_FROM} onHide={hidePromo} />}
        <div className="container masthead">
          <button
            type="button"
            className="icon-btn drawer-toggle"
            aria-expanded={drawerOpen}
            aria-controls={drawerId}
            onClick={() => setDrawerFor(drawerOpen ? null : location.key)}
          >
            <Icon name={drawerOpen ? 'close' : 'menu'} size={22} />
            <span className="visually-hidden">{drawerOpen ? 'Đóng menu' : 'Mở menu'}</span>
          </button>
          <Link to="/" className="brand">
            <img className="brand-mark" src="/favicon.png" alt="" width={40} height={40} />
            Fashion Shop
          </Link>
          <SearchBox />
          <HeaderActions user={user} onLogout={handleLogout} />
        </div>
      </header>
      {pathname === '/products' && <CategoryMenu />}

      <MobileDrawer
        id={drawerId}
        open={drawerOpen}
        user={user}
        onClose={() => setDrawerFor(null)}
        onLogout={handleLogout}
      />

      <main id="noi-dung" className="page">
        <div key={transitionKey} className="page-transition">
          <Outlet />
        </div>
      </main>

      <SiteFooter />
      {SURVEY_NOTICE_PATHS.has(pathname) && <SurveyNotice />}
    </div>
  );
}

// Bấm "Đăng nhập", "Đăng ký" ở đầu trang thì đăng nhập xong quay lại đúng trang đang xem, không về
// trang chủ (trang đăng nhập, đăng ký thì không có gì để quay lại).
function useLoginState() {
  const { pathname, search, hash } = useLocation();
  return returnState(`${pathname}${search}${hash}`);
}

/**
 * Lối tắt bên phải ô tìm: đơn hàng, giỏ hàng (có số lượng), lời chào hoặc nút đăng nhập, ngoài cùng
 * là công tắc sáng/tối. Yêu thích nằm trong bảng mở từ lời chào. Vạch dọc ngăn ô tìm, đơn hàng và giỏ hàng.
 */
function HeaderActions({ user, onLogout }) {
  const loginState = useLoginState();
  const { mode: cartMode, count: cartCount } = useCart();
  return (
    <nav className="header-actions" aria-label="Tài khoản">
      <span className="header-divider" aria-hidden="true" />
      {user?.role === 'ADMIN' && (
        <NavLink to="/admin" className="icon-link">
          <Icon name="gauge" />
          <span className="icon-link-label">Quản trị</span>
        </NavLink>
      )}
      {user?.role === 'CUSTOMER' && (
        <>
          <NavLink to="/orders" className="icon-link">
            <Icon name="receipt" />
            <span className="icon-link-label">Đơn hàng</span>
          </NavLink>
          <span className="header-divider" aria-hidden="true" />
        </>
      )}
      {cartMode !== 'none' && (
        <NavLink to="/cart" className="icon-link cart-link">
          <Icon name="cart" />
          <span className="icon-link-label">Giỏ hàng</span>
          {cartCount > 0 && (
            // key đổi theo số lượng: thêm hàng là badge được vẽ lại và "nảy" lên 1 lần.
            <span key={cartCount} className="cart-badge" aria-label={`${cartCount} sản phẩm`}>
              {cartCount > 99 ? '99+' : cartCount}
            </span>
          )}
        </NavLink>
      )}
      {!user && (
        <>
          <NavLink to="/login" state={loginState} className="icon-link guest-link">
            <Icon name="user" />
            <span className="icon-link-label">Đăng nhập</span>
          </NavLink>
          <NavLink to="/register" state={loginState} className="btn btn-primary guest-link">
            Đăng ký
          </NavLink>
        </>
      )}
      {user && <AccountMenu user={user} onLogout={onLogout} />}
      <ThemeSwitch />
    </nav>
  );
}

/**
 * Ngăn kéo menu cho màn hình hẹp: các nhóm danh mục (mở rộng từng nhóm), lối tắt tài khoản. Khi
 * đóng vẫn nằm trong trang để trượt ra/vào được, nhưng bị ẩn khỏi bàn phím và trình đọc màn hình
 * (inert); màn hình rộng thì ẩn hẳn.
 */
function MobileDrawer({ id, open, user, onClose, onLogout }) {
  const { data } = useApiData('all', getCategories);
  const groups = groupCategories(data);
  const panelRef = useRef(null);

  // Mở ngăn kéo thì đưa con trỏ bàn phím vào trong, để người dùng bàn phím đi tiếp được ngay.
  useEffect(() => {
    if (open) panelRef.current?.querySelector('a, button, summary')?.focus();
  }, [open]);

  // Phím Esc đóng ngăn kéo.
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <div className={open ? 'drawer is-open' : 'drawer'}>
      <button type="button" className="drawer-backdrop" tabIndex={-1} onClick={onClose}>
        <span className="visually-hidden">Đóng menu</span>
      </button>
      <div id={id} className="drawer-panel" inert={!open} ref={panelRef}>
        <p className="drawer-title">Danh mục</p>
        <ul className="drawer-links">
          <li>
            <Link to="/products">Tất cả sản phẩm</Link>
          </li>
          {groups.map((group) => (
            <li key={group.key}>
              <details>
                <summary>{group.name}</summary>
                <ul>
                  {group.categories.map((category) => (
                    <li key={category.id}>
                      <Link to={productsPath({ categoryId: String(category.id) })}>
                        {category.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
          <li>
            <Link to="/survey">Khảo sát sở thích</Link>
          </li>
        </ul>
        <DrawerAccount user={user} onLogout={onLogout} />
      </div>
    </div>
  );
}

// Chữ trong ngăn kéo cố ý khác thanh trên cùng ("Xin chào, ..."): ngăn kéo luôn nằm trong trang,
// trùng chữ thì test E2E tìm theo chữ sẽ thấy 2 chỗ.
function DrawerAccount({ user, onLogout }) {
  const loginState = useLoginState();
  if (!user) {
    return (
      <div className="drawer-account">
        <Link to="/login" state={loginState} className="btn btn-ghost">
          Đăng nhập
        </Link>
        <Link to="/register" state={loginState} className="btn btn-primary">
          Đăng ký
        </Link>
      </div>
    );
  }
  return (
    <div className="drawer-account">
      <p className="drawer-title">Tài khoản của {user.fullName}</p>
      <ul className="drawer-links">
        <li>
          <Link to="/profile">Hồ sơ cá nhân</Link>
        </li>
        {user.role === 'ADMIN' && (
          <li>
            <Link to="/admin">Quản trị</Link>
          </li>
        )}
        {user.role === 'CUSTOMER' && (
          <>
            <li>
              <Link to="/orders">Đơn hàng</Link>
            </li>
            <li>
              <Link to="/offers">Ưu đãi của bạn</Link>
            </li>
            <li>
              <Link to="/wishlist">Yêu thích</Link>
            </li>
            <li>
              <Link to="/addresses">Sổ địa chỉ</Link>
            </li>
          </>
        )}
      </ul>
      <button type="button" className="btn btn-ghost" onClick={onLogout}>
        Đăng xuất
      </button>
    </div>
  );
}

/**
 * Chân trang. Tên liên kết ở đây cố ý khác các liên kết trên thanh trên cùng (Đăng nhập, Đơn
 * hàng, Giỏ hàng...) để test E2E tìm liên kết theo tên không bị trùng.
 */
function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <p className="brand">
            <img className="brand-mark" src="/favicon.png" alt="" width={40} height={40} />
            Fashion Shop
          </p>
          <p>Thời trang cho mọi phong cách</p>
        </div>
        <div>
          <h2 className="footer-title">Mua sắm</h2>
          <ul>
            <li>
              <Link to="/products">Xem mọi sản phẩm</Link>
            </li>
            <li>
              <Link to={productsPath({ sort: 'NEWEST' })}>Hàng mới về</Link>
            </li>
            <li>
              <Link to="/survey">Làm khảo sát sở thích</Link>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="footer-title">Giao hàng và thanh toán</h2>
          <ul>
            <li>Miễn phí giao hàng từ {formatPrice(FREE_SHIPPING_FROM)}</li>
            <li>Trả tiền khi nhận hàng hoặc qua VNPay</li>
          </ul>
        </div>
        <div>
          <h2 className="footer-title">Dự án</h2>
          <ul>
            <li>Đồ án môn Các công nghệ phần mềm mới, HCMUTE 2026</li>
            <li>
              <Link to="/health">Kiểm tra kết nối backend</Link>
            </li>
          </ul>
        </div>
      </div>
      <p className="container footer-copyright">© 2026 Fashion Shop</p>
    </footer>
  );
}

export default Layout;
