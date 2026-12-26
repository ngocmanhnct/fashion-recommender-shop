import { expect, test } from '@playwright/test';
import {
  callApi,
  createCustomer,
  fillLoginForm,
  findSimpleProduct,
  hideSurveyNotice,
} from './helpers';

test.describe('Danh sách yêu thích', () => {
  test.beforeEach(({ page }) => hideSurveyNotice(page));

  test('khách bấm yêu thích trước khi đăng nhập, đăng nhập xong được lưu, rồi bỏ', async ({
    page,
    request,
  }) => {
    const product = await findSimpleProduct(request);
    const customer = await createCustomer(request);

    await page.goto(`/products/${product.id}`);
    await page.getByRole('button', { name: 'Yêu thích', exact: true }).click();
    await expect(page).toHaveURL('/login');
    await fillLoginForm(page, customer.email, customer.password);

    // Quay lại đúng sản phẩm và món vừa bấm được lưu luôn, không phải bấm lại.
    await expect(page).toHaveURL(`/products/${product.id}`);
    await expect(page.getByRole('button', { name: 'Đã yêu thích' })).toBeVisible();

    await page.goto('/wishlist');
    const remove = page.getByRole('button', {
      name: `Bỏ ${product.name} khỏi danh sách yêu thích`,
    });
    await remove.click();
    await expect(remove).toHaveCount(0);
    await expect(page.getByText('Bạn chưa lưu sản phẩm nào.')).toBeVisible();

    const ids = await callApi(request, 'GET', '/api/wishlist/ids', { token: customer.token });
    expect(ids).toEqual([]);
  });
});
