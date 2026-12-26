import { expect, test } from '@playwright/test';
import {
  ADMIN,
  adminToken,
  callApi,
  createCustomer,
  fillLoginForm,
  findSimpleProduct,
  hideSurveyNotice,
  login,
} from './helpers';

const DISCOUNT = 7000;

/** Số lượt đã dùng của mã, đọc qua API quản trị. */
async function usedCount(request, token, code) {
  const page = await callApi(request, 'GET', `/api/admin/vouchers?keyword=${code}`, { token });
  return page.content[0].usedCount;
}

test.describe('Mã giảm giá', () => {
  test.skip(
    !process.env.CI && (!ADMIN.email || !ADMIN.password),
    'Cần E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD (hoặc ADMIN_EMAIL, ADMIN_PASSWORD) như .env'
  );
  test.beforeEach(({ page }) => hideSurveyNotice(page));

  test('admin tạo mã, khách dùng khi thanh toán, hủy đơn thì trả lại lượt', async ({
    page,
    request,
    browser,
  }) => {
    const code = `E2E-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    // Admin tạo mã giảm số tiền cố định trên trang quản trị.
    await page.goto('/login');
    await fillLoginForm(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto('/admin/vouchers');
    await page.getByRole('button', { name: 'Tạo mã mới' }).click();
    await page.getByLabel('Mã', { exact: true }).fill(code);
    await page.getByLabel('Hình thức giảm').selectOption('FIXED');
    await page.getByLabel('Số tiền giảm (đ)').fill(String(DISCOUNT));
    await page.getByRole('button', { name: 'Tạo mã', exact: true }).click();
    await expect(page.getByRole('cell', { name: code })).toBeVisible();

    // Khách ở trình duyệt khác thêm hàng qua API rồi nhập mã ở trang thanh toán.
    const product = await findSimpleProduct(request);
    const customer = await createCustomer(request);
    const { token } = customer;
    await callApi(request, 'POST', '/api/cart/items', {
      token,
      data: { variantId: product.variantId, quantity: 1 },
    });
    await callApi(request, 'POST', '/api/addresses', {
      token,
      data: {
        recipientName: customer.fullName,
        phone: '0901234567',
        addressDetail: '1 Võ Văn Ngân, Thủ Đức, TP.HCM',
        isDefault: true,
      },
    });
    const before = await callApi(request, 'GET', '/api/orders/preview', { token });

    const context = await browser.newContext();
    const shop = await context.newPage();
    await hideSurveyNotice(shop);
    await login(shop, customer);
    await shop.goto('/checkout');
    await shop.getByLabel('Mã giảm giá').fill('KHONGCO-E2E');
    await shop.getByRole('button', { name: 'Áp dụng' }).click();
    await expect(shop.locator('.voucher-box').getByRole('alert')).toBeVisible();

    await shop.getByLabel('Mã giảm giá').fill(code.toLowerCase());
    await shop.getByRole('button', { name: 'Áp dụng' }).click();
    await expect(shop.getByText(`Đã áp dụng mã ${code}`)).toBeVisible();
    await shop.getByRole('button', { name: 'Đặt hàng', exact: true }).click();
    await expect(shop).toHaveURL(/\/orders\/\d+$/);

    const orderId = Number(shop.url().split('/').pop());
    const order = await callApi(request, 'GET', `/api/orders/${orderId}`, { token });
    expect(order.total).toBe(before.total - DISCOUNT);
    const admin = await adminToken(request);
    expect(await usedCount(request, admin, code)).toBe(1);

    // Hủy đơn trên giao diện: lượt dùng mã được trả lại (BR-33).
    shop.once('dialog', (dialog) => dialog.accept());
    await shop.getByRole('button', { name: 'Hủy đơn hàng' }).click();
    await expect(shop.locator('.order-card-head .status')).toHaveText('Đã hủy');
    expect(await usedCount(request, admin, code)).toBe(0);
    await context.close();
  });
});
