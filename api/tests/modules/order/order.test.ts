import { describe, expect, it } from 'vitest';
import { setNow } from '../../../src/core/time/clock.js';
import { variantRepository } from '../../../src/modules/catalog/catalog.repository.js';
import { createProduct } from '../../fixtures.js';
import { api, bearer, createAdmin, createCustomer } from '../../helpers.js';
import { customerWithCart, placeOrder } from '../../shop.js';

describe('giỏ hàng', () => {
  it('giỏ khách chưa đăng nhập, thêm, gộp sau đăng nhập, giảm theo tồn kho', async () => {
    const p = await createProduct({ stock: 3 });
    const variantId = p.variants[0].id;
    const preview = await api()
      .post('/api/cart/preview')
      .send({ items: [{ variantId, quantity: 5 }] })
      .expect(200);
    expect(preview.body.items[0].quantity).toBe(3);
    expect(preview.body.notices.length).toBe(1);

    const c = await createCustomer();
    await api().get('/api/cart').expect(401);
    const merged = await api()
      .post('/api/cart/merge')
      .set(bearer(c.token))
      .send({ items: [{ variantId, quantity: 2 }] })
      .expect(200);
    expect(merged.body.items[0].quantity).toBe(2);
    const updated = await api()
      .put(`/api/cart/items/${variantId}`)
      .set(bearer(c.token))
      .send({ quantity: 1 })
      .expect(200);
    expect(updated.body.subtotal).toBe(100_000);
    await api().delete(`/api/cart/items/${variantId}`).set(bearer(c.token)).expect(200);
  });

  it('biến thể đã trong giỏ thì admin không xóa được', async () => {
    const { token } = await createAdmin();
    const p = await createProduct({
      variants: [
        { option1Value: 'Đen', price: 100_000, stock: 5 },
        { option1Value: 'Trắng', price: 100_000, stock: 5 },
      ],
    });
    const c = await createCustomer();
    await api()
      .post('/api/cart/items')
      .set(bearer(c.token))
      .send({ variantId: p.variants[0].id, quantity: 1 })
      .expect(200);
    await api()
      .delete(`/api/admin/products/${p.id}/variants/${p.variants[0].id}`)
      .set(bearer(token))
      .expect(409);
  });
});

describe('sổ địa chỉ', () => {
  it('địa chỉ đầu là mặc định, đổi mặc định, xóa mặc định thì địa chỉ khác thành mặc định', async () => {
    const c = await createCustomer();
    const body = (isDefault: boolean) => ({
      recipientName: '  Trần   Thị B ',
      phone: '0912345678',
      addressDetail: 'Quận 1',
      isDefault,
    });
    const a = await api().post('/api/addresses').set(bearer(c.token)).send(body(false)).expect(201);
    expect(a.body).toMatchObject({ isDefault: true, recipientName: 'Trần Thị B' });
    const b = await api().post('/api/addresses').set(bearer(c.token)).send(body(true)).expect(201);
    let list = await api().get('/api/addresses').set(bearer(c.token)).expect(200);
    expect(list.body.map((x: { id: number }) => x.id)).toEqual([b.body.id, a.body.id]);
    expect(list.body[1].isDefault).toBe(false);
    await api().delete(`/api/addresses/${b.body.id}`).set(bearer(c.token)).expect(204);
    list = await api().get('/api/addresses').set(bearer(c.token)).expect(200);
    expect(list.body).toEqual([expect.objectContaining({ id: a.body.id, isDefault: true })]);
    const bad = await api()
      .post('/api/addresses')
      .set(bearer(c.token))
      .send({ ...body(false), phone: '123' })
      .expect(400);
    expect(bad.body.errors.phone).toBe('Số điện thoại gồm 10 hoặc 11 chữ số và bắt đầu bằng 0');
  });
});

