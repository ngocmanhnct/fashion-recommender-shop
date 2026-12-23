import type { ErrorRequestHandler, RequestHandler } from 'express';
import { STATUS_CODES } from 'node:http';
import { logger } from '../logger.js';
import { AppError } from './errors.js';

/** Phản hồi lỗi theo RFC 9457, cùng dạng ProblemDetail của Spring. */
export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance: string;
  [key: string]: unknown;
}

/** Dựng ProblemDetail. */
export function problem(
  status: number,
  detail: string | undefined,
  instance: string,
  extra: Record<string, unknown> = {}
): ProblemDetail {
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Error',
    status,
    ...(detail === undefined ? {} : { detail }),
    instance,
    ...extra,
  };
}

/** 404 cho đường dẫn không có route. */
export const notFoundHandler: RequestHandler = (req, res) => {
  res
    .status(404)
    .type('application/problem+json')
    .json(problem(404, 'Không tìm thấy đường dẫn', req.path));
};

/** Bắt mọi lỗi, trả ProblemDetail; lỗi không lường trước trả 500 và ghi log. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    for (const [name, value] of Object.entries(err.headers)) res.setHeader(name, value);
    res
      .status(err.status)
      .type('application/problem+json')
      .json(problem(err.status, err.message, req.path, err.extra));
    return;
  }
  // JSON gửi lên hỏng hoặc quá lớn (body-parser).
  const status = typeof err?.status === 'number' ? err.status : undefined;
  if (status && status >= 400 && status < 500) {
    const detail =
      err.type === 'entity.parse.failed'
        ? 'Dữ liệu gửi lên sai định dạng, hãy kiểm tra lại các ô đã nhập'
        : err.message;
    res
      .status(status)
      .type('application/problem+json')
      .json(problem(status, detail, req.path));
    return;
  }
  logger.error({ err, path: req.path }, 'Lỗi không xử lý được');
  res
    .status(500)
    .type('application/problem+json')
    .json(problem(500, undefined, req.path));
};
