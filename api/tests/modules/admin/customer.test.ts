import { beforeEach, describe, expect, it } from 'vitest';
import { assignSegment, insertOrder, insertSegment, insertTraining } from '../../analytics.js';
import { api, bearer, createAdmin, createCustomer } from '../../helpers.js';

const CUSTOMERS = '/api/admin/customers';
const SEGMENTS = '/api/admin/segments';

let admin: string;
let vip: number;
let buyer: number;
let newcomer: number;
let customerToken: string;

const get = (path: string, query: Record<string, string> = {}) =>
  api().get(path).query(query).set(bearer(admin));

beforeEach(async () => {
  admin = (await createAdmin()).token;
  const vy = await createCustomer({ fullName: 'Trần Vy', email: 'vy@test.vn' });
  vip = vy.id;
  customerToken = vy.token;
  buyer = (await createCustomer({ fullName: 'Lê Khang', email: 'khang@test.vn' })).id;
  newcomer = (await createCustomer({ fullName: 'Phạm Mới Đặng', email: 'moi@test.vn' })).id;
  const other = (await createCustomer({ fullName: 'Khách khác', email: 'khac@test.vn' })).id;
  await insertOrder(vip, { totalAmount: 1_500_000 });
  await insertOrder(vip, { status: 'CANCELLED', totalAmount: 100_000 });
  await insertOrder(buyer, { status: 'PENDING' });
  await insertTraining(1, new Date('2026-10-27T19:00:00Z'));
  await insertSegment(1, 'NEW', 'Khách mới');
  await insertSegment(2, 'VIP', 'Khách VIP');
  await assignSegment(vip, 2, { recency: 3, frequency: 1, monetary: 1_500_000 });
  await assignSegment(other, 2, { recency: 7, frequency: 3, monetary: 4_500_000 });
});

describe('danh sách khách hàng', () => {
  it('mới đăng ký trước, kèm số đơn và nhóm', async () => {
    const { body } = await get(CUSTOMERS).expect(200);
    expect(body.totalElements).toBe(4);
    expect(body.content[3]).toMatchObject({
      id: vip,
      orderCount: 2,
      segment: { code: 'VIP', name: 'Khách VIP' },
    });
    expect(body.content[2]).toMatchObject({ id: buyer, orderCount: 1, segment: null });
  });

  it('lọc theo họ tên không phân biệt dấu, email và nhóm', async () => {
    const ids = async (query: Record<string, string>) =>
      (await get(CUSTOMERS, query).expect(200)).body.content.map((c: { id: number }) => c.id);
    expect(await ids({ keyword: 'pham moi dang' })).toEqual([newcomer]);
    expect(await ids({ keyword: 'KHANG@' })).toEqual([buyer]);
    expect(await ids({ keyword: '.*' })).toEqual([]);
    expect(await ids({ segment: 'VIP' })).toHaveLength(2);
    expect(await ids({ segment: 'VIP', keyword: 'vy' })).toEqual([vip]);
    expect(await ids({ segment: 'NONE' })).toEqual([newcomer, buyer]);
    expect(await ids({ segment: 'NEW' })).toEqual([]);
    expect(await ids({ segment: 'KHONG_CO' })).toEqual([]);
  });

  it('tham số sai thì 400', async () => {
    await get(CUSTOMERS, { segment: 'vip; drop' }).expect(400);
    await get(CUSTOMERS, { size: '51' }).expect(400);
    await get(CUSTOMERS, { keyword: 'x'.repeat(101) }).expect(400);
  });
});

describe('chi tiết khách hàng', () => {
  it('thống kê đơn và nhóm hiện tại', async () => {
    const { body } = await get(`${CUSTOMERS}/${vip}`).expect(200);
    expect(body).toMatchObject({
      fullName: 'Trần Vy',
      orderCount: 2,
      deliveredOrderCount: 1,
      deliveredTotal: 1_500_000,
      segment: {
        code: 'VIP',
        description: 'Mô tả Khách VIP',
        recency: 3,
        frequency: 1,
        monetary: 1_500_000,
      },
    });
    const fresh = await get(`${CUSTOMERS}/${newcomer}`).expect(200);
    expect(fresh.body).toMatchObject({ orderCount: 0, deliveredTotal: 0, segment: null });
  });

  it('lịch sử đơn theo trang', async () => {
    const { body } = await get(`${CUSTOMERS}/${vip}/orders`, { size: '1' }).expect(200);
    expect(body).toMatchObject({ totalElements: 2, totalPages: 2 });
    expect(body.content).toHaveLength(1);
    await get(`${CUSTOMERS}/${vip}/orders`, { page: '-1' }).expect(400);
  });

  it('không có, hoặc là quản trị viên, thì 404', async () => {
    const other = await createAdmin();
    await get(`${CUSTOMERS}/${other.id}`).expect(404);
    await get(`${CUSTOMERS}/999999999`).expect(404);
    await get(`${CUSTOMERS}/999999999/orders`).expect(404);
  });
});

describe('tổng quan phân nhóm', () => {
  it('lần huấn luyện, nhóm theo giá trị, số khách chưa phân nhóm', async () => {
    const { body } = await get(SEGMENTS).expect(200);
    expect(body.model).toEqual({
      clusterCount: 2,
      elbowClusterCount: 2,
      customerCount: 40,
      silhouette: 0.42,
      trainedAt: '2026-10-28T02:00:00',
    });
    expect(body.segments[0]).toMatchObject({
      code: 'VIP',
      goal: 'Giữ chân nhóm mang lại nhiều doanh thu nhất',
      customerCount: 2,
      share: 100,
      avgRecency: 5,
      avgFrequency: 2,
      avgMonetary: 3_000_000,
      revenue: 1_500_000,
      revenueShare: 100,
    });
    expect(body.segments[1]).toMatchObject({ code: 'NEW', customerCount: 0, revenue: 0 });
    expect(body).toMatchObject({ segmentedCount: 2, unsegmentedCount: 2 });
  });

  it('chỉ cho ADMIN', async () => {
    await api().get(CUSTOMERS).expect(401);
    for (const path of [CUSTOMERS, SEGMENTS, '/api/admin/campaigns', '/api/admin/dashboard']) {
      await api().get(path).set(bearer(customerToken)).expect(403);
    }
  });
});

it('chưa huấn luyện lần nào thì phân nhóm rỗng', async () => {
  const { AccountSegmentModel, CustomerSegmentModel, SegmentTrainingModel } =
    await import('../../../src/modules/segment/segment.model.js');
  await Promise.all([
    AccountSegmentModel.deleteMany({}),
    CustomerSegmentModel.deleteMany({}),
    SegmentTrainingModel.deleteMany({}),
  ]);
  const { body } = await get(SEGMENTS).expect(200);
  expect(body).toEqual({ model: null, segments: [], segmentedCount: 0, unsegmentedCount: 4 });
});
