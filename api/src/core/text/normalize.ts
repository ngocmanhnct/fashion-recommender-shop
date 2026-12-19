/** Chuẩn hóa Unicode NFC (chữ dựng sẵn); chữ tách dấu (NFD) làm tìm kiếm không ra. */
export function nfc(text: string): string;
export function nfc(text: string | null | undefined): string | null;
export function nfc(text: string | null | undefined): string | null {
  return text == null ? null : text.normalize('NFC');
}

/** Bỏ dấu, đ → d, chữ thường: so sánh như collation bỏ dấu của MySQL. */
export function fold(text: string | null | undefined): string {
  if (text == null) return '';
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

/** Khóa so trùng tên (bỏ dấu, không phân biệt hoa thường, bỏ khoảng trắng 2 đầu). */
export function nameKey(text: string): string {
  return fold(text).trim();
}

/** Chuỗi tìm kiếm: bỏ dấu, ký tự không phải chữ/số thành khoảng trắng, gộp khoảng trắng. */
export function searchText(...parts: (string | null | undefined)[]): string {
  return fold(parts.filter(Boolean).join(' '))
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Thoát ký tự đặc biệt để đưa vào RegExp. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
