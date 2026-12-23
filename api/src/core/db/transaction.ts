import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';

// Mọi thao tác Mongoose chạy trong connection.transaction() tự dùng session của giao dịch
// (AsyncLocalStorage), không phải truyền session qua từng repository. Đặt ở đây chứ không ở
// mongo.ts: test tự kết nối, không nạp mongo.ts, nên trước đây withTransaction không quay lui.
mongoose.set('transactionAsyncLocalStorage', true);

type Hook = () => Promise<void> | void;

interface TxContext {
  beforeCommit: Hook[];
  afterCommit: Hook[];
  state: Map<string, unknown>;
}

const storage = new AsyncLocalStorage<TxContext>();

/**
 * Chạy `work` trong 1 giao dịch MongoDB. Giao dịch lồng nhau dùng chung giao dịch ngoài cùng.
 * Driver tự chạy lại toàn bộ `work` khi gặp TransientTransactionError (xung đột ghi giữa 2 giao
 * dịch), thay TransactionRetry + SELECT … FOR UPDATE của bản MySQL: mọi thao tác trong `work`
 * phải chạy lại được.
 */
export async function withTransaction<T>(work: () => Promise<T>): Promise<T> {
  if (storage.getStore()) return work();
  let ctx!: TxContext;
  const result = await mongoose.connection.transaction(async () => {
    ctx = { beforeCommit: [], afterCommit: [], state: new Map() };
    const value = await storage.run(ctx, work);
    for (const hook of ctx.beforeCommit) await storage.run(ctx, hook);
    return value;
  });
  for (const hook of ctx.afterCommit) {
    try {
      await hook();
    } catch {
      // Việc sau commit (gửi email...) tự ghi log lỗi của mình; không làm hỏng kết quả.
    }
  }
  return result;
}

/** Có đang trong giao dịch không. */
export function inTransaction(): boolean {
  return storage.getStore() !== undefined;
}

/** Đăng ký việc chạy ngay trước commit (vẫn trong giao dịch); lỗi thì giao dịch quay lui. */
export function beforeCommit(hook: Hook): void {
  const ctx = storage.getStore();
  if (!ctx) throw new Error('beforeCommit chỉ gọi được trong giao dịch');
  ctx.beforeCommit.push(hook);
}

/** Đăng ký việc chạy sau khi commit thành công; ngoài giao dịch thì chạy ngay. */
export async function afterCommit(hook: Hook): Promise<void> {
  const ctx = storage.getStore();
  if (!ctx) {
    await hook();
    return;
  }
  ctx.afterCommit.push(hook);
}

/**
 * Dữ liệu riêng của giao dịch đang chạy (tạo bằng `init` ở lần gọi đầu). Giao dịch chạy lại thì
 * bắt đầu với dữ liệu mới.
 */
export function txState<T>(key: string, init: () => T): { value: T; created: boolean } {
  const ctx = storage.getStore();
  if (!ctx) throw new Error('txState chỉ gọi được trong giao dịch');
  if (ctx.state.has(key)) return { value: ctx.state.get(key) as T, created: false };
  const value = init();
  ctx.state.set(key, value);
  return { value, created: true };
}
