import { expect, test } from '@playwright/test';
import { callApi, createCustomer, hideSurveyNotice, login } from './helpers';

// Câu trả lời theo nội dung câu hỏi: cây khảo sát rẽ nhánh nên test đi theo câu đang hiện, không
// đoán trước thứ tự. Nhánh quần áo nữ đi qua 2 câu chi tiết (loại đồ, độ ôm) thêm ở migration V17.
const ANSWERS = {
  'Hôm nay bạn ghé shop để…': 'Tìm đồ nữ cho bản thân',
  'Bạn cần đồ cho dịp nào?': 'Đi làm',
  'Bạn đang cần món gì?': 'Quần áo',
  'Bạn cần loại quần áo nào?': 'Áo sơ mi',
  'Bạn thích quần áo mặc thế nào?': 'Vừa vặn, dễ mặc',
  'Gu ăn mặc của bạn gần với kiểu nào nhất?': 'Thanh lịch, công sở',
  'Khi chọn mua, điều gì quan trọng nhất với bạn?': 'Giá hợp lý',
  'Bạn thường chi bao nhiêu cho một món?': 'Từ 200.000đ đến 500.000đ',
  'Gặp món ưng ý nhưng hơi quá ngân sách thì bạn…': 'Tìm món tương tự rẻ hơn',
};

/** Trả lời lần lượt từng câu tới khi hiện kết quả, trả về các câu đã gặp theo thứ tự. */
async function answerAll(page) {
  const asked = [];
  const question = page.locator('.survey-question');
  const done = page.getByText('Kết quả khảo sát');
  while (asked.length < 15) {
    const content = (await question.textContent()).trim();
    expect(ANSWERS, `câu hỏi lạ: ${content}`).toHaveProperty([content]);
    asked.push(content);
    await page.getByRole('button', { name: ANSWERS[content] }).click();
    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(done.or(question.filter({ hasNotText: content }))).toBeVisible();
    if (await done.isVisible()) return asked;
  }
  throw new Error('Khảo sát quá dài');
}

test.describe('Khảo sát sở thích', () => {
  test.beforeEach(({ page }) => hideSurveyNotice(page));

  test('khách chọn áo sơ mi nữ thì được gợi ý đúng loại, kết quả lưu vào tài khoản', async ({
    page,
    request,
  }) => {
    const customer = await createCustomer(request);
    await login(page, customer);
    await page.goto('/survey');

    const asked = await answerAll(page);
    expect(asked).toContain('Bạn cần loại quần áo nào?');
    expect(asked).toContain('Bạn thích quần áo mặc thế nào?');

    const cards = page.locator('.survey-result .product-card');
    await expect(cards.first()).toBeVisible();
    const links = await cards.evaluateAll((all) => all.map((a) => a.getAttribute('href')));
    // Khách nói rõ loại đồ: mọi món gợi ý là áo sơ mi, không lẫn đồ nam.
    for (const href of links) {
      const product = await callApi(request, 'GET', `/api${href}`);
      expect(product.category.name).toMatch(/sơ mi/i);
      expect(product.category.name).not.toMatch(/nam/i);
    }

    // Lưu vào tài khoản: trang chủ hiện khối gợi ý, máy khác đăng nhập cũng thấy.
    const saved = await callApi(request, 'GET', '/api/survey/me', { token: customer.token });
    expect(saved.status).toBe('COMPLETED');
    await page.getByRole('link', { name: 'Về trang chủ' }).click();
    await expect(page.getByRole('heading', { name: 'Gợi ý cho bạn' })).toBeVisible();
  });
});
