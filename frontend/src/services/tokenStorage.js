// Lưu JWT ở trình duyệt để tải lại trang vẫn còn đăng nhập. Chọn "Ghi nhớ đăng nhập" thì lưu ở
// localStorage (đóng trình duyệt mở lại vẫn còn, dùng chung mọi tab), không chọn thì lưu ở
// sessionStorage (mất khi đóng tab). Token sống 24 giờ (NFR-03); lưu kèm thời điểm hết hạn để tự bỏ
// token cũ thay vì gửi lên rồi mới bị 401.
export const TOKEN_KEY = 'fashionshop.token';
const EXPIRES_AT_KEY = 'fashionshop.tokenExpiresAt';

// Sự kiện báo phiên đăng nhập đã hết: backend trả 401 cho request có gửi token, hoặc token lưu
// trong máy vừa quá hạn. AuthProvider nghe sự kiện này để đăng xuất.
export const UNAUTHORIZED_EVENT = 'fashionshop:unauthorized';

export function saveToken(token, expiresInSeconds, remember = true) {
  // Xóa cả 2 nơi trước: phiên cũ ở nơi kia không được sống lại sau khi đăng nhập tài khoản khác.
  clearToken();
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(TOKEN_KEY, token);
  storage.setItem(EXPIRES_AT_KEY, String(Date.now() + expiresInSeconds * 1000));
}

export function getToken() {
  // Phiên của riêng tab này được ưu tiên hơn phiên chung.
  const storage = sessionStorage.getItem(TOKEN_KEY) ? sessionStorage : localStorage;
  const token = storage.getItem(TOKEN_KEY);
  const expiresAt = Number(storage.getItem(EXPIRES_AT_KEY));
  if (!token || !expiresAt || Date.now() >= expiresAt) {
    clearToken();
    // Token vừa quá hạn (không phải chưa đăng nhập): báo để giao diện đăng xuất, nếu không trang
    // vẫn hiện "Xin chào" trong khi mọi API cần đăng nhập đều trả 401.
    if (token) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    return null;
  }
  return token;
}

export function clearToken() {
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem(TOKEN_KEY);
    storage.removeItem(EXPIRES_AT_KEY);
  }
}
