// Sản phẩm khách bấm "Yêu thích" khi chưa đăng nhập, giữ trong phiên của tab để lưu ngay sau khi
// đăng nhập xong (WishlistProvider).

const STORAGE_KEY = 'fashionshop.pending-wish';

/** Nhớ sản phẩm vừa bấm. */
export function rememberWish(productId) {
  try {
    sessionStorage.setItem(STORAGE_KEY, String(productId));
  } catch {
    /* sessionStorage bị chặn: khách bấm lại sau khi đăng nhập. */
  }
}

/** Lấy rồi xóa lần bấm đã nhớ: mã sản phẩm, null nếu không có. */
export function takeWish() {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    const productId = Number(saved);
    return Number.isSafeInteger(productId) && productId > 0 ? productId : null;
  } catch {
    return null;
  }
}
