import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { JOBS, startJobs } from '../src/jobs.js';

// Việc nào test không theo dõi riêng cũng không được chạy thật.
beforeEach(() => {
  for (const job of JOBS) vi.spyOn(job, 'run').mockResolvedValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  env.SCHEDULING_ENABLED = true;
});

describe('việc định kỳ', () => {
  it('chạy sau mỗi chu kỳ, lần sau chỉ bắt đầu khi lần trước xong; lỗi không làm dừng', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const [expiry, refund, campaign] = JOBS;
    const expiryRun = vi.spyOn(expiry, 'run').mockRejectedValue(new Error('lỗi giả lập'));
    const refundRun = vi.spyOn(refund, 'run').mockResolvedValue(0);
    const campaignRun = vi.spyOn(campaign, 'run');
    env.SCHEDULING_ENABLED = true;
    const stop = startJobs();

    await vi.advanceTimersByTimeAsync(60_000);
    expect(refundRun).toHaveBeenCalledTimes(1);
    expect(campaignRun).toHaveBeenCalledTimes(1);
    expect(expiryRun).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(refundRun).toHaveBeenCalledTimes(5);
    expect(expiryRun).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(expiryRun).toHaveBeenCalledTimes(2);

    stop();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(refundRun).toHaveBeenCalledTimes(10);
  });

  it('dừng giữa lúc việc đang chạy thì không hẹn lần sau', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let finish: () => void = () => undefined;
    const run = vi
      .spyOn(JOBS[1], 'run')
      .mockImplementation(() => new Promise<number>((r) => (finish = () => r(0))));
    vi.spyOn(JOBS[0], 'run').mockResolvedValue(0);
    const stop = startJobs();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(1);
    stop();
    finish();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('SCHEDULING_ENABLED=false thì không chạy gì', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const run = vi.spyOn(JOBS[1], 'run').mockResolvedValue(0);
    env.SCHEDULING_ENABLED = false;
    startJobs();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(run).not.toHaveBeenCalled();
  });
});
