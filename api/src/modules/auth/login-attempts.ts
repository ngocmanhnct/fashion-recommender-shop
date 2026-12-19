import { TooManyRequestsError } from '../../core/http/errors.js';
import { now } from '../../core/time/clock.js';

/**
 * Đếm đăng nhập sai theo email, trong bộ nhớ (đúng khi chỉ chạy 1 instance): 5 lần sai trong 15
 * phút thì khóa 15 phút. startAttempt giữ chỗ trước khi kiểm tra mật khẩu (bcrypt chậm, chạy bất
 * đồng bộ) nên gửi song song cũng chỉ thử được 5 mật khẩu; sau đó luôn gọi đúng 1 trong
 * recordFailure/recordSuccess/release.
 */
export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 15 * 60_000;
export const LOCK_DURATION_MS = 15 * 60_000;
const MAX_TRACKED_EMAILS = 10_000;
const BUSY_RETRY_AFTER_MS = 60_000;
const CLEAN_UP_INTERVAL_MS = 60_000;

interface AttemptState {
  failures: number[];
  lockedUntil: number | null;
  inFlight: number;
}

const states = new Map<string, AttemptState>();
let lastCleanUp: number | null = null;

function tooMany(retryAfterMs: number): TooManyRequestsError {
  const seconds = Math.ceil(retryAfterMs / 1000);
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return new TooManyRequestsError(
    `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút`,
    seconds
  );
}

function dropOldFailures(state: AttemptState, at: number): void {
  const windowStart = at - ATTEMPT_WINDOW_MS;
  while (state.failures.length > 0 && state.failures[0] <= windowStart) state.failures.shift();
}

function stateOf(email: string): AttemptState {
  let state = states.get(email);
  if (!state) {
    state = { failures: [], lockedUntil: null, inFlight: 0 };
    states.set(email, state);
  }
  return state;
}

/** Giữ chỗ 1 lần thử; đang khóa hoặc đã đủ lượt đang chạy thì 429. */
export function startAttempt(email: string): void {
  const at = now().getTime();
  const state = stateOf(email);
  if (state.lockedUntil !== null) {
    if (at < state.lockedUntil) throw tooMany(state.lockedUntil - at);
    state.lockedUntil = null;
  }
  dropOldFailures(state, at);
  if (state.failures.length + state.inFlight >= MAX_FAILED_ATTEMPTS) {
    throw tooMany(BUSY_RETRY_AFTER_MS);
  }
  state.inFlight++;
}

/** Trả chỗ khi lần thử không đi tới kết luận đúng/sai (lỗi khác). */
export function release(email: string): void {
  const state = states.get(email);
  if (state) state.inFlight = Math.max(0, state.inFlight - 1);
}

/** Ghi 1 lần sai; đủ 5 lần trong 15 phút thì khóa. */
export function recordFailure(email: string): void {
  const at = now().getTime();
  const state = stateOf(email);
  state.inFlight = Math.max(0, state.inFlight - 1);
  if (state.lockedUntil !== null && at >= state.lockedUntil) state.lockedUntil = null;
  state.failures.push(at);
  dropOldFailures(state, at);
  if (state.failures.length >= MAX_FAILED_ATTEMPTS) {
    state.lockedUntil = at + LOCK_DURATION_MS;
    state.failures = [];
  }
  cleanUpIfTooMany(at);
}

/** Đúng mật khẩu (hoặc đặt lại mật khẩu): xóa mọi lần sai và khóa. */
export function recordSuccess(email: string): void {
  states.delete(email);
}

/** Test: xóa toàn bộ trạng thái. */
export function resetLoginAttempts(): void {
  states.clear();
  lastCleanUp = null;
}

function cleanUpIfTooMany(at: number): void {
  if (states.size <= MAX_TRACKED_EMAILS) return;
  if (lastCleanUp !== null && at < lastCleanUp + CLEAN_UP_INTERVAL_MS) return;
  lastCleanUp = at;
  for (const [email, state] of states) {
    dropOldFailures(state, at);
    const idle =
      state.inFlight === 0 &&
      state.failures.length === 0 &&
      (state.lockedUntil === null || at >= state.lockedUntil);
    if (idle) states.delete(email);
  }
}
