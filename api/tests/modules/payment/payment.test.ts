import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setRefundOverride } from '../../../src/clients/vnpay.client.js';
import { env } from '../../../src/config/env.js';
import { variantRepository } from '../../../src/modules/catalog/catalog.repository.js';
import { OrderModel } from '../../../src/modules/order/order.model.js';
import { paymentService } from '../../../src/modules/payment/payment.service.js';
import { refundService } from '../../../src/modules/payment/refund.service.js';
import { api, bearer, createAdmin } from '../../helpers.js';
import { customerWithCart, placeOrder } from '../../shop.js';

const SECRET = 'TESTSECRETTESTSECRETTESTSECRET12';

/** Mã hóa như URLEncoder của Java, cài độc lập với code đang kiểm tra. */
const javaEncode = (s: string) =>
  encodeURIComponent(s)
    .replace(/%20/g, '+')
    .replace(/[!'()~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** Ký dữ liệu như VNPay: sắp theo tên, bỏ 2 trường chữ ký. */
function signed(params: Record<string, string>): Record<string, string> {
  const rest = Object.fromEntries(
    Object.entries(params).filter(([k]) => k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
  );
  const data = Object.keys(rest)
    .sort()
    .map((k) => `${javaEncode(k)}=${javaEncode(rest[k])}`)
    .join('&');
  const hash = createHmac('sha512', SECRET).update(data, 'utf8').digest('hex');
  return { ...rest, vnp_SecureHash: hash, vnp_SecureHashType: 'HmacSHA512' };
}

/** Dữ liệu VNPay gửi về sau khi khách thanh toán link `sent`. */
function callback(sent: Record<string, string>, responseCode: string, status: string) {
  return signed({
    vnp_Amount: sent.vnp_Amount,
    vnp_BankCode: 'NCB',
    vnp_OrderInfo: sent.vnp_OrderInfo,
    vnp_PayDate: '20261021120500',
    vnp_ResponseCode: responseCode,
    vnp_TmnCode: sent.vnp_TmnCode,
    vnp_TransactionNo: '14000001',
    vnp_TransactionStatus: status,
    vnp_TxnRef: sent.vnp_TxnRef,
  });
}

const queryOf = (url: string) => Object.fromEntries(new URL(url).searchParams);

async function paymentUrl(token: string, orderId: number): Promise<string> {
  const res = await api().post(`/api/orders/${orderId}/payment-url`).set(bearer(token)).expect(200);
  return res.body.paymentUrl;
}

const ipn = (params: Record<string, string>) =>
  api().get('/api/payments/vnpay/ipn').query(params).expect(200);
const returnPage = (params: Record<string, string>) =>
  api().get('/api/payments/vnpay/return').query(params).expect(200);

/** Khách có giỏ, đặt đơn ONLINE. */
async function onlineOrder(price: number, stock: number, quantity: number) {
  const shop = await customerWithCart({ price, stock, quantity });
  const res = await placeOrder(shop.customer.token, shop.addressId, { paymentMethod: 'ONLINE' });
  expect(res.status).toBe(201);
  return { ...shop, order: res.body as { id: number; total: number } };
}

beforeEach(() => {
  env.VNPAY_TMN_CODE = 'TESTCODE';
  env.VNPAY_HASH_SECRET = SECRET;
});
afterEach(() => {
  env.VNPAY_TMN_CODE = undefined;
  env.VNPAY_HASH_SECRET = undefined;
  setRefundOverride(null);
});

describe('thanh toán VNPay', () => {
  it('đơn ONLINE chỉ được ghi nhận thanh toán qua dữ liệu có chữ ký đúng, đúng 1 lần', async () => {
    const { customer, variantId, order } = await onlineOrder(200_000, 5, 2);
    const preview = await api().get('/api/orders/preview').set(bearer(customer.token)).expect(200);
    expect(preview.body.onlinePaymentAvailable).toBe(true);
    const detail = await api().get(`/api/orders/${order.id}`).set(bearer(customer.token));
    expect(detail.body).toMatchObject({ paymentMethod: 'ONLINE', paymentStatus: 'PENDING' });
    expect(detail.body.paymentDeadline).toBeTruthy();
    expect((await variantRepository.findById(variantId))!.stock).toBe(3);

    const url = await paymentUrl(customer.token, order.id);
    const sent = queryOf(url);
    expect(url.startsWith('https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html?')).toBe(true);
    expect(sent).toMatchObject({
      vnp_Amount: '43000000',
      vnp_TmnCode: 'TESTCODE',
      vnp_CurrCode: 'VND',
    });
    expect(sent.vnp_TxnRef).toMatch(new RegExp(`^${order.id}\\d{14}$`));
    // Chữ ký trên URL đúng như VNPay sẽ kiểm tra lại.
    expect(sent.vnp_SecureHash).toBe(signed(sent).vnp_SecureHash);

    // Khách bấm hủy ở trang VNPay: đơn vẫn chờ thanh toán, admin chưa xử lý được.
    const cancelled = await returnPage(callback(sent, '24', '02'));
    expect(cancelled.body).toMatchObject({ paid: false, orderId: order.id });
    const admin = await createAdmin();
    const adminView = await api().get(`/api/admin/orders/${order.id}`).set(bearer(admin.token));
    expect(adminView.body).toMatchObject({
      nextStatus: null,
      order: { paymentStatus: 'PENDING' },
    });
    await api()
      .put(`/api/admin/orders/${order.id}/status`)
      .set(bearer(admin.token))
      .send({ status: 'PROCESSING' })
      .expect(409);

    // Dữ liệu giả mạo hoặc sai lệch bị từ chối theo mã của VNPay.
    const success = callback(queryOf(await paymentUrl(customer.token, order.id)), '00', '00');
    const forged = { ...success, vnp_SecureHash: '00' + success.vnp_SecureHash.slice(2) };
    expect((await ipn(forged)).body.RspCode).toBe('97');
    expect((await ipn(signed({ ...success, vnp_Amount: '100' }))).body.RspCode).toBe('04');
    const unknown = signed({ ...success, vnp_TxnRef: '99999999' + '20261021120000' });
    expect((await ipn(unknown)).body.RspCode).toBe('01');

    expect((await ipn(success)).body).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect((await ipn(success)).body.RspCode).toBe('02');
    expect((await returnPage(success)).body.paid).toBe(true);
    const paid = await api().get(`/api/orders/${order.id}`).set(bearer(customer.token));
    expect(paid.body).toMatchObject({ paymentStatus: 'PAID', paymentDeadline: null });
    expect(paid.body.paidAt).toBeTruthy();
    expect((await OrderModel.findById(order.id).lean())!.paymentTransactionNo).toBe('14000001');
    await api().post(`/api/orders/${order.id}/payment-url`).set(bearer(customer.token)).expect(409);
    await api()
      .put(`/api/admin/orders/${order.id}/status`)
      .set(bearer(admin.token))
      .send({ status: 'PROCESSING' })
      .expect(200);
  });

  it('khách khác không lấy được link; chưa cấu hình VNPay thì không đặt ONLINE được', async () => {
    const { order } = await onlineOrder(100_000, 5, 1);
    const other = await customerWithCart();
    await api()
      .post(`/api/orders/${order.id}/payment-url`)
      .set(bearer(other.customer.token))
      .expect(404);
    env.VNPAY_TMN_CODE = undefined;
    const res = await placeOrder(other.customer.token, other.addressId, {
      paymentMethod: 'ONLINE',
    });
    expect(res.status).toBe(400);
    expect(res.body.detail).toBe('Cửa hàng chưa bật thanh toán online qua VNPay');
  });

  it('hủy đơn đã thanh toán tạo đúng 1 hoàn tiền, thử 3 lần rồi chờ admin xử lý tay', async () => {
    const { customer, variantId, order } = await onlineOrder(100_000, 5, 1);
    await ipn(callback(queryOf(await paymentUrl(customer.token, order.id)), '00', '00'));

    const cancelled = await api()
      .post(`/api/orders/${order.id}/cancel`)
      .set(bearer(customer.token))
      .expect(200);
    expect(cancelled.body).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'PAID',
      refund: { status: 'PROCESSING', amount: 130_000 },
    });
    await api().post(`/api/orders/${order.id}/cancel`).set(bearer(customer.token)).expect(200);
    expect((await variantRepository.findById(variantId))!.stock).toBe(5);

    const sentRefunds: string[] = [];
    setRefundOverride(async (r) => {
      sentRefunds.push(r.transactionDate);
      return { succeeded: false, failureReason: 'Lỗi giả lập' };
    });
    for (let i = 0; i < 3; i++) await refundService.processPending();
    expect(sentRefunds).toHaveLength(3);
    expect(sentRefunds[0]).toMatch(/^\d{14}$/);
    await refundService.processPending();
    expect(sentRefunds).toHaveLength(3);

    const admin = await createAdmin();
    const failed = await api()
      .get('/api/admin/orders')
      .query({ refundStatus: 'FAILED', keyword: String(order.id) })
      .set(bearer(admin.token))
      .expect(200);
    expect(failed.body.totalElements).toBe(1);
    expect(failed.body.content[0].refundStatus).toBe('FAILED');
    const done = await api()
      .put(`/api/admin/orders/${order.id}/refund/complete`)
      .set(bearer(admin.token))
      .expect(200);
    expect(done.body.order.refund.status).toBe('COMPLETED');
    await api()
      .put(`/api/admin/orders/${order.id}/refund/complete`)
      .set(bearer(admin.token))
      .expect(409);

    // Lần khác VNPay nhận hoàn tiền ngay.
    await api()
      .post('/api/cart/items')
      .set(bearer(customer.token))
      .send({ variantId, quantity: 1 })
      .expect(200);
    const second = await api()
      .get('/api/addresses')
      .set(bearer(customer.token))
      .then((r) => placeOrder(customer.token, r.body[0].id, { paymentMethod: 'ONLINE' }));
    await ipn(callback(queryOf(await paymentUrl(customer.token, second.body.id)), '00', '00'));
    await api()
      .put(`/api/admin/orders/${second.body.id}/status`)
      .set(bearer(admin.token))
      .send({ status: 'CANCELLED' })
      .expect(200);
    setRefundOverride(async () => ({ succeeded: true, failureReason: null }));
    await refundService.processPending();
    const refunded = await api().get(`/api/orders/${second.body.id}`).set(bearer(customer.token));
    expect(refunded.body.refund.status).toBe('COMPLETED');
    expect(refunded.body.refund.completedAt).toBeTruthy();
  });

  it('đơn chưa trả quá 30 phút tự hủy; trả tiền muộn thì ghi nhận và hoàn tiền', async () => {
    const { customer, variantId, addressId } = await customerWithCart({
      price: 100_000,
      stock: 5,
    });
    const fresh = (await placeOrder(customer.token, addressId, { paymentMethod: 'ONLINE' })).body;
    await api()
      .post('/api/cart/items')
      .set(bearer(customer.token))
      .send({ variantId, quantity: 2 })
      .expect(200);
    const expired = (await placeOrder(customer.token, addressId, { paymentMethod: 'ONLINE' })).body;
    const late = callback(queryOf(await paymentUrl(customer.token, expired.id)), '00', '00');
    await OrderModel.updateOne(
      { _id: expired.id },
      { $set: { createdAt: new Date(Date.now() - 31 * 60_000) } }
    );
    expect((await variantRepository.findById(variantId))!.stock).toBe(2);

    expect(await paymentService.cancelExpiredOnlineOrders()).toBe(1);
    const view = (id: number) => api().get(`/api/orders/${id}`).set(bearer(customer.token));
    expect((await view(expired.id)).body).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'FAILED',
      refund: null,
    });
    expect((await view(fresh.id)).body.status).toBe('PENDING');
    expect((await variantRepository.findById(variantId))!.stock).toBe(4);
    expect(await paymentService.cancelExpiredOnlineOrders()).toBe(0);
    await api()
      .post(`/api/orders/${expired.id}/payment-url`)
      .set(bearer(customer.token))
      .expect(409);

    // Khách trả tiền sau khi đơn đã tự hủy: ghi nhận và hoàn tiền (BR-28).
    const res = await returnPage(late);
    expect(res.body.paid).toBe(false);
    expect(res.body.message).toContain('hoàn');
    expect((await view(expired.id)).body).toMatchObject({
      paymentStatus: 'PAID',
      refund: { status: 'PROCESSING' },
    });

    // Khách tự hủy đơn chưa thanh toán: thanh toán chuyển FAILED, không hoàn tiền.
    const own = await api().post(`/api/orders/${fresh.id}/cancel`).set(bearer(customer.token));
    expect(own.body).toMatchObject({ paymentStatus: 'FAILED', refund: null });
    expect((await variantRepository.findById(variantId))!.stock).toBe(5);
  });
});
