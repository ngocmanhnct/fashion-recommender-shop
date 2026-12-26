import { expect, test } from '@playwright/test';
import {
  ADMIN,
  callApi,
  createCustomer,
  deliverOrder,
  findSimpleProduct,
  hideSurveyNotice,
  login,
  placeCodOrder,
} from './helpers';

test.describe('Đánh giá sản phẩm', () => {
  test.skip(
    !process.env.CI && (!ADMIN.email || !ADMIN.password),
    'Cần E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD (hoặc ADMIN_EMAIL, ADMIN_PASSWORD) như .env'
  );
  test.beforeEach(({ page }) => hideSurveyNotice(page));

  test('đơn đã giao thì khách đánh giá được ngay trong đơn, đánh giá hiện ở trang sản phẩm', async ({
    page,
    request,
  }) => {
    const product = await findSimpleProduct(request);
    // Trang sản phẩm chỉ hiện chữ cuối của họ tên (không lộ họ tên đầy đủ): dùng tên riêng mỗi lần.
    const shortName = `e2e${crypto.randomUUID().slice(0, 8)}`;
    const customer = await createCustomer(request, `Khách ${shortName}`);
    const order = await placeCodOrder(request, customer, product);
    await login(page, customer);

    // Đơn chưa giao: chưa được đánh giá (BR-17).
    await page.goto(`/products/${product.id}`);
    await expect(
      page.getByText('Bạn có thể đánh giá sau khi nhận được sản phẩm này.')
    ).toBeVisible();

    await deliverOrder(request, order.id);
    await page.goto(`/orders/${order.id}`);
    await page.getByRole('button', { name: 'Đánh giá ngay' }).click();
    // Ô chọn sao ẩn dưới biểu tượng sao nên bấm vào nhãn chứa nó.
    await page.locator('.review-rating label').nth(3).click();
    await page.getByLabel('Nhận xét (không bắt buộc)').fill('Đúng mô tả, giao nhanh.');
    await page.getByRole('button', { name: 'Gửi đánh giá' }).click();
    await expect(page.getByText('Đã lưu đánh giá của bạn.')).toBeVisible();

    await page.goto(`/products/${product.id}`);
    const item = page.locator('.review-item', { hasText: shortName });
    await expect(item).toContainText('Đúng mô tả, giao nhanh.');
    await expect(item.getByLabel('4 trên 5 sao')).toBeVisible();

    const mine = await callApi(request, 'GET', `/api/products/${product.id}/reviews/me`, {
      token: customer.token,
    });
    expect(mine.review.rating).toBe(4);
  });
});
