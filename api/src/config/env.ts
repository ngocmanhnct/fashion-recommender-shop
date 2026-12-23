import { z } from 'zod';

/** Chuỗi rỗng coi như không đặt (docker compose truyền `${X:-}` thành chuỗi rỗng). */
const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

const bool = (fallback: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v.trim() === '' ? fallback : v.trim() === 'true'));

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  MONGODB_URI: z.string().default('mongodb://localhost:27018/fashionshop?directConnection=true'),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  JWT_SECRET: optional,
  JWT_EXPIRATION_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(24 * 60 * 60),
  ADMIN_EMAIL: optional,
  ADMIN_PASSWORD: optional,
  CATALOG_SEED_ENABLED: bool(true),
  CATALOG_SEED_LOCATION: optional,
  ML_SERVICE_URL: z.string().default('http://localhost:8000'),
  ML_SERVICE_ENABLED: bool(true),
  ML_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(500),
  VNPAY_TMN_CODE: optional,
  VNPAY_HASH_SECRET: optional,
  VNPAY_PAY_URL: z.string().default('https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html'),
  VNPAY_API_URL: z.string().default('https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction'),
  VNPAY_RETURN_URL: z.string().default('http://localhost:5173/payment/vnpay-return'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  MAIL_HOST: optional,
  MAIL_PORT: z.coerce.number().int().positive().default(587),
  MAIL_USERNAME: optional,
  MAIL_PASSWORD: optional,
  MAIL_FROM: optional,
  MAIL_LOG_LINKS: bool(false),
  SCHEDULING_ENABLED: bool(true),
  LOG_LEVEL: z.string().default('info'),
});

export type Env = z.infer<typeof schema>;

/** Đọc và kiểm tra biến môi trường; sai thì dừng ngay lúc khởi động. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Biến môi trường không hợp lệ: ${detail}`);
  }
  return parsed.data;
}

export const env: Env = loadEnv();

/** Danh sách origin được gọi API từ trình duyệt. */
export function corsOrigins(): string[] {
  return env.CORS_ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}
