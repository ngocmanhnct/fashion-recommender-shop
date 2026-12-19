import { env } from './config/env.js';
import { createApp } from './app.js';
import { connectMongo, disconnectMongo } from './core/db/mongo.js';
import { logger } from './core/logger.js';
import { startJobs } from './jobs.js';
import { startup } from './startup.js';

async function main(): Promise<void> {
  await connectMongo(env.MONGODB_URI);
  await startup();
  const stopJobs = startJobs();
  const server = createApp().listen(env.PORT, () => {
    logger.info(`Started: API Express lắng nghe cổng ${env.PORT}`);
  });
  const shutdown = (signal: string) => {
    logger.info(`Nhận ${signal}, dừng server`);
    stopJobs();
    server.close(() => {
      void disconnectMongo().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Không khởi động được');
  process.exit(1);
});
