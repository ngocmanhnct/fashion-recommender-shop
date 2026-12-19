import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env.js';
import { logger } from '../logger.js';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  transporter ??= nodemailer.createTransport({
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    secure: env.MAIL_PORT === 465,
    auth: env.MAIL_USERNAME ? { user: env.MAIL_USERNAME, pass: env.MAIL_PASSWORD } : undefined,
  });
  return transporter;
}

/** Có cấu hình máy chủ gửi email (MAIL_HOST) hay không. */
export function emailEnabled(): boolean {
  return Boolean(env.MAIL_HOST);
}

/**
 * Gửi email văn bản ở nền, không chờ, không ném lỗi (lỗi chỉ ghi log). Chưa cấu hình MAIL_HOST
 * thì không gửi; MAIL_LOG_LINKS=true thì in nội dung ra log để thử trên máy.
 */
export function sendEmailAsync(to: string, subject: string, text: string): void {
  if (!emailEnabled()) {
    if (env.MAIL_LOG_LINKS) {
      logger.info(`Chưa cấu hình MAIL_HOST, email tới ${to} không được gửi:\n${text}`);
    } else {
      logger.warn(`Chưa cấu hình MAIL_HOST: không gửi được email "${subject}" tới ${to}`);
    }
    return;
  }
  const from = env.MAIL_FROM ?? env.MAIL_USERNAME;
  getTransporter()
    .sendMail({ from, to, subject, text })
    .then(() => logger.info(`Đã gửi email "${subject}" tới ${to}`))
    .catch((err: Error) =>
      logger.error(`Không gửi được email "${subject}" tới ${to}: ${err.message}`)
    );
}
