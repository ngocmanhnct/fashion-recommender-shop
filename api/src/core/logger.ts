import { pino } from 'pino';
import { env } from '../config/env.js';

/** Logger dùng chung (JSON, 1 dòng mỗi sự kiện). */
export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  base: undefined,
});
