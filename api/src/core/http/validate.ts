import type { Request } from 'express';
import type { z } from 'zod';
import { AppError, ValidationError } from './errors.js';

/** Tên trường kiểu Spring: `answers[0].questionCode`. */
function fieldName(path: PropertyKey[]): string {
  return path.reduce<string>((acc, seg) => {
    if (typeof seg === 'number') return `${acc}[${seg}]`;
    return acc ? `${acc}.${String(seg)}` : String(seg);
  }, '');
}

/** Đổi lỗi Zod thành map tên trường → thông báo (giữ lỗi đầu tiên mỗi trường). */
function toFieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = fieldName(issue.path) || '_';
    if (!(field in errors)) errors[field] = issue.message;
  }
  return errors;
}

/** Kiểm tra body theo schema; sai thì 400 kèm `errors`. */
export function parseBody<S extends z.ZodType>(schema: S, req: Request): z.infer<S> {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) throw new ValidationError(toFieldErrors(result.error));
  return result.data;
}

/** Kiểm tra query; sai thì 400 "Giá trị của tham số X không hợp lệ" như Spring. */
export function parseQuery<S extends z.ZodType>(schema: S, req: Request): z.infer<S> {
  const result = schema.safeParse(req.query ?? {});
  if (!result.success) {
    const name = result.error.issues[0]?.path.join('.') ?? '';
    throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  }
  return result.data;
}

/** Đọc tham số đường dẫn dạng số nguyên dương; sai thì 400. */
export function idParam(req: Request, name = 'id'): number {
  const raw = req.params[name];
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0 || String(value) !== raw) {
    throw new AppError(400, `Giá trị của tham số ${name} không hợp lệ`);
  }
  return value;
}