describe('đặt hàng', () => {
  it('đặt COD: trừ kho, xóa giỏ, phí ship, lặp idempotencyKey trả đơn cũ', async () => {
    const { customer, variantId, addressId } = await customerWithCart({ quantity: 2 });
    const preview = await api().get('/api/orders/preview').set(bearer(customer.token)).expect(200);
    expect(preview.body).toMatchObject({ subtotal: 200_000, shippingFee: 30_000, total: 230_000 });
    const body = {
      idempotencyKey: 'abcdefgh-1',
      paymentMethod: 'COD',
      addressId,
      expectedTotal: 230_000,
    };
    const placed = await api()
      .post('/api/orders')
      .set(bearer(customer.token))
      .send(body)
      .expect(201);
    expect(placed.body).toMatchObject({
      status: 'PENDING',
      total: 230_000,
      recipientName: 'Nguyễn Văn A',
      cancellable: true,
    });
    const again = await api()
      .post('/api/orders')
      .set(bearer(customer.token))
      .send(body)
      .expect(200);
    expect(again.body.id).toBe(placed.body.id);
    expect((await variantRepository.findById(variantId))!.stock).toBe(8);
    const cart = await api().get('/api/cart').set(bearer(customer.token)).expect(200);
    expect(cart.body.items).toEqual([]);
    const other = await createCustomer();
    await api().post('/api/orders').set(bearer(other.token)).send(body).expect(409);

    const list = await api().get('/api/orders').set(bearer(customer.token)).expect(200);
    expect(list.body.content[0]).toMatchObject({ id: placed.body.id, totalQuantity: 2 });
    const product = await api().get(`/api/products/${placed.body.items[0].productId}`).expect(200);
    expect(product.body.soldCount).toBe(2);
  });

  it('tổng đã xem khác tổng hiện tại thì 409; giỏ trống thì 409', async () => {
    const { customer, addressId } = await customerWithCart();
    const res = await api()
      .post('/api/orders')
      .set(bearer(customer.token))
      .send({ idempotencyKey: 'abcdefgh-2', paymentMethod: 'COD', addressId, expectedTotal: 1 })
      .expect(409);
    expect(res.body.detail).toContain('tổng thanh toán mới là 130.000đ');
    await placeOrder(customer.token, addressId).then((r) => expect(r.status).toBe(201));
    const empty = await placeOrder(customer.token, addressId);
    expect(empty.status).toBe(409);
  });

  it('không bán vượt kho khi 2 khách đặt cùng lúc biến thể cuối cùng', async () => {
    const product = await createProduct({ stock: 1 });
    const variantId = product.variants[0].id;
    const buyers = await Promise.all(
      [0, 1].map(async () => {
        const c = await createCustomer();
        await api()
          .post('/api/cart/items')
          .set(bearer(c.token))
          .send({ variantId, quantity: 1 })
          .expect(200);
        const a = await api()
          .post('/api/addresses')
          .set(bearer(c.token))
          .send({ recipientName: 'A', phone: '0901234567', addressDetail: 'X', isDefault: true });
        return { token: c.token, addressId: a.body.id as number };
      })
    );
    const results = await Promise.all(buyers.map((b) => placeOrder(b.token, b.addressId)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await variantRepository.findById(variantId))!.stock).toBe(0);
  });

  it('khách hủy đơn thì hoàn kho; admin chuyển trạng thái lần lượt', async () => {
    const { customer, variantId, addressId } = await customerWithCart();
    const order = (await placeOrder(customer.token, addressId)).body;
    const cancelled = await api()
      .post(`/api/orders/${order.id}/cancel`)
      .set(bearer(customer.token))
      .expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect((await variantRepository.findById(variantId))!.stock).toBe(10);

    await api()
      .post('/api/cart/items')
      .set(bearer(customer.token))
      .send({ variantId, quantity: 1 })
      .expect(200);
    const second = (await placeOrder(customer.token, addressId)).body;
    const admin = await createAdmin();
    const to = (status: string) =>
      api().put(`/api/admin/orders/${second.id}/status`).set(bearer(admin.token)).send({ status });
    expect((await to('SHIPPING')).status).toBe(409);
    for (const s of ['PROCESSING', 'SHIPPING']) expect((await to(s)).status).toBe(200);
    await api().post(`/api/orders/${second.id}/cancel`).set(bearer(customer.token)).expect(409);
    const delivered = await to('DELIVERED');
    expect(delivered.body).toMatchObject({ nextStatus: null, adminCancellable: false });
    expect((await to('CANCELLED')).status).toBe(409);

    const list = await api()
      .get('/api/admin/orders')
      .query({ keyword: customer.email.slice(0, 8), status: 'DELIVERED' })
      .set(bearer(admin.token))
      .expect(200);
    expect(list.body.content.map((o: { id: number }) => o.id)).toEqual([second.id]);
  });
});

