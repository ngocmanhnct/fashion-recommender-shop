import { beforeCommit, inTransaction, txState } from '../../core/db/transaction.js';
import { RecomputeRequestModel, type RecomputeTask } from './recompute.model.js';

/** Thời gian chờ của hành động rõ ý: đặt đơn, đổi giỏ, yêu thích, khảo sát (BR-20). */
export const STRONG_ACTION_DELAY_MS = 3_000;
/** Thời gian chờ sau lượt xem chưa đạt ngưỡng. */
export const VIEW_DELAY_MS = 30_000;

/** Ghi (gộp) 1 yêu cầu tính lại: giữ hạn sớm hơn, tăng version. */
async function upsert(accountId: number, task: RecomputeTask, delayMs: number): Promise<void> {
  const at = new Date();
  const dueAt = new Date(at.getTime() + delayMs);
  await RecomputeRequestModel.updateOne(
    { _id: `${accountId}:${task}` },
    [
      {
        $set: {
          accountId,
          taskType: task,
          dueAt: { $min: [{ $ifNull: ['$dueAt', dueAt] }, dueAt] },
          version: { $add: [{ $ifNull: ['$version', 0] }, 1] },
          attempts: { $ifNull: ['$attempts', 0] },
          createdAt: { $ifNull: ['$createdAt', at] },
        },
      },
    ],
    { upsert: true, updatePipeline: true }
  );
}

/**
 * Yêu cầu ml-service tính lại cho tài khoản sau `delayMs` (giờ thật UTC, không theo đồng hồ giả của
 * test). Phải gọi trong giao dịch đọc-ghi: yêu cầu được gom và ghi ngay trước khi giao dịch commit,
 * quay lui thì không ghi gì.
 */
export function requestRecompute(accountId: number, task: RecomputeTask, delayMs: number): void {
  if (!inTransaction()) {
    throw new Error('Yêu cầu tính lại phải được ghi trong một giao dịch đang chạy');
  }
  const key = `${accountId}:${task}`;
  const { value: pending, created } = txState('recompute', () => new Map<string, number>());
  if (created) {
    beforeCommit(async () => {
      for (const [k, delay] of [...pending.entries()].sort()) {
        const [id, t] = k.split(':');
        await upsert(Number(id), t as RecomputeTask, delay);
      }
    });
  }
  const current = pending.get(key);
  pending.set(key, current === undefined ? delayMs : Math.min(current, delayMs));
}
