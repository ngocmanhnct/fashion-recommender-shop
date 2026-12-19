import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { corsOrigins, env } from './config/env.js';
import { authenticate, requireRole } from './core/auth/guards.js';
import { logger } from './core/logger.js';
import { errorHandler, notFoundHandler } from './core/http/problem.js';
import { adminRouters, publicRouters } from './routes.js';

/** Tạo Express app (không listen): server.ts chạy thật, test gọi thẳng bằng supertest. */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.set('trust proxy', true);
  app.set('query parser', 'extended');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: corsOrigins(), credentials: true, maxAge: 3600 }));
  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url === '/actuator/health' } }));
  }
  app.use(express.json({ limit: '1mb' }));

  app.get('/actuator/health', (_req, res) => {
    res.json({ status: 'UP' });
  });

  app.use(authenticate);

  // Mọi API quản trị đi qua 1 cửa chặn ADMIN: route admin mới không thể quên phân quyền.
  const admin = Router();
  admin.use(requireRole('ADMIN'));
  for (const [path, router] of adminRouters()) admin.use(path, router);
  app.use('/api/admin', admin);

  for (const [path, router] of publicRouters()) app.use(path, router);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
