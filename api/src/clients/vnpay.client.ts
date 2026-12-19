import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { VN_OFFSET_MS } from '../core/time/vn.js';

const VERSION = '2.1.0';
const SECURE_HASH = 'vnp_SecureHash';

/** Thời gian dạng VNPay (yyyyMMddHHmmss, giờ Việt Nam). */
export function vnpayTime(date: Date): string {
  const d = new Date(date.getTime() + VN_OFFSET_MS);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

/** Mã hóa URL như URLEncoder của Java (US-ASCII, dấu cách thành +). */
function urlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, '+')
    .replace(/[!'()~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function encode(params: [string, string][]): string {
  return params.map(([k, v]) => `${urlEncode(k)}=${urlEncode(v)}`).join('&');
}

function hmac(data: string): string {
  return createHmac('sha512', Buffer.from(env.VNPAY_HASH_SECRET ?? '', 'utf8'))
    .update(data, 'utf8')
    .digest('hex');
}

function constantTimeEquals(a: string, b: string): boolean {
  const x = Buffer.from(a, 'ascii');
  const y = Buffer.from(b, 'ascii');
  return x.length === y.length && timingSafeEqual(x, y);
}

export interface PaymentRequest {
  txnRef: string;
  amount: number;
  orderInfo: string;
  ipAddress: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface RefundRequest {
  txnRef: string;
  transactionNo: string;
  transactionDate: string;
  amount: number;
  orderInfo: string;
  ipAddress: string;
  createdAt: Date;
}

export interface RefundResult {
  succeeded: boolean;
  failureReason: string | null;
}

/** Test: thay hàm gọi API hoàn tiền. */
let refundOverride: ((r: RefundRequest) => Promise<RefundResult>) | null = null;
export function setRefundOverride(fn: ((r: RefundRequest) => Promise<RefundResult>) | null) {
  refundOverride = fn;
}

/** Cổng thanh toán VNPay sandbox, phiên bản 2.1.0 (US-10, BR-28): ký HMAC-SHA512. */
export const vnPayClient = {
  configured(): boolean {
    return Boolean(env.VNPAY_TMN_CODE && env.VNPAY_HASH_SECRET);
  },

  /** Đường dẫn thanh toán: tham số sắp theo tên, `vnp_Amount` = tổng × 100. */
  paymentUrl(r: PaymentRequest): string {
    const params: Record<string, string> = {
      vnp_Version: VERSION,
      vnp_Command: 'pay',
      vnp_TmnCode: env.VNPAY_TMN_CODE!,
      vnp_Amount: String(r.amount * 100),
      vnp_CurrCode: 'VND',
      vnp_TxnRef: r.txnRef,
      vnp_OrderInfo: r.orderInfo,
      vnp_OrderType: 'other',
      vnp_Locale: 'vn',
      vnp_ReturnUrl: env.VNPAY_RETURN_URL,
      vnp_IpAddr: r.ipAddress,
      vnp_CreateDate: vnpayTime(r.createdAt),
      vnp_ExpireDate: vnpayTime(r.expiresAt),
    };
    const query = encode(Object.entries(params).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    return `${env.VNPAY_PAY_URL}?${query}&${SECURE_HASH}=${hmac(query)}`;
  },

  /** Kiểm tra chữ ký dữ liệu VNPay gửi về (trang trả về, IPN). */
  verify(params: Record<string, string>): boolean {
    const received = params[SECURE_HASH];
    if (!received || !this.configured()) return false;
    const signed = Object.entries(params)
      .filter(
        ([k, v]) => k.startsWith('vnp_') && k !== SECURE_HASH && k !== 'vnp_SecureHashType' && v
      )
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return constantTimeEquals(hmac(encode(signed)), received.toLowerCase());
  },

  /** Gọi API hoàn tiền toàn phần (thứ tự trường ký do VNPay quy định). */
  async refund(r: RefundRequest): Promise<RefundResult> {
    if (refundOverride) return refundOverride(r);
    if (!this.configured())
      return { succeeded: false, failureReason: 'Cửa hàng chưa cấu hình VNPay' };
    const requestId = randomUUID().replace(/-/g, '');
    const createDate = vnpayTime(r.createdAt);
    const amount = String(r.amount * 100);
    const tmn = env.VNPAY_TMN_CODE!;
    const data = [
      requestId,
      VERSION,
      'refund',
      tmn,
      '02',
      r.txnRef,
      amount,
      r.transactionNo,
      r.transactionDate,
      'fashionshop',
      createDate,
      r.ipAddress,
      r.orderInfo,
    ].join('|');
    const body = {
      vnp_RequestId: requestId,
      vnp_Version: VERSION,
      vnp_Command: 'refund',
      vnp_TmnCode: tmn,
      vnp_TransactionType: '02',
      vnp_TxnRef: r.txnRef,
      vnp_Amount: amount,
      vnp_TransactionNo: r.transactionNo,
      vnp_TransactionDate: r.transactionDate,
      vnp_CreateBy: 'fashionshop',
      vnp_CreateDate: createDate,
      vnp_IpAddr: r.ipAddress,
      vnp_OrderInfo: r.orderInfo,
      vnp_SecureHash: hmac(data),
    };
    let response: Record<string, unknown>;
    try {
      const res = await fetch(env.VNPAY_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      response = (await res.json()) as Record<string, unknown>;
    } catch (err) {
      return { succeeded: false, failureReason: `Không gọi được VNPay: ${(err as Error).message}` };
    }
    if (!response) return { succeeded: false, failureReason: 'VNPay không trả về dữ liệu' };
    const text = (k: string) => (response[k] == null ? '' : String(response[k]));
    if (text('vnp_ResponseCode') !== '00') {
      return {
        succeeded: false,
        failureReason: `VNPay từ chối hoàn tiền (mã ${text('vnp_ResponseCode')}): ${text('vnp_Message')}`,
      };
    }
    const check = [
      'vnp_ResponseId',
      'vnp_Command',
      'vnp_ResponseCode',
      'vnp_Message',
      'vnp_TmnCode',
      'vnp_TxnRef',
      'vnp_Amount',
      'vnp_BankCode',
      'vnp_PayDate',
      'vnp_TransactionNo',
      'vnp_TransactionType',
      'vnp_TransactionStatus',
      'vnp_OrderInfo',
    ]
      .map(text)
      .join('|');
    if (!constantTimeEquals(hmac(check), text(SECURE_HASH).toLowerCase())) {
      return {
        succeeded: false,
        failureReason: 'Chữ ký phản hồi hoàn tiền của VNPay không hợp lệ',
      };
    }
    return { succeeded: true, failureReason: null };
  },
};
