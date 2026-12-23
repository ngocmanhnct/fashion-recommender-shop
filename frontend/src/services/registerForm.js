// Kiểm tra form đăng ký ngay khi gõ. Quy tắc và câu báo giống backend (api/src/modules/auth/auth.schemas.ts):
// backend vẫn kiểm tra lại, ở đây chỉ để khách biết sớm.

/** Lỗi của mật khẩu đang gõ; chuỗi rỗng là hợp lệ hoặc chưa gõ gì. */
export function passwordError(password) {
  if (!password) return '';
  if (password.length < 8 || password.length > 72) return 'Mật khẩu phải từ 8 đến 72 ký tự';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) {
    return 'Mật khẩu phải có ít nhất 1 chữ cái và 1 chữ số';
  }
  return '';
}

/**
 * Thêm dấu / khi gõ ngày sinh: "25082003" thành "25/08/2003", "5/" thành "05/". Chuỗi đã có dấu /
 * đúng chỗ thì giữ nguyên để sửa 1 số ở giữa không làm xô các số sau.
 */
export function typeBirthdate(value) {
  const padded = value.replace(/(^|\/)(\d)\/$/, '$10$2/');
  if (/^\d{0,2}(\/\d{0,2}(\/\d{0,4})?)?$/.test(padded)) return padded;
  const digits = padded.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
}

/** "25/08/2003" thành "2003-08-25" để gửi backend; null nếu chưa đủ hoặc không có ngày đó. */
export function birthdateToIso(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (!match) return null;
  const [day, month, year] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  // Date tự cộng dồn ngày thừa (31/02 thành 03/03): khác ngày đã gõ là ngày không có thật.
  if (date.getDate() !== day || date.getMonth() !== month - 1 || year < 1900) return null;
  return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

/** Lỗi của ngày sinh. done: đã gõ xong (rời ô hoặc bấm đăng ký) nên gõ thiếu cũng là lỗi. */
export function birthdateError(text, done) {
  if (!text) return '';
  if (!/\/\d{4}$/.test(text)) {
    return done ? 'Nhập đủ ngày/tháng/năm, ví dụ 25/08/2003' : '';
  }
  const iso = birthdateToIso(text);
  if (!iso) return 'Ngày sinh không đúng, nhập theo dạng ngày/tháng/năm';
  const [year, month, day] = iso.split('-').map(Number);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(year, month - 1, day) < today ? '' : 'Ngày sinh phải trước hôm nay';
}
