import { describe, expect, it } from 'vitest';
import { setMlOverride } from '../../../src/clients/ml-service.client.js';
import { RecomputeRequestModel } from '../../../src/modules/recompute/recompute.model.js';
import { seedService } from '../../../src/modules/catalog/seed.service.js';
import { createProduct } from '../../fixtures.js';
import { api, bearer, createAdmin, createCustomer } from '../../helpers.js';

describe('admin danh mục, thương hiệu', () => {
  it('tạo, trùng tên bỏ dấu thì 409, danh sách sắp theo tên', async () => {
    const { token } = await createAdmin();
    await api().post('/api/admin/categories').set(bearer(token)).send({ name: 'Giày' }).expect(201);
    await api().post('/api/admin/categories').set(bearer(token)).send({ name: 'giay' }).expect(409);
    await api()
      .post('/api/admin/categories')
      .set(bearer(token))
      .send({ name: 'Áo khoác' })
      .expect(201);
    const res = await api().get('/api/categories').expect(200);
    expect(res.body.map((c: { name: string }) => c.name)).toEqual(['Áo khoác', 'Giày']);
  });

  it('không xóa được danh mục còn sản phẩm', async () => {
    const { token } = await createAdmin();
    const p = await createProduct();
    await api().delete(`/api/admin/categories/${p.category.id}`).set(bearer(token)).expect(409);
  });

  it('khách gọi API admin thì 403', async () => {
    const c = await createCustomer();
    await api().post('/api/admin/brands').set(bearer(c.token)).send({ name: 'X' }).expect(403);
  });
});

describe('admin sản phẩm', () => {
  it('tạo sản phẩm 1 tầng phân loại, thêm/sửa/xóa biến thể, xóa mềm', async () => {
    const { token } = await createAdmin();
    const cat = await api().post('/api/admin/categories').set(bearer(token)).send({ name: 'Giày' });
    const created = await api()
      .post('/api/admin/products')
      .set(bearer(token))
      .send({
        name: 'Giày chạy',
        categoryId: cat.body.id,
        variationName1: 'Màu sắc',
        variants: [
          { option1Value: 'Đen', price: 200000, stock: 3, skuCode: 'SKU1' },
          { option1Value: 'Trắng', price: 250000, stock: 0 },
        ],
      })
      .expect(201);
    const id = created.body.id;
    expect(created.body.variants).toHaveLength(2);
    expect(created.body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);

    await api()
      .post(`/api/admin/products/${id}/variants`)
      .set(bearer(token))
      .send({ option1Value: 'den', price: 1, stock: 1 })
      .expect(409);
    const v = await api()
      .post(`/api/admin/products/${id}/variants`)
      .set(bearer(token))
      .send({ option1Value: 'Xanh', price: 150000, stock: 2, skuCode: 'SKU2' })
      .expect(201);
    await api()
      .put(`/api/admin/products/${id}/variants/${v.body.id}`)
      .set(bearer(token))
      .send({ option1Value: 'Xanh', price: 150000, stock: 2, skuCode: 'SKU1' })
      .expect(409);

    const detail = await api().get(`/api/products/${id}`).expect(200);
    expect(detail.body).toMatchObject({ minPrice: 150000, maxPrice: 250000, inStock: true });

    await api()
      .put(`/api/admin/products/${id}`)
      .set(bearer(token))
      .send({ name: 'Giày chạy', categoryId: cat.body.id })
      .expect(409);

    await api().delete(`/api/admin/products/${id}`).set(bearer(token)).expect(204);
    await api().get(`/api/products/${id}`).expect(404);
    const admin = await api().get(`/api/admin/products/${id}`).set(bearer(token)).expect(200);
    expect(admin.body.deletedAt).not.toBeNull();
    expect(admin.body.variants.every((x: { skuCode: null }) => x.skuCode === null)).toBe(true);
    const list = await api().get('/api/admin/products?includeDeleted=true').set(bearer(token));
    expect(list.body).toMatchObject({ totalElements: 1, page: 0, size: 20, totalPages: 1 });
  });

  it('sai quy tắc phân loại thì 400', async () => {
    const { token } = await createAdmin();
    const cat = await api().post('/api/admin/categories').set(bearer(token)).send({ name: 'Túi' });
    const res = await api()
      .post('/api/admin/products')
      .set(bearer(token))
      .send({
        name: 'Túi',
        categoryId: cat.body.id,
        variationName1: 'Màu',
        variants: [{ price: 1, stock: 1 }],
      })
      .expect(400);
    expect(res.body.detail).toBe('Phải nhập giá trị cho tầng phân loại "Màu"');
  });
});

