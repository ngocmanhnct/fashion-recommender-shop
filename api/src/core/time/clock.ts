/** Đồng hồ dùng chung; test thay bằng setNow để cố định thời điểm. */
let override: (() => Date) | null = null;

/** Thời điểm hiện tại. */
export function now(): Date {
  return override ? override() : new Date();
}

/** Test: cố định thời điểm (null để bỏ). */
export function setNow(fn: (() => Date) | null): void {
  override = fn;
}