describe('mã giảm giá', () => {
  const voucher = (over: Record<string, unknown> = {}) => ({
    code: 'giam10',
    discountType: 'PERCENT',
    discountValue: 10,
    maxDiscountAmount: 50_000,
    validFrom: '2026-01-01T00:00:00',
    validUntil: '2030-01-01T00:00:00',
    usageLimitTotal: 1,
    usageLimitPerAccount: 1,
    ...over,
  });

  it('admin tạo mã, khách áp mã, hết lượt thì báo lỗi, hủy đơn trả lượt', async () => {
    const admin = await createAdmin();
    const created = await api()
      .post('/api/admin/vouchers')
      .set(bearer(admin.token))
      .send(voucher())
      .expect(201);
    expect(created.body).toMatchObject({ code: 'GIAM10', status: 'ACTIVE', remaining: 1 });
    await api().post('/api/admin/vouchers').set(bearer(admin.token)).send(voucher()).expect(409);
    const bad = await api()
      .post('/api/admin/vouchers')
      .set(bearer(admin.token))
      .send(voucher({ code: 'X12', discountValue: 120 }))
      .expect(400);
    expect(bad.body.detail).toBe('Giảm theo phần trăm chỉ từ 1 đến 100%');

    const { customer, addressId } = await customerWithCart({ price: 200_000 });
    const preview = await api()
      .get('/api/orders/preview')
      .query({ voucherCode: 'giam10' })
      .set(bearer(customer.token))
      .expect(200);
    expect(preview.body).toMatchObject({ discount: 20_000, total: 210_000, voucherCode: 'GIAM10' });
    const order = await placeOrder(customer.token, addressId, { voucherCode: 'giam10' });
    expect(order.status).toBe(201);

    const second = await customerWithCart();
    const noUses = await api()
      .get('/api/orders/preview')
      .query({ voucherCode: 'GIAM10' })
      .set(bearer(second.customer.token))
      .expect(200);
    expect(noUses.body.voucherError).toBe('Mã giảm giá đã hết lượt dùng');

    await api().post(`/api/orders/${order.body.id}/cancel`).set(bearer(customer.token)).expect(200);
    const list = await api().get('/api/admin/vouchers').set(bearer(admin.token)).expect(200);
    expect(list.body.content[0]).toMatchObject({ usedCount: 0, remaining: 1 });
  });

  it('mã chưa tới hạn báo giờ Việt Nam', async () => {
    const admin = await createAdmin();
    setNow(() => new Date('2026-06-01T00:00:00Z'));
    await api()
      .post('/api/admin/vouchers')
      .set(bearer(admin.token))
      .send(voucher({ code: 'SAP', validFrom: '2026-07-01T08:30:00' }))
      .expect(201);
    const { customer } = await customerWithCart();
    const res = await api()
      .get('/api/orders/preview')
      .query({ voucherCode: 'sap' })
      .set(bearer(customer.token))
      .expect(200);
    expect(res.body.voucherError).toBe('Mã giảm giá áp dụng từ 08:30 01/07/2026');
  });
});
