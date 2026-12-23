// Giao diện sáng/tối. Giao diện đang dùng nằm ở thuộc tính data-theme của thẻ <html>, CSS đổi màu theo
// thuộc tính này (index.css). Khách đã bấm nút thì nhớ lựa chọn trong localStorage; chưa bấm thì theo
// cài đặt của máy. index.html có 1 đoạn script ngắn đọc cùng khóa này để đặt giao diện trước khi trang
// vẽ (không chớp nền trắng): đổi tên khóa hay cách chọn thì sửa cả 2 nơi.
export const THEME_KEY = 'fashionshop.theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function savedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' || saved === 'light' ? saved : null;
  } catch {
    return null;
  }
}

// jsdom và trình duyệt cũ thiếu matchMedia hoặc addEventListener của nó: coi như máy để giao diện sáng.
const darkMedia = () => window.matchMedia?.(DARK_QUERY);

export function getTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

const listeners = new Set();

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  listeners.forEach((listener) => listener());
}

/** Đổi giao diện và nhớ lựa chọn cho lần sau. */
export function setTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* localStorage bị chặn: chỉ đổi đến lần tải trang sau. */
  }
  applyTheme(theme);
}

/** Báo khi giao diện đổi: do bấm nút, do tab khác đổi, hoặc do máy đổi (khi khách chưa chọn). */
export function subscribeTheme(listener) {
  const media = darkMedia();
  const sync = () => applyTheme(savedTheme() ?? (media?.matches ? 'dark' : 'light'));
  const handleStorage = (event) => {
    // key null: tab khác xóa toàn bộ localStorage.
    if (event.key === THEME_KEY || event.key === null) sync();
  };
  listeners.add(listener);
  window.addEventListener('storage', handleStorage);
  media?.addEventListener?.('change', sync);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
    media?.removeEventListener?.('change', sync);
  };
}
