import { createProduct } from './fixtures.js';
import { api, bearer, createCustomer } from './helpers.js';

/** Khách có 1 địa chỉ mặc định và 1 sản phẩm trong giỏ. */
export async function customerWithCart(
  opts: { price?: number; stock?: number; quantity?: number } = {}
) {
  const customer = await createCustomer();
  const product = await createProduct({ price: opts.price ?? 100_000, stock: opts.stock ?? 10 });
  const variantId = product.variants[0].id;
  await api()
    .post('/api/cart/items')
    .set(bearer(customer.token))
    .send({ variantId, quantity: opts.quantity ?? 1 })
    .expect(200);
  const address = await api()
    .post('/api/addresses')
    .set(bearer(customer.token))
    .send({
      recipientName: 'Nguyễn Văn A',
      phone: '0901234567',
      addressDetail: '1 Võ Văn Ngân, Thủ Đức',
      isDefault: false,
    })
    .expect(201);
  return { customer, product, variantId, addressId: address.body.id as number };
}

let keySeq = 0;
/** Đặt đơn COD/ONLINE với tổng lấy từ bước xem trước. */
export async function placeOrder(
  token: string,
  addressId: number,
  extra: { paymentMethod?: 'COD' | 'ONLINE'; voucherCode?: string } = {}
) {
  const preview = await api()
    .get('/api/orders/preview')
    .query(extra.voucherCode ? { voucherCode: extra.voucherCode } : {})
    .set(bearer(token))
    .expect(200);
  return api()
    .post('/api/orders')
    .set(bearer(token))
    .send({
      idempotencyKey: `key-${Date.now()}-${++keySeq}`,
      paymentMethod: extra.paymentMethod ?? 'COD',
      addressId,
      expectedTotal: preview.body.total,
      voucherCode: extra.voucherCode,
    });
}
