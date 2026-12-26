import { expect, test } from '@playwright/test';
import { createCustomer, fillLoginForm, hideSurveyNotice, newPassword } from './helpers';

// Hộp thư thử Mailpit (docker-compose.e2e.yml): backend gửi email qua SMTP thật tới đây, test đọc
// lại bằng API của Mailpit. Chạy trên máy không có Mailpit thì bỏ qua, trên CI thiếu là đỏ.
const MAIL_URL = process.env.E2E_MAIL_URL ?? (process.env.CI ? 'http://localhost:8025' : null);

/** Chờ email gửi tới địa chỉ này, trả về liên kết đặt lại mật khẩu trong nội dung. */
async function resetLinkFor(request, email) {
  let link = null;
  await expect
    .poll(
      async () => {
        const query = encodeURIComponent(`to:"${email}"`);
        const found = await (await request.get(`${MAIL_URL}/api/v1/search?query=${query}`)).json();
        if (found.messages.length === 0) return null;
        const mail = await request.get(`${MAIL_URL}/api/v1/message/${found.messages[0].ID}`);
        link = (await mail.json()).Text.match(/https?:\/\/\S+\/reset-password\?token=\S+/)?.[0];
        return link;
      },
      { message: `chưa có email tới ${email}`, timeout: 15_000 }
    )
    .toBeTruthy();
  return new URL(link);
}

test.describe('Quên mật khẩu', () => {
  test.skip(!MAIL_URL, 'Cần E2E_MAIL_URL (chạy cụm kèm docker-compose.e2e.yml)');
  test.beforeEach(({ page }) => hideSurveyNotice(page));

  test('khách nhận liên kết qua email, đặt mật khẩu mới, liên kết chỉ dùng 1 lần', async ({
    page,
    request,
  }) => {
    const customer = await createCustomer(request);
    const password = newPassword();

    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(customer.email);
    await page.getByRole('button', { name: 'Gửi liên kết' }).click();
    await expect(page.getByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeVisible();

    const link = await resetLinkFor(request, customer.email);
    const resetPath = `${link.pathname}${link.search}`;
    await page.goto(resetPath);
    await page.getByLabel('Mật khẩu mới (8 ký tự trở lên, có chữ và số)').fill(password);
    await page.getByLabel('Nhập lại mật khẩu mới').fill(password);
    await page.getByRole('button', { name: 'Đặt mật khẩu mới' }).click();
    await expect(page.getByText('Đã đặt mật khẩu mới.')).toBeVisible();

    // Mật khẩu cũ hết dùng được, mật khẩu mới đăng nhập được.
    await fillLoginForm(page, customer.email, customer.password);
    await expect(page.getByText('Email hoặc mật khẩu không đúng')).toBeVisible();
    await fillLoginForm(page, customer.email, password);
    await expect(page.getByText(`Xin chào, ${customer.fullName}`)).toBeVisible();

    // Mở lại liên kết đã dùng thì bị từ chối (BR-47).
    await page.goto(resetPath);
    const again = newPassword();
    await page.getByLabel('Mật khẩu mới (8 ký tự trở lên, có chữ và số)').fill(again);
    await page.getByLabel('Nhập lại mật khẩu mới').fill(again);
    await page.getByRole('button', { name: 'Đặt mật khẩu mới' }).click();
    await expect(page.getByRole('link', { name: 'Xin liên kết mới' })).toBeVisible();
  });
});
