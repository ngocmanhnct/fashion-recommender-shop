import { env } from './config/env.js';
import { logger } from './core/logger.js';
import { paymentService } from './modules/payment/payment.service.js';
import { refundService } from './modules/payment/refund.service.js';
import { campaignService } from './modules/segment/campaign.service.js';

interface Job {
  name: string;
  intervalMs: number;
  run: () => Promise<unknown>;
}

/** Việc định kỳ của backend; thêm việc mới vào đây. */
export const JOBS: Job[] = [
  {
    name: 'Hủy đơn ONLINE quá hạn (BR-34)',
    intervalMs: 5 * 60_000,
    run: () => paymentService.cancelExpiredOnlineOrders(),
  },
  {
    name: 'Hoàn tiền VNPay (BR-28)',
    intervalMs: 60_000,
    run: () => refundService.processPending(),
  },
  {
    name: 'Tự tặng mã cho khách mới vào nhóm (BR-43)',
    intervalMs: 60_000,
    run: async () => {
      const granted = await campaignService.grantAutoOffers();
      if (granted > 0) logger.info(`Tự tặng mã cho ${granted} khách mới vào nhóm`);
    },
  },
];

/**
 * Chạy các việc định kỳ (tắt bằng SCHEDULING_ENABLED=false). Mỗi việc chạy lần đầu sau 1 chu kỳ,
 * lần sau chỉ bắt đầu khi lần trước xong (như fixedDelay của Spring).
 */
export function startJobs(): () => void {
  if (!env.SCHEDULING_ENABLED) return () => undefined;
  const timers = new Set<NodeJS.Timeout>();
  let stopped = false;
  for (const job of JOBS) {
    const loop = () => {
      if (stopped) return;
      const timer = setTimeout(async () => {
        timers.delete(timer);
        try {
          await job.run();
        } catch (err) {
          logger.error({ err }, `Việc định kỳ "${job.name}" lỗi`);
        }
        loop();
      }, job.intervalMs);
      timers.add(timer);
    };
    loop();
  }
  return () => {
    stopped = true;
    timers.forEach(clearTimeout);
  };
}
