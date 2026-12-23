import { describe, expect, it } from 'vitest';
import { setMlOverride } from '../../../src/clients/ml-service.client.js';
import { RecomputeRequestModel } from '../../../src/modules/recompute/recompute.model.js';
import { seedService } from '../../../src/modules/catalog/seed.service.js';
import { taxonomyService } from '../../../src/modules/catalog/taxonomy.service.js';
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

  it('đường dẫn ảnh lạ, giá quá lớn, JSON hỏng thì 400', async () => {
    const { token } = await createAdmin();
    const cat = await api().post('/api/admin/categories').set(bearer(token)).send({ name: 'Bút' });
    const send = (imageUrl: string, price: number) =>
      api()
        .post('/api/admin/products')
        .set(bearer(token))
        .send({
          name: 'Bút',
          categoryId: cat.body.id,
          imageUrls: [imageUrl],
          variants: [{ price, stock: 1 }],
        });
    const image = await send('javascript:alert(1)', 5000).expect(400);
    expect(image.body.errors).toEqual({
      'imageUrls[0]': 'Đường dẫn ảnh phải bắt đầu bằng https://, http:// hoặc /',
    });
    const price = await send('/a.webp', 1_000_000_001).expect(400);
    expect(price.body.errors['variants[0].price']).toBe('Giá tối đa 1.000.000.000đ');
    await send('/a.webp', 1_000_000_000).expect(201);
    const broken = await api()
      .post('/api/admin/products')
      .set(bearer(token))
      .type('application/json')
      .send('{"name":')
      .expect(400);
    expect(broken.body.detail).toContain('Dữ liệu gửi lên sai định dạng');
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

  it('lọc theo nhiều danh mục cùng lúc', async () => {
    const a = await createProduct({ name: 'Áo thun' });
    const b = await createProduct({ name: 'Áo khoác' });
    await createProduct({ name: 'Giày' });
    const ids = async (query: string) => {
      const res = await api().get(`/api/products?${query}`).expect(200);
      return res.body.content
        .map((p: { id: number }) => p.id)
        .sort((x: number, y: number) => x - y);
    };
    const [x, y] = [a.category.id, b.category.id];
    expect(await ids(`categoryId=${x}`)).toEqual([a.id]);
    expect(await ids(`categoryId=${x},${y}`)).toEqual([a.id, b.id]);
    expect(await ids(`categoryId=${x}&categoryId=${y}`)).toEqual([a.id, b.id]);
    expect(await ids(`categoryId=${x},${y}&keyword=thun`)).toEqual([a.id]);
    expect(await ids('categoryId=')).toHaveLength(3);
    await api().get(`/api/products?categoryId=${x},abc`).expect(400);
    const tooMany = Array.from({ length: 51 }, (_, i) => i + 1).join(',');
    await api().get(`/api/products?categoryId=${tooMany}`).expect(400);
  });

  const names = async (keyword: string) => {
    const res = await api().get('/api/products').query({ keyword }).expect(200);
    return res.body.content.map((p: { name: string }) => p.name).sort();
  };

  it('hiểu cách gọi hằng ngày; "nam", "nữ" nhận cả danh mục dùng chung', async () => {
    const inCategory = async (category: string, name: string) =>
      createProduct({ name, categoryId: (await taxonomyService.createCategory(category)).id });
    await inCategory('Nón nam', 'Beanie');
    // "mũ" bỏ dấu là "mu": không được khớp đầu từ "Mule".
    await inCategory('Giày nam', 'Mule');
    await inCategory('Giày nữ', 'Pump');
    await inCategory('Kính mát', 'Shades');
    expect(await names('mũ nam')).toEqual(['Beanie']);
    expect(await names('kinh ram')).toEqual(['Shades']);
    expect(await names('nam')).toEqual(['Beanie', 'Mule', 'Shades']);
    expect(await names('nữ')).toEqual(['Pump', 'Shades']);
  });

  it('từ khóa đọc cả màu và mô tả', async () => {
    const categoryId = (await taxonomyService.createCategory('Quần dài')).id;
    const color = (option1Value: string) => [{ option1Value, price: 300_000, stock: 1 }];
    await createProduct({
      name: 'Slim',
      description: '5-pocket jeans in washed denim, with a round-neck.',
      categoryId,
      variants: color('Đen'),
    });
    await createProduct({ name: 'Chino', categoryId, variants: color('Trắng') });
    expect(await names('quần jean')).toEqual(['Slim']);
    expect(await names('cổ tròn')).toEqual(['Slim']);
    expect(await names('quần den')).toEqual(['Slim']);
    expect(await names('quần trắng')).toEqual(['Chino']);
    expect(await names('quần jean trắng')).toEqual([]);
    // Gợi ý khi không ra kết quả: khớp nhiều điều kiện nhất đứng trước.
    const res = await api()
      .get('/api/products/suggestions')
      .query({ keyword: 'quần jean đen nam' })
      .expect(200);
    expect(res.body.map((p: { name: string }) => p.name)).toEqual(['Slim', 'Chino']);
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
