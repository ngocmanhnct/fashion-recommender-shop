// Sản phẩm khách bấm "Yêu thích" khi chưa đăng nhập, giữ trong phiên của tab để lưu ngay sau khi
// đăng nhập xong và quay lại sản phẩm.

const STORAGE_KEY = 'fashionshop.pending-wish';

/** Nhớ sản phẩm vừa bấm. */
export function rememberWish(productId) {
  try {
    sessionStorage.setItem(STORAGE_KEY, String(productId));
  } catch {
    /* sessionStorage bị chặn: khách bấm lại sau khi đăng nhập. */
  }
}

/** Lấy rồi xóa lần bấm đã nhớ; true nếu đúng sản phẩm này. */
export function takeWish(productId) {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    return saved === String(productId);
  } catch {
    return false;
  }
}
