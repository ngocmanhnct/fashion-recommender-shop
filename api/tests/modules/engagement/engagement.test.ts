import { describe, expect, it } from 'vitest';
import { setMlOverride } from '../../../src/clients/ml-service.client.js';
import { ProductEventLogModel } from '../../../src/modules/activity/activity.model.js';
import { productService } from '../../../src/modules/catalog/product.service.js';
import { taxonomyService } from '../../../src/modules/catalog/taxonomy.service.js';
import { RecomputeRequestModel } from '../../../src/modules/recompute/recompute.model.js';
import { RecommendationModel } from '../../../src/modules/recommendation/recommendation.model.js';
import {
  SurveyQuestionModel,
  SurveyResultModel,
} from '../../../src/modules/survey/survey.model.js';
import { seedSurveyTree } from '../../../src/modules/survey/survey-seed.js';
import { createProduct } from '../../fixtures.js';
import { api, bearer, createAdmin, createCustomer } from '../../helpers.js';
import { customerWithCart, placeOrder } from '../../shop.js';

/** Khách đã nhận 1 đơn có sản phẩm (Đã giao). */
async function deliveredOrder() {
  const shop = await customerWithCart();
  const order = (await placeOrder(shop.customer.token, shop.addressId)).body;
  const admin = await createAdmin();
  for (const status of ['PROCESSING', 'SHIPPING', 'DELIVERED']) {
    await api()
      .put(`/api/admin/orders/${order.id}/status`)
      .set(bearer(admin.token))
      .send({ status })
      .expect(200);
  }
  return { ...shop, order, admin };
}

describe('đánh giá sản phẩm', () => {
  it('chỉ khách đã nhận hàng đánh giá được, gửi lại là sửa, điểm trung bình cập nhật', async () => {
    const { customer, product } = await deliveredOrder();
    const pending = await api().get('/api/reviews/pending').set(bearer(customer.token)).expect(200);
    expect(pending.body).toMatchObject({ total: 1, items: [{ productId: product.id }] });

    const mine = await api()
      .get(`/api/products/${product.id}/reviews/me`)
      .set(bearer(customer.token))
      .expect(200);
    expect(mine.body).toEqual({ canReview: true, review: null });
    const created = await api()
      .put(`/api/products/${product.id}/reviews/me`)
      .set(bearer(customer.token))
      .send({ rating: 4, comment: '  Đẹp, êm chân ' })
      .expect(200);
    expect(created.body).toMatchObject({ rating: 4, comment: 'Đẹp, êm chân' });
    await api()
      .put(`/api/products/${product.id}/reviews/me`)
      .set(bearer(customer.token))
      .send({ rating: 5, comment: '' })
      .expect(200);
    const after = await api().get('/api/reviews/pending').set(bearer(customer.token));
    expect(after.body).toEqual({ total: 0, items: [] });

    const other = await createCustomer({ fullName: 'Trần Thị Lan' });
    await api()
      .put(`/api/products/${product.id}/reviews/me`)
      .set(bearer(other.token))
      .send({ rating: 1 })
      .expect(409);
    const bad = await api()
      .put(`/api/products/${product.id}/reviews/me`)
      .set(bearer(customer.token))
      .send({ rating: 6 })
      .expect(400);
    expect(bad.body.errors.rating).toBe('Số sao từ 1 đến 5');

    const list = await api().get(`/api/products/${product.id}/reviews`).expect(200);
    expect(list.body).toMatchObject({
      ratingAverage: 5,
      reviewCount: 1,
      starCounts: [0, 0, 0, 0, 1],
      reviews: { totalElements: 1, content: [{ rating: 5, comment: null }] },
    });
    const card = await api().get(`/api/products/${product.id}`).expect(200);
    expect(card.body).toMatchObject({ ratingAverage: 5, reviewCount: 1 });
    await api().get(`/api/products/${product.id}/reviews?size=21`).expect(400);
  });
});

