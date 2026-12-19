/**
 * Giới tính của sản phẩm theo tên và danh mục (cùng quy tắc với `app/recommendation/gender.py` của
 * ml-service): tên có "unisex" hoặc cả "nam" lẫn "nữ" là dùng chung; danh mục kết thúc bằng " nam" /
 * " nữ" quyết định trước tên.
 */
export type ProductGenderValue = 'MALE' | 'FEMALE';

const NOT_GENDER = /việt nam|nam châm|miền nam/g;
// \b của JavaScript chỉ hiểu chữ ASCII ("nữ" có chữ có dấu): dùng lookaround theo lớp chữ Unicode.
const word = (w: string) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${w})(?![\\p{L}\\p{N}_])`, 'u');
const MALE = word('nam|phái mạnh');
const FEMALE = word('nữ|phái đẹp');
const UNISEX = word('unisex');

const normalize = (v: string | null | undefined) => (v ?? '').normalize('NFC').toLowerCase();

export function genderOf(
  categoryName: string | null | undefined,
  productName: string | null | undefined
): ProductGenderValue | null {
  const name = normalize(productName).replace(NOT_GENDER, ' ');
  const male = MALE.test(name);
  const female = FEMALE.test(name);
  if (UNISEX.test(name) || (male && female)) return null;
  const category = normalize(categoryName);
  if (category.endsWith(' nam')) return 'MALE';
  if (category.endsWith(' nữ')) return 'FEMALE';
  if (male) return 'MALE';
  return female ? 'FEMALE' : null;
}

/** Sản phẩm hợp giới tính khách chọn (chưa chọn thì mọi sản phẩm đều hợp). */
export function fitsGender(
  wanted: string | null | undefined,
  categoryName: string | null | undefined,
  productName: string | null | undefined
): boolean {
  if (wanted !== 'MALE' && wanted !== 'FEMALE') return true;
  const gender = genderOf(categoryName, productName);
  return gender === null || gender === wanted;
}