describe('trang người dùng', () => {
  it('tìm theo đầu từ, bỏ dấu; lọc giá; sắp xếp', async () => {
    const giay = await createProduct({ name: 'Giày thể thao nam', price: 300000 });
    await createProduct({ name: 'Cao su chống trượt', price: 50000 });
    await createProduct({ name: 'Áo thun', price: 120000 });
    const byKeyword = await api().get('/api/products?keyword=giay').expect(200);
    expect(byKeyword.body.content.map((p: { id: number }) => p.id)).toEqual([giay.id]);
    const ao = await api().get('/api/products?keyword=%C3%A1o').expect(200);
    expect(ao.body.content.map((p: { name: string }) => p.name)).toEqual(['Áo thun']);
    const cheap = await api().get('/api/products?maxPrice=150000&sort=PRICE_DESC').expect(200);
    expect(cheap.body.content.map((p: { minPrice: number }) => p.minPrice)).toEqual([
      120000, 50000,
    ]);
    await api().get('/api/products?sort=SAI').expect(400);
    await api().get('/api/products?size=100').expect(400);
  });

  it('gợi ý khi tìm không thấy: bán chạy', async () => {
    await createProduct({ name: 'Mũ len' });
    const res = await api().get('/api/products/suggestions?keyword=khongco').expect(200);
    expect(res.body).toHaveLength(1);
  });

  it('liên quan theo quy tắc khi ml-service tắt, theo ml-service khi bật', async () => {
    const a = await createProduct({ name: 'A' });
    const b = await createProduct({ name: 'B', categoryId: a.category.id, brandId: a.brand!.id });
    const c = await createProduct({ name: 'C' });
    const rule = await api().get(`/api/products/${a.id}/related`).expect(200);
    expect(rule.body[0]).toMatchObject({ product: { id: b.id }, source: 'RULE' });
    expect(rule.body.map((r: { product: { id: number } }) => r.product.id)).toContain(c.id);
    setMlOverride(async () => [{ productId: c.id, score: 1, reason: 'Giống', source: 'RELATED' }]);
    try {
      const ml = await api().get(`/api/products/${a.id}/related`).expect(200);
      expect(ml.body[0]).toMatchObject({
        product: { id: c.id },
        reason: 'Giống',
        source: 'RELATED',
      });
    } finally {
      setMlOverride(null);
    }
  });

  it('ghi lượt xem: chỉ khách hàng, có yêu cầu tính lại', async () => {
    const p = await createProduct();
    await api().post(`/api/products/${p.id}/views`).expect(401);
    const admin = await createAdmin();
    await api().post(`/api/products/${p.id}/views`).set(bearer(admin.token)).expect(403);
    const c = await createCustomer();
    await api().post(`/api/products/${p.id}/views`).set(bearer(c.token)).expect(204);
    const req = await RecomputeRequestModel.findOne({ accountId: c.id }).lean();
    expect(req).toMatchObject({ taskType: 'RECOMMENDATION', version: 1 });
    await api().post(`/api/products/${p.id}/views`).set(bearer(c.token)).expect(204);
    expect((await RecomputeRequestModel.findOne({ accountId: c.id }).lean())!.version).toBe(2);
  });
});

describe('nạp danh mục mẫu', () => {
  it('nạp file mẫu H&M thật', async () => {
    await seedService.run();
    const res = await api().get('/api/products?size=48').expect(200);
    expect(res.body.totalElements).toBeGreaterThan(4000);
    expect(res.body.content[0].thumbnailUrl).toMatch(/^\/anh-hm\//);
  }, 120_000);
});