describe('danh sách yêu thích', () => {
  it('thêm, bỏ, ẩn sản phẩm ngừng bán, yêu cầu tính lại gợi ý', async () => {
    const c = await createCustomer();
    const a = await createProduct();
    const b = await createProduct();
    await api().put(`/api/wishlist/${a.id}`).set(bearer(c.token)).expect(200);
    const ids = await api().put(`/api/wishlist/${b.id}`).set(bearer(c.token)).expect(200);
    expect(ids.body).toEqual([a.id, b.id]);
    await api().put(`/api/wishlist/${b.id}`).set(bearer(c.token)).expect(200);
    await api().put('/api/wishlist/999999').set(bearer(c.token)).expect(404);
    expect(await RecomputeRequestModel.countDocuments({ accountId: c.id })).toBe(1);

    await productService.delete(a.id);
    const list = await api().get('/api/wishlist').set(bearer(c.token)).expect(200);
    expect(list.body.map((i: { product: { id: number } }) => i.product.id)).toEqual([b.id]);
    expect(list.body[0].addedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    const removed = await api().delete(`/api/wishlist/${b.id}`).set(bearer(c.token)).expect(200);
    expect(removed.body).toEqual([]);
    const admin = await createAdmin();
    await api().get('/api/wishlist').set(bearer(admin.token)).expect(403);
  });
});

describe('gợi ý trang chủ', () => {
  it('chưa có danh sách thì bán chạy; có danh sách của ml-service thì theo khảo sát/hành vi', async () => {
    const c = await createCustomer();
    const category = await taxonomyService.createCategory('Giày thể thao nam');
    const products = [];
    for (let i = 0; i < 3; i++) products.push(await createProduct());
    const viewed = [];
    for (let i = 0; i < 5; i++) viewed.push(await createProduct({ categoryId: category.id }));
    const popular = await api().get('/api/recommendations/me').set(bearer(c.token)).expect(200);
    expect(popular.body).toMatchObject({
      source: 'POPULAR',
      updatedSecondsAgo: null,
      recent: null,
    });
    expect(popular.body.products).toHaveLength(8);

    await RecommendationModel.insertMany(
      products.slice(0, 3).map((p, i) => ({
        _id: `${c.id}:${i}`,
        accountId: c.id,
        productId: p.id,
        rankPosition: i + 1,
        score: 1 - i / 10,
        reason: 'Hợp với sở thích bạn chọn trong khảo sát',
        generatedAt: new Date(Date.now() - 90_000),
      }))
    );
    const survey = await api().get('/api/recommendations/me').set(bearer(c.token)).expect(200);
    expect(survey.body.source).toBe('SURVEY');
    expect(survey.body.products.map((p: { product: { id: number } }) => p.product.id)).toEqual(
      products.slice(0, 3).map((p) => p.id)
    );
    expect(survey.body.updatedSecondsAgo).toBeGreaterThanOrEqual(89);

    // Xem 5 sản phẩm khác nhau: đủ dữ liệu hành vi (BR-19), hàng "vừa xem" xuất hiện.
    for (const p of viewed) {
      await api().post(`/api/products/${p.id}/views`).set(bearer(c.token)).expect(204);
    }
    const behaviour = await api().get('/api/recommendations/me').set(bearer(c.token)).expect(200);
    expect(behaviour.body.source).toBe('BEHAVIOR');
    expect(behaviour.body.updating).toBe(true);
    expect(behaviour.body.recent).toMatchObject({ kind: 'VIEW', product: { id: viewed[4].id } });
    expect(behaviour.body.products).toHaveLength(3);
    const inRecent = behaviour.body.recent.products.map(
      (p: { product: { id: number } }) => p.product.id
    );
    expect(inRecent).not.toContain(viewed[4].id);
    // Món đã có ở hàng "vừa xem" không lặp ở danh sách chính.
    for (const p of behaviour.body.products) expect(inRecent).not.toContain(p.product.id);
  });

  it('ghi lượt hiện, lượt bấm; admin xem tỷ lệ bấm theo vị trí và nguồn', async () => {
    const p = await createProduct();
    const c = await createCustomer();
    const admin = await createAdmin();
    const send = (type: string, token?: string) => {
      const req = api().post('/api/recommendations/events');
      if (token) req.set(bearer(token));
      return req.send({
        type,
        placement: 'HOME',
        items: [
          { productId: p.id, source: 'SURVEY', rank: 1 },
          { productId: 999999, source: 'SURVEY', rank: 2 },
        ],
      });
    };
    await send('SHOWN').expect(204);
    await send('SHOWN', c.token).expect(204);
    await send('CLICKED', c.token).expect(204);
    await send('CLICKED', admin.token).expect(204);
    expect(await ProductEventLogModel.countDocuments()).toBe(3);
    const bad = await api()
      .post('/api/recommendations/events')
      .send({ type: 'SHOWN', placement: 'X', items: [] })
      .expect(400);
    expect(bad.body.errors.placement).toContain('Vị trí gợi ý là HOME');

    const ctr = await api()
      .get('/api/admin/recommendations/ctr')
      .set(bearer(admin.token))
      .expect(200);
    expect(ctr.body.total).toMatchObject({ shown: 2, clicked: 1, ctr: 50 });
    expect(ctr.body.rows).toEqual([
      { placement: 'HOME', source: 'SURVEY', shown: 2, clicked: 1, ctr: 50 },
    ]);
    await api()
      .get('/api/admin/recommendations/ctr?from=2026-02-30')
      .set(bearer(admin.token))
      .expect(400);
    await api()
      .get('/api/admin/recommendations/ctr?from=2026-03-02&to=2026-03-01')
      .set(bearer(admin.token))
      .expect(400);
  });
});

describe('khảo sát lần đầu', () => {
  const ans = (questionCode: string, ...optionCodes: string[]) => ({ questionCode, optionCodes });
  /** Nam, giày thể thao, gu năng động, đi tập, tiết kiệm dưới 200.000đ. */
  const saverMale = [
    ans('Q1', 'SELF_MALE'),
    ans('N1', 'SNEAKER'),
    ans('SM', 'ANY'),
    ans('AM', 'SPORTY'),
    ans('Q2', 'SPORT'),
    ans('Q3', 'PRICE'),
    ans('S1', 'UNDER_200K'),
    ans('S2', 'WAIT_SALE'),
  ];

  async function shoeCatalog() {
    const men = await taxonomyService.createCategory('Giày thể thao nam');
    const women = await taxonomyService.createCategory('Giày thể thao nữ');
    const bags = await taxonomyService.createCategory('Balo thời trang');
    const cheap = await createProduct({ name: 'Giày chạy bộ', categoryId: men.id, price: 150_000 });
    const cheaper = await createProduct({ name: 'Giày tập', categoryId: men.id, price: 120_000 });
    const pricey = await createProduct({ name: 'Giày da', categoryId: men.id, price: 900_000 });
    const female = await createProduct({ name: 'Giày nữ', categoryId: women.id, price: 100_000 });
    const womensBag = await createProduct({
      name: 'Balo nữ dễ thương',
      categoryId: bags.id,
      price: 100_000,
    });
    return { men, cheap, cheaper, pricey, female, womensBag };
  }

  it('trả cây câu hỏi, kiểm tra thứ tự và số đáp án', async () => {
    const tree = await api().get('/api/survey').expect(200);
    expect(tree.body.startQuestionCode).toBe('Q1');
    expect(tree.body.questions).toHaveLength(24);
    expect(tree.body.questions[0]).toMatchObject({
      code: 'Q1',
      answerType: 'SINGLE',
      options: [{ code: 'SELF_MALE', nextQuestionCode: 'N1' }, {}, {}],
    });
    const wrong = await api()
      .post('/api/survey/evaluate')
      .send({ answers: [ans('N1', 'SNEAKER')] })
      .expect(400);
    expect(wrong.body.detail).toBe('Câu trả lời không đúng thứ tự, cần trả lời câu Q1');
    const many = await api()
      .post('/api/survey/evaluate')
      .send({ answers: [ans('Q1', 'SELF_MALE', 'GIFT')] })
      .expect(400);
    expect(many.body.detail).toBe('Câu Q1 cần chọn đúng 1 đáp án');
    const short = await api()
      .post('/api/survey/evaluate')
      .send({ answers: saverMale.slice(0, 3) })
      .expect(400);
    expect(short.body.detail).toBe('Bạn chưa trả lời hết khảo sát');
    const blank = await api()
      .post('/api/survey/evaluate')
      .send({ answers: [{ questionCode: '' }] })
      .expect(400);
    expect(blank.body.errors['answers[0].questionCode']).toBe('Thiếu mã câu hỏi');
  });

  it('cây có câu chi tiết theo loại đồ; CSDL cũ tự có câu mới khi khởi động', async () => {
    await api().get('/api/survey').expect(200);
    await SurveyQuestionModel.deleteMany({ code: { $in: ['NC', 'BS'] } });
    await SurveyQuestionModel.updateOne({ code: 'N1' }, { $set: { content: 'Bản cũ' } });
    await seedSurveyTree();
    const { questions } = (await api().get('/api/survey').expect(200)).body as {
      questions: {
        code: string;
        content: string;
        options: { code: string; nextQuestionCode: string; detailQuestionCode: string | null }[];
      }[];
    };
    const question = (code: string) => questions.find((q) => q.code === code)!;
    const detail = (code: string, option: string) =>
      question(code).options.find((o) => o.code === option)!.detailQuestionCode;
    expect(question('N1').content).not.toBe('Bản cũ');
    expect(detail('N1', 'SNEAKER')).toBe('SM');
    expect(detail('N1', 'CLOTHES')).toBe('NC');
    expect(detail('F1', 'HEELS')).toBe('SF');
    expect(detail('F1', 'BAG')).toBe('BS');
    expect(detail('Q1', 'SELF_MALE')).toBeNull();
    expect(question('NC').options[0].nextQuestionCode).toBe('CF');
    expect(questions.slice(18).map((q) => q.code)).toEqual(['NC', 'FC', 'CF', 'SM', 'SF', 'BS']);
  });

  it('chỉ hỏi theo thương hiệu khi cửa hàng có từ 2 thương hiệu', async () => {
    const styles = async () => {
      const res = await api().get('/api/survey').expect(200);
      return res.body.questions[2].options.map((o: { code: string }) => o.code);
    };
    await createProduct();
    await createProduct({ brandId: null });
    expect(await styles()).toHaveLength(3);
    expect(await styles()).not.toContain('BRAND');
    await createProduct();
    expect((await styles())[1]).toBe('BRAND');
  });

  it('câu chi tiết: chỉ giữ loại quần áo đã chọn, hỏi theo thứ tự chọn, thêm từ khóa', async () => {
    const id = async (name: string) => (await taxonomyService.createCategory(name)).id;
    const [dresses, shirts] = [await id('Váy đầm nữ'), await id('Áo sơ mi nữ')];
    await id('Chân váy nữ');
    await id('Quần dài nữ');
    const bags = await id('Túi xách nữ');
    const tail = [ans('AF', 'ANY'), ans('Q2', 'WORK'), ans('Q3', 'TREND'), ans('P1', 'OVER_1M')];
    const clothes = [ans('FC', 'DRESS', 'SHIRT'), ans('CF', 'SLIM')];
    const answers = [ans('Q1', 'SELF_FEMALE'), ans('F1', 'CLOTHES'), ...clothes, ...tail];
    const res = await api().post('/api/survey/evaluate').send({ answers }).expect(200);
    expect(res.body.profile.categories.map((c: { id: number }) => c.id)).toEqual([dresses, shirts]);

    const c = await createCustomer();
    await api().put('/api/survey/me').set(bearer(c.token)).send({ answers }).expect(200);
    expect((await SurveyResultModel.findById(c.id).lean())!.keywords).toContain('slim');

    // Chọn 2 loại đồ: hết câu chi tiết của quần áo mới tới túi, rồi mới tới gu ăn mặc.
    const two = (...details: ReturnType<typeof ans>[]) =>
      api()
        .post('/api/survey/evaluate')
        .send({
          answers: [
            ans('Q1', 'SELF_FEMALE'),
            ans('F1', 'CLOTHES', 'BAG'),
            ...clothes,
            ...details,
            ...tail,
          ],
        });
    const both = await two(ans('BS', 'SMALL')).expect(200);
    expect(both.body.profile.categories.map((x: { id: number }) => x.id)).toContain(bags);
    const skipped = await two().expect(400);
    expect(skipped.body.detail).toBe('Câu trả lời không đúng thứ tự, cần trả lời câu BS');
  });

  it('loại quần áo đã chọn được giữ dù ít món trong tầm giá', async () => {
    const shirts = (await taxonomyService.createCategory('Áo thun nữ')).id;
    const jackets = (await taxonomyService.createCategory('Áo khoác nữ')).id;
    for (let i = 0; i < 8; i++) {
      await createProduct({ categoryId: shirts, brandId: null, price: 200_000 });
      await createProduct({ categoryId: jackets, brandId: null, price: 1_500_000 });
    }
    const answers = [
      ans('Q1', 'SELF_FEMALE'),
      ans('F1', 'CLOTHES'),
      ans('FC', 'TSHIRT'),
      ans('CF', 'ANY'),
      ans('AF', 'ANY'),
      ans('Q2', 'OUTING'),
      ans('Q3', 'TREND'),
      ans('P1', 'OVER_1M'),
    ];
    const res = await api().post('/api/survey/evaluate').send({ answers }).expect(200);
    expect(res.body.profile.categories).toEqual([{ id: shirts, name: 'Áo thun nữ' }]);
    const shown = res.body.products.map(
      (p: { product: { categoryName: string } }) => p.product.categoryName
    );
    expect(shown).toEqual(Array(8).fill('Áo thun nữ'));
  });

  it('người mua tiết kiệm: rẻ trước, trong tầm giá, bỏ đồ nữ, lấp bằng bán chạy', async () => {
    const { men, cheap, cheaper, pricey, female, womensBag } = await shoeCatalog();
    const res = await api().post('/api/survey/evaluate').send({ answers: saverMale }).expect(200);
    expect(res.body.profile).toMatchObject({
      purpose: 'SELF',
      style: 'SAVER',
      styleName: 'Người mua tiết kiệm',
      summary: 'Bạn là Người mua tiết kiệm: ưu tiên món đáng tiền, giá dưới 200.000đ.',
      categories: [{ id: men.id, name: 'Giày thể thao nam' }],
      priceMin: 0,
      priceMax: 200_000,
    });
    const ids = res.body.products.map((p: { product: { id: number } }) => p.product.id);
    expect(ids.slice(0, 2)).toEqual([cheaper.id, cheap.id]);
    expect(res.body.products[0]).toMatchObject({
      reason: 'Giá tốt trong tầm giá bạn chọn',
      source: 'RULE',
    });
    expect(ids).toContain(pricey.id);
    expect(ids).not.toContain(female.id);
    expect(ids).not.toContain(womensBag.id);
  });

  it('dùng thứ tự của ml-service khi gọi được', async () => {
    const { cheap, pricey, female } = await shoeCatalog();
    let sent: unknown;
    setMlOverride(async (path, body) => {
      sent = body;
      return path === '/recommendations/survey'
        ? [female, pricey, cheap].map((p, i) => ({
            productId: p.id,
            score: 1 - i / 10,
            reason: 'Hợp với sở thích bạn chọn trong khảo sát',
            source: 'SURVEY',
          }))
        : null;
    });
    try {
      const res = await api().post('/api/survey/evaluate').send({ answers: saverMale }).expect(200);
      const ids = res.body.products.map((p: { product: { id: number } }) => p.product.id);
      expect(ids.slice(0, 2)).toEqual([pricey.id, cheap.id]);
      expect(sent).toMatchObject({ style: 'SAVER', gender: 'MALE', priceMax: 200_000, limit: 8 });
    } finally {
      setMlOverride(null);
    }
  });

  it('lưu, đọc lại, bỏ qua; kết quả tìm quà không lưu', async () => {
    await shoeCatalog();
    const c = await createCustomer();
    const none = await api().get('/api/survey/me').set(bearer(c.token)).expect(200);
    expect(none.body).toEqual({ status: 'NONE', answers: [], profile: null });
    const saved = await api()
      .put('/api/survey/me')
      .set(bearer(c.token))
      .send({ answers: saverMale })
      .expect(200);
    expect(saved.body.status).toBe('COMPLETED');
    expect(await RecomputeRequestModel.countDocuments({ accountId: c.id })).toBe(1);
    const skipped = await api().post('/api/survey/me/skip').set(bearer(c.token)).expect(200);
    expect(skipped.body.status).toBe('COMPLETED');
    const mine = await api().get('/api/survey/me').set(bearer(c.token)).expect(200);
    expect(mine.body.answers[1]).toEqual({
      questionCode: 'N1',
      optionCodes: ['SNEAKER'],
      brandId: null,
    });
    expect(mine.body.profile.style).toBe('SAVER');

    const gift = [
      ans('Q1', 'GIFT'),
      ans('G1', 'MALE'),
      ans('GN', 'SNEAKER'),
      ans('G2', 'SPORT'),
      ans('G3', 'UNDER_200K'),
    ];
    const evaluated = await api().post('/api/survey/evaluate').send({ answers: gift }).expect(200);
    expect(evaluated.body.profile).toMatchObject({ purpose: 'GIFT', style: 'GIFT' });
    const res = await api()
      .put('/api/survey/me')
      .set(bearer(c.token))
      .send({ answers: gift })
      .expect(400);
    expect(res.body.detail).toContain('không lưu vào sở thích');

    const fresh = await createCustomer();
    const skip = await api().post('/api/survey/me/skip').set(bearer(fresh.token)).expect(200);
    expect(skip.body).toEqual({ status: 'SKIPPED', answers: [], profile: null });
  });

  it('câu chọn thương hiệu chỉ nhận thương hiệu có trong danh mục quan tâm', async () => {
    const men = await taxonomyService.createCategory('Giày thể thao nam');
    const brand = await taxonomyService.createBrand('Bitis');
    await createProduct({ name: 'Giày chạy', categoryId: men.id, brandId: brand!.id });
    const other = await taxonomyService.createBrand('Khác');
    const head = [
      ans('Q1', 'SELF_MALE'),
      ans('N1', 'SNEAKER'),
      ans('SM', 'LEATHER'),
      ans('AM', 'SPORTY'),
      ans('Q2', 'SPORT'),
      ans('Q3', 'BRAND'),
    ];
    const brands = await api().post('/api/survey/brands').send({ answers: head }).expect(200);
    expect(brands.body).toEqual([{ id: brand!.id, name: 'Bitis' }]);
    const rest = [ans('B2', 'OPEN'), ans('P1', 'UNDER_200K')];
    const bad = await api()
      .post('/api/survey/evaluate')
      .send({ answers: [...head, { questionCode: 'B1', brandId: other!.id }, ...rest] })
      .expect(400);
    expect(bad.body.detail).toBe('Thương hiệu không thuộc các danh mục bạn quan tâm');
    const ok = await api()
      .post('/api/survey/evaluate')
      .send({ answers: [...head, { questionCode: 'B1', brandId: brand!.id }, ...rest] })
      .expect(200);
    expect(ok.body.profile.summary).toBe(
      'Bạn là Tín đồ thương hiệu: ưu tiên Bitis và sẵn sàng thử thương hiệu mới, giá dưới 200.000đ.'
    );
  });
});
