import type { Request } from 'express';
import { AppError } from './errors.js';

/** Một trang kết quả, cùng dạng PageResponse của bản Spring. */
export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Dựng trang từ danh sách đã cắt và tổng số phần tử. */
export function pageOf<T>(content: T[], page: number, size: number, total: number): Page<T> {
  return { content, page, size, totalElements: total, totalPages: Math.ceil(total / size) };
}

function intParam(req: Request, name: string, fallback: number): number {
  const raw = req.query[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (typeof raw !== 'string' || !Number.isInteger(value)) {
    throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  }
  return value;
}

/** Đọc page/size như Pageable của Spring (page âm thành 0, size giới hạn 1..maxSize). */
export function pageParams(req: Request, defaultSize = 20, maxSize = 2000) {
  const page = Math.max(0, intParam(req, 'page', 0));
  let size = intParam(req, 'size', defaultSize);
  if (size < 1) size = defaultSize;
  size = Math.min(size, maxSize);
  return { page, size, skip: page * size };
}

/** Đọc tham số số nguyên tùy chọn trên query; sai kiểu thì 400. */
export function optionalInt(req: Request, name: string): number | null {
  const raw = req.query[name];
  if (raw === undefined || raw === '') return null;
  const value = Number(raw);
  if (typeof raw !== 'string' || !Number.isSafeInteger(value)) {
    throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  }
  return value;
}

/** Đọc tham số danh sách số nguyên ("1,2" hoặc lặp lại tham số), bỏ trùng; sai kiểu thì 400. */
export function intList(req: Request, name: string): number[] {
  const raw = req.query[name];
  const values = (Array.isArray(raw) ? raw : raw === undefined ? [] : [raw])
    .flatMap((v) => String(v).split(','))
    .map((v) => v.trim())
    .filter(Boolean)
    .map(Number);
  if (values.some((v) => !Number.isSafeInteger(v))) {
    throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  }
  return [...new Set(values)];
}

/** Đọc tham số chuỗi tùy chọn trên query. */
export function optionalString(req: Request, name: string): string | null {
  const raw = req.query[name];
  if (raw === undefined) return null;
  if (typeof raw !== 'string') throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  return raw;
}

/** Đọc tham số boolean (true/false). */
export function boolParam(req: Request, name: string, fallback: boolean): boolean {
  const raw = req.query[name];
  if (raw === undefined || raw === '') return fallback;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
}

/** Đọc tham số enum. */
export function enumParam<T extends string>(
  req: Request,
  name: string,
  values: readonly T[],
  fallback: T | null
): T | null {
  const raw = req.query[name];
  if (raw === undefined || raw === '') return fallback;
  if (typeof raw !== 'string' || !values.includes(raw as T)) {
    throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  }
  return raw as T;
}

/** Đọc tham số ngày ISO (YYYY-MM-DD) tùy chọn; sai định dạng hay ngày không có thật thì 400. */
export function dateParam(req: Request, name: string): string | null {
  const raw = req.query[name];
  if (raw === undefined || raw === '') return null;
  const valid = () => {
    if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
    const date = new Date(`${raw}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === raw;
  };
  if (!valid()) throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  return raw as string;
}
