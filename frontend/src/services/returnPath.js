// Trang khách đang muốn vào trước khi phải đăng nhập (vd /checkout). Trong cùng một tab, đường dẫn
// này đi theo state của router ({ from }). Riêng quên mật khẩu thì liên kết trong email mở ở tab
// mới, mất state, nên lưu tạm vào localStorage lúc xin liên kết và lấy ra sau khi đặt mật khẩu mới.

const STORAGE_KEY = 'fashionshop.return-path';

/** Bằng thời hạn của liên kết đặt lại mật khẩu (PasswordResetService.TOKEN_LIFETIME). */
const MAX_AGE_MS = 30 * 60 * 1000;

// Quay lại các trang này sau khi đăng nhập là vô nghĩa (hoặc lặp lại chính trang đăng nhập).
const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

/**
 * Đường dẫn trong trang web, không phải trang đăng nhập/đăng ký; còn lại trả null. Chặn cả
 * "//host" và "https://..." để không bị dùng chuyển người dùng sang trang khác.
 */
export function safeReturnPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) return null;
  const pathname = path.split(/[?#]/)[0];
  if (AUTH_PATHS.includes(pathname)) return null;
  return path;
}

/** State cho liên kết tới /login, /register: giữ trang đang muốn vào (nếu có). */
export function returnState(path) {
  const from = safeReturnPath(path);
  return from ? { from } : undefined;
}

/** Nhớ trang cần quay lại cho tab mở từ email. Không có trang hợp lệ thì xóa giá trị cũ. */
export function rememberReturnPath(path) {
  try {
    const from = safeReturnPath(path);
    if (from) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ path: from, at: Date.now() }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    /* localStorage bị chặn: đăng nhập xong về trang mặc định. */
  }
}

/** Lấy rồi xóa trang đã nhớ; quá 30 phút hoặc sai định dạng thì null. */
export function takeReturnPath() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    const saved = JSON.parse(raw ?? 'null');
    if (!saved || typeof saved.at !== 'number' || Date.now() - saved.at > MAX_AGE_MS) return null;
    return safeReturnPath(saved.path);
  } catch {
    return null;
  }
}

/**
 * Trang mở ra ngay sau khi đăng nhập: trang đang muốn vào nếu hợp với vai trò, không thì trang mặc
 * định (admin vào /admin, khách về trang chủ). Admin bấm "Đăng nhập" khi đang xem cửa hàng vẫn vào
 * trang quản trị; khách không bị đưa vào trang quản trị rồi bị đẩy ra.
 */
export function landingPath(user, from) {
  const path = safeReturnPath(from);
  if (user?.role === 'ADMIN') {
    return path && (path.startsWith('/admin') || path.startsWith('/profile')) ? path : '/admin';
  }
  return path && !path.startsWith('/admin') ? path : '/';
}
