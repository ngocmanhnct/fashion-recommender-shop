/** Lỗi nghiệp vụ có mã HTTP; GlobalErrorHandler chuyển thành ProblemDetail. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
    readonly headers: Record<string, string> = {}
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** 400: dữ liệu sai quy tắc nghiệp vụ (không gắn với 1 trường). */
export class InvalidRequestError extends AppError {
  constructor(message: string) {
    super(400, message);
  }
}

/** 400: dữ liệu không hợp lệ theo từng trường. */
export class ValidationError extends AppError {
  constructor(errors: Record<string, string>, message = 'Dữ liệu không hợp lệ') {
    super(400, message, { errors });
  }
}

/** 401. */
export class UnauthorizedError extends AppError {
  constructor(message = 'Bạn cần đăng nhập') {
    super(401, message);
  }
}

/** 403. */
export class ForbiddenError extends AppError {
  constructor(message = 'Bạn không có quyền thực hiện thao tác này') {
    super(403, message);
  }
}

/** 404. */
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(404, message);
  }
}

/** 409. */
export class ConflictError extends AppError {
  constructor(message: string, extra: Record<string, unknown> = {}) {
    super(409, message, extra);
  }
}

/** 429 kèm Retry-After (giây). */
export class TooManyRequestsError extends AppError {
  constructor(message: string, retryAfterSeconds: number) {
    super(429, message, {}, { 'Retry-After': String(retryAfterSeconds) });
  }
}

/** 503: phụ thuộc bên ngoài (VNPay, ml-service) không dùng được. */
export class ServiceUnavailableError extends AppError {
  constructor(message: string) {
    super(503, message);
  }
}
