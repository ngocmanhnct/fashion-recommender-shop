import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { vi } from 'vitest';
import { AuthContext } from '../src/context/authContext';
import { CartContext } from '../src/context/cartContext';
import ConfirmProvider from '../src/context/ConfirmProvider';
import ToastProvider from '../src/context/ToastProvider';
import { WishlistContext } from '../src/context/wishlistContext';

/** Giá trị giả của AuthContext: mặc định chưa đăng nhập. */
export function authValue(overrides = {}) {
  return {
    user: null,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    updateUser: vi.fn(),
    ...overrides,
  };
}

/** Giá trị giả của CartContext: mặc định giỏ trống của khách chưa đăng nhập. */
export function cartValue(overrides = {}) {
  return {
    mode: 'guest',
    cart: { items: [], notices: [], totalQuantity: 0, subtotal: 0 },
    loading: false,
    error: null,
    notices: [],
    count: 0,
    refresh: vi.fn(() => Promise.resolve(null)),
    addItem: vi.fn(() => Promise.resolve(null)),
    updateQuantity: vi.fn(() => Promise.resolve(null)),
    removeItem: vi.fn(() => Promise.resolve(null)),
    dismissNotices: vi.fn(),
    ...overrides,
  };
}

/** Giá trị giả của WishlistContext: mặc định chưa thích sản phẩm nào. */
export function wishlistValue(overrides = {}) {
  return {
    ids: [],
    loadError: null,
    reload: vi.fn(),
    setLiked: vi.fn(() => Promise.resolve()),
    pendingFailure: null,
    ...overrides,
  };
}

const CUSTOMER = { id: 7, email: 'khach@example.com', fullName: 'Khách Thử', role: 'CUSTOMER' };
const ADMIN = { id: 1, email: 'admin@example.com', fullName: 'Quản Trị', role: 'ADMIN' };
export const users = { CUSTOMER, ADMIN };

// Trang bị chuyển tới (Navigate) hiện đường dẫn và state để test kiểm tra.
function LocationProbe() {
  const location = useLocation();
  return (
    <p data-testid="location">
      {location.pathname}
      {location.search}
      {location.state ? ` ${JSON.stringify(location.state)}` : ''}
    </p>
  );
}

/**
 * Vẽ ui ở đường dẫn path (có thể kèm ?truy vấn, #neo) với AuthContext, CartContext, WishlistContext giả và router trong
 * bộ nhớ. route là mẫu đường dẫn của ui (vd '/products/:id'); mọi đường dẫn khác hiện
 * LocationProbe.
 */
export function renderWithContext(
  ui,
  {
    auth = authValue(),
    cart = cartValue(),
    wishlist = wishlistValue(),
    path = '/',
    route = path.split(/[?#]/)[0],
    state,
  } = {}
) {
  const [beforeHash, hash = ''] = path.split('#');
  const [pathname, search = ''] = beforeHash.split('?');
  const entry = {
    pathname,
    search: search ? `?${search}` : '',
    hash: hash ? `#${hash}` : '',
    state,
  };
  const tree = (element) => (
    <AuthContext.Provider value={auth}>
      <CartContext.Provider value={cart}>
        <WishlistContext.Provider value={wishlist}>
          <MemoryRouter initialEntries={[entry]}>
            <ToastProvider>
              <ConfirmProvider>
                <Routes>
                  <Route path={route} element={element} />
                  <Route path="*" element={<LocationProbe />} />
                </Routes>
              </ConfirmProvider>
            </ToastProvider>
          </MemoryRouter>
        </WishlistContext.Provider>
      </CartContext.Provider>
    </AuthContext.Provider>
  );
  const result = render(tree(ui));
  // rerender giữ nguyên Context và router, chỉ thay ui.
  return { ...result, rerender: (next) => result.rerender(tree(next)), auth, cart, wishlist };
}
