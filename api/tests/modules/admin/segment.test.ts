import { beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '../../../src/core/time/clock.js';
import { addDays, toLocalDateTime, vnToday } from '../../../src/core/time/vn.js';
import { AccountModel } from '../../../src/modules/auth/account.model.js';
import { OrderModel } from '../../../src/modules/order/order.model.js';
import { SegmentEntryModel } from '../../../src/modules/segment/campaign.model.js';
import {
  campaignService,
  incrementalProfit,
} from '../../../src/modules/segment/campaign.service.js';
import { CustomerSegmentModel } from '../../../src/modules/segment/segment.model.js';
import { ageGroup } from '../../../src/modules/segment/segment.service.js';
import { aboveAverage, goalOf, suggest } from '../../../src/modules/segment/segment-playbook.js';
import { VoucherModel, VoucherRecipientModel } from '../../../src/modules/voucher/voucher.model.js';
import { voucherService } from '../../../src/modules/voucher/voucher.service.js';
import { assignSegment, insertOrder, insertSegment, insertTraining } from '../../analytics.js';
import { createProduct } from '../../fixtures.js';
import { api, bearer, createAdmin, createCustomer } from '../../helpers.js';

const DAY = 86_400_000;
const LOYAL = 1;
const NEW = 2;
const NOT_RECIPIENT = 'Mã này chỉ dành cho khách được tặng';

type Customer = Awaited<ReturnType<typeof createCustomer>>;
let admin: string;
let loyal: Customer;
let regular: Customer;
let silent: Customer;
let other: Customer;
let base: Date;

async function customer(fullName: string, gender: 'MALE' | 'FEMALE' | null, age: number | null) {
  const c = await createCustomer({ fullName });
  const today = vnToday(base);
  const birthdate = age === null ? null : `${Number(today.slice(0, 4)) - age}${today.slice(4)}`;
  await AccountModel.updateOne({ _id: c.id }, { $set: { gender, birthdate } });
  return c;
}

const daysAgo = (n: number) => new Date(base.getTime() - n * DAY);
/** Dời đồng hồ của backend tới n phút sau lúc bắt đầu test. */
const minutesLater = (n: number) => setNow(() => new Date(base.getTime() + n * 60_000));

beforeEach(async () => {
  base = new Date();
  setNow(() => base);
  admin = (await createAdmin()).token;
  const shoe = await createProduct({ name: 'Giày hồ sơ' });
  const bag = await createProduct({ name: 'Túi hồ sơ' });
  // 3 đơn cách nhau 20 ngày, đơn gần nhất 60 ngày trước: đã quá nhịp.
  loyal = await customer('Nguyễn Lan', 'FEMALE', 30);
  await insertOrder(loyal.id, {
    totalAmount: 200_000,
    createdAt: daysAgo(100),
    items: [{ productId: shoe.id, quantity: 3 }],
  });
  await insertOrder(loyal.id, { totalAmount: 200_000, createdAt: daysAgo(80) });
  await insertOrder(loyal.id, { totalAmount: 200_000, createdAt: daysAgo(60) });
  // 2 đơn cách nhau 10 ngày, vừa mua; đơn đã hủy không tính.
  regular = await customer('Võ Minh', 'MALE', 20);
  await insertOrder(regular.id, {
    totalAmount: 100_000,
    createdAt: daysAgo(10),
    items: [{ productId: shoe.id, quantity: 1 }],
  });
  await insertOrder(regular.id, {
    totalAmount: 100_000,
    createdAt: daysAgo(0),
    items: [{ productId: bag.id, quantity: 1 }],
  });
  await insertOrder(regular.id, { status: 'CANCELLED', totalAmount: 900_000 });
  silent = await customer('Đỗ Im', null, null);
  other = await customer('Khách nhóm khác', null, null);
  await insertOrder(other.id, { totalAmount: 500_000, createdAt: daysAgo(5) });
  await insertTraining(1, daysAgo(3));
  await insertSegment(LOYAL, 'LOYAL', 'Khách trung thành');
  await insertSegment(NEW, 'NEW', 'Khách mới');
  for (const c of [loyal, regular, silent]) await assignSegment(c.id, LOYAL);
  await assignSegment(other.id, NEW);
});

const profile = async (code: string) =>
  (await api().get(`/api/admin/segments/${code}`).set(bearer(admin)).expect(200)).body;

function campaign(
  segment: string,
  target: string,
  code: string,
  extra: Record<string, unknown> = {},
  token = admin
) {
  return api()
    .post(`/api/admin/segments/${segment}/campaigns`)
    .set(bearer(token))
    .send({
      target,
      voucher: {
        code,
        discountType: 'FIXED',
        discountValue: 50_000,
        minOrderAmount: 250_000,
        validFrom: toLocalDateTime(daysAgo(1)),
        validUntil: toLocalDateTime(daysAgo(-14)),
        usageLimitPerAccount: 1,
      },
      ...extra,
    });
}
const auto = (segment: string, code: string, extra: Record<string, unknown> = {}) =>
  campaign(segment, 'AUTO', code, { validDays: 7, ...extra });
const results = async (segment = '') =>
  (await api().get('/api/admin/campaigns').query({ segment }).set(bearer(admin)).expect(200)).body;
const myVouchers = async (c: Customer) =>
  (await api().get('/api/vouchers/me').set(bearer(c.token)).expect(200)).body;
const check = (c: Customer, code: string) => voucherService.check(c.id, code, 300_000);
const voucherId = async (code: string) => (await VoucherModel.findOne({ code }).lean())!._id;

describe('hồ sơ nhóm (US-25)', () => {
  it('doanh thu, nhịp mua, danh mục, giới tính, tuổi', async () => {
    const body = await profile('LOYAL');
    expect(body).toMatchObject({
      code: 'LOYAL',
      name: 'Khách trung thành',
      customerCount: 3,
      customerShare: 75,
      revenue: 800_000,
      revenueShare: 61.5,
      deliveredOrders: 5,
      avgOrderValue: 160_000,
      repeatCustomers: 2,
      avgPurchaseIntervalDays: 15,
      avgTenureDays: 55,
    });
    expect(body.topCategories).toMatchObject([
      { quantity: 4, share: 80 },
      { quantity: 1, share: 20 },
    ]);
    expect(body.genders).toEqual([
      { key: 'MALE', count: 1, share: 33.3 },
      { key: 'FEMALE', count: 1, share: 33.3 },
      { key: 'OTHER', count: 0, share: 0 },
      { key: 'UNKNOWN', count: 1, share: 33.3 },
    ]);
    expect(body.ageGroups.map((g: { count: number }) => g.count)).toEqual([0, 1, 1, 0, 0, 0, 1]);
  });

  it('khách cần chăm sóc là khách mua lại đã quá nhịp riêng (BR-44)', async () => {
    const body = await profile('LOYAL');
    expect(body.careCount).toBe(1);
    expect(body.careList).toEqual([
      {
        accountId: loyal.id,
        fullName: 'Nguyễn Lan',
        email: loyal.email,
        orders: 3,
        lastOrderAt: toLocalDateTime(daysAgo(60)),
        purchaseIntervalDays: 20,
        daysSinceLastOrder: 60,
      },
    ]);
  });

  it('nhóm chưa ai mua lại thì không có nhịp; gợi ý theo thói quen của nhóm', async () => {
    const fresh = await profile('NEW');
    expect(fresh).toMatchObject({
      customerCount: 1,
      revenueShare: 38.5,
      avgPurchaseIntervalDays: null,
      topCategories: [],
      careCount: 0,
      suggestion: { goal: 'Có đơn thứ hai', maxDiscountAmount: 50_000, minOrderAmount: null },
    });
    // Đơn trung bình 160.000đ × 1,3, làm tròn lên 250.000đ.
    expect((await profile('LOYAL')).suggestion).toMatchObject({
      target: 'ALL',
      discountType: 'FIXED',
      discountValue: 50_000,
      minOrderAmount: 250_000,
      validDays: 14,
    });
    await api().get('/api/admin/segments/KHONG_CO').set(bearer(admin)).expect(404);
  });
});

describe('tặng mã ngay (US-24)', () => {
  it('chỉ khách cần chăm sóc dùng được mã CARE', async () => {
    const { body } = await campaign('LOYAL', 'CARE', 'cham-soc').expect(201);
    expect(body).toMatchObject({
      segmentCode: 'LOYAL',
      segmentName: 'Khách trung thành',
      target: 'CARE',
      recipientCount: 1,
      voucher: { code: 'CHAM-SOC', recipientsOnly: true },
      buyers: 0,
      revenuePerDiscount: null,
    });
    expect((await check(loyal, 'CHAM-SOC')).discount).toBe(50_000);
    expect((await check(regular, 'CHAM-SOC')).error).toBe(NOT_RECIPIENT);
    expect(await myVouchers(loyal)).toMatchObject([{ code: 'CHAM-SOC', minOrderAmount: 250_000 }]);
    expect(await myVouchers(regular)).toEqual([]);
    // Dùng hết lượt của mình thì không còn trong "Ưu đãi của bạn".
    await insertOrder(loyal.id, { voucherId: await voucherId('CHAM-SOC') });
    expect(await myVouchers(loyal)).toEqual([]);
  });

  it('kết quả tính từ đơn chưa hủy dùng mã', async () => {
    expect((await campaign('LOYAL', 'ALL', 'CAMON').expect(201)).body.recipientCount).toBe(3);
    const id = await voucherId('CAMON');
    await insertOrder(loyal.id, {
      status: 'PENDING',
      voucherId: id,
      totalAmount: 300_000,
      discountAmount: 30_000,
    });
    await insertOrder(regular.id, {
      status: 'CANCELLED',
      voucherId: id,
      totalAmount: 200_000,
      discountAmount: 20_000,
    });
    expect(await results('LOYAL')).toMatchObject([
      {
        target: 'ALL',
        buyers: 1,
        conversionRate: 33.3,
        orders: 1,
        revenue: 300_000,
        discount: 30_000,
        revenuePerDiscount: 10,
        holdoutPurchaseRate: null,
        liftPoints: null,
        incrementalProfit: null,
      },
    ]);
    expect(await results('NEW')).toEqual([]);
    expect(await results()).toHaveLength(1);
  });

  it('không có khách, trùng mã, dữ liệu sai, không phải admin', async () => {
    const none = await campaign('NEW', 'CARE', 'KHONGAI').expect(409);
    expect(none.body.detail).toBe('Nhóm hiện không có khách cần chăm sóc');
    await campaign('KHONG_CO', 'ALL', 'MAT').expect(404);
    const bad = await campaign('NEW', 'ALL', 'x').expect(400);
    expect(bad.body.errors).toHaveProperty(['voucher.code']);
    await campaign('NEW', 'ALL', 'QUA', { holdoutPercent: 51 }).expect(400);
    const missing = await campaign('NEW', 'ALL', 'THIEU', { voucher: undefined }).expect(400);
    expect(missing.body.errors).toEqual({ voucher: 'Chưa nhập mã' });
    await campaign('NEW', 'ALL', 'DUP').expect(201);
    await campaign('NEW', 'ALL', 'DUP').expect(409);
    expect(await results('NEW')).toHaveLength(1);
    await campaign('NEW', 'ALL', 'KHACH', {}, loyal.token).expect(403);
    await api()
      .get('/api/admin/campaigns')
      .query({ segment: 'X'.repeat(21) })
      .set(bearer(admin))
      .expect(400);
  });

  it('nhóm đối chứng không nhận mã, đo lãi tăng thêm', async () => {
    // Chỉ đơn đặt sau lúc tặng nằm trong khoảng đo.
    await OrderModel.updateMany({}, { $set: { createdAt: daysAgo(1) } });
    const { body } = await campaign('LOYAL', 'ALL', 'DOICHUNG', {
      holdoutPercent: 50,
      grossMarginPercent: 40,
    }).expect(201);
    expect(body).toMatchObject({ recipientCount: 2, holdoutCount: 1, holdoutPercent: 50 });
    const id = await voucherId('DOICHUNG');
    const rows = await VoucherRecipientModel.find({ voucherId: id }).lean();
    const all = [loyal, regular, silent];
    const pick = (heldOut: boolean) =>
      all.filter((c) => rows.some((r) => r.accountId === c.id && r.heldOut === heldOut));
    const [held] = pick(true);
    const treated = pick(false);
    expect(treated).toHaveLength(2);
    expect((await check(held, 'DOICHUNG')).error).toBe(NOT_RECIPIENT);
    expect(await myVouchers(held)).toEqual([]);
    expect((await check(treated[0], 'DOICHUNG')).discount).toBe(50_000);
    // (300.000 − 200.000 × 2/1) × 40% − 30.000 = −70.000đ.
    const later = new Date(base.getTime() + 60_000);
    await insertOrder(treated[0].id, {
      status: 'PENDING',
      voucherId: id,
      subtotalAmount: 300_000,
      totalAmount: 270_000,
      discountAmount: 30_000,
      createdAt: later,
    });
    await insertOrder(held.id, { subtotalAmount: 200_000, createdAt: later });
    // Đơn đặt sau hạn của mã: ngoài khoảng đo.
    await insertOrder(treated[1].id, { subtotalAmount: 999_000, createdAt: daysAgo(-15) });
    expect((await results('LOYAL'))[0]).toMatchObject({
      buyers: 1,
      purchaseRate: 50,
      holdoutPurchaseRate: 100,
      liftPoints: -50,
      incrementalProfit: -70_000,
    });
  });
});

describe('tự tặng mã cho khách mới vào nhóm (BR-43)', () => {
  it('chỉ tặng khách vào nhóm sau lúc bật, hạn riêng tính từ lúc nhận', async () => {
    const { body } = await auto('LOYAL', 'CHAOMUNG').expect(201);
    expect(body).toMatchObject({
      target: 'AUTO',
      autoEnabled: true,
      validDays: 7,
      recipientCount: 0,
    });
    minutesLater(1);
    expect(await campaignService.grantAutoOffers()).toBe(0);
    await assignSegment(other.id, LOYAL);
    minutesLater(2);
    expect(await campaignService.grantAutoOffers()).toBe(1);
    minutesLater(3);
    expect(await campaignService.grantAutoOffers()).toBe(0);
    expect((await check(other, 'CHAOMUNG')).discount).toBe(50_000);
    expect((await check(loyal, 'CHAOMUNG')).error).toBe(NOT_RECIPIENT);
    const [mine] = await myVouchers(other);
    const grantedDay = vnToday(new Date(base.getTime() + 2 * 60_000));
    expect(mine.validUntil.slice(0, 10)).toBe(addDays(grantedDay, 7));
    expect((await results('LOYAL'))[0].recipientCount).toBe(1);
    // Quá hạn riêng thì không dùng được nữa, dù mã còn hạn.
    minutesLater(8 * 24 * 60);
    expect((await check(other, 'CHAOMUNG')).error).toBe('Mã giảm giá đã hết hạn');
    // Gọi thẳng service: token của khách cũng hết hạn sau 24 giờ.
    expect(await voucherService.myVouchers(other.id)).toEqual([]);
  });

  it('mỗi khách tối đa 1 mã tự tặng trong 30 ngày khi đổi nhóm qua lại', async () => {
    await auto('LOYAL', 'VAO-LOYAL').expect(201);
    await auto('NEW', 'VAO-NEW').expect(201);
    await assignSegment(other.id, LOYAL);
    minutesLater(1);
    expect(await campaignService.grantAutoOffers()).toBe(1);
    await assignSegment(other.id, NEW);
    minutesLater(2);
    expect(await campaignService.grantAutoOffers()).toBe(0);
    await VoucherRecipientModel.updateMany({}, { $set: { grantedAt: daysAgo(31) } });
    minutesLater(3);
    expect(await campaignService.grantAutoOffers()).toBe(1);
    expect(await VoucherRecipientModel.countDocuments({ accountId: other.id })).toBe(2);
  });

  it('cần số ngày, mỗi nhóm 1 chương trình, dừng được', async () => {
    const missing = await auto('LOYAL', 'THIEU', { validDays: null }).expect(400);
    expect(missing.body.detail).toBe('Chưa nhập số ngày khách được dùng mã');
    await auto('LOYAL', 'KHONG', { validDays: 0 }).expect(400);
    const { id } = (await auto('LOYAL', 'TUDONG').expect(201)).body;
    await auto('LOYAL', 'TUDONG2').expect(409);
    // Bị từ chối thì mã không được tạo.
    expect(await VoucherModel.exists({ code: 'TUDONG2' })).toBeNull();
    const stop = (campaignId: number) =>
      api().post(`/api/admin/campaigns/${campaignId}/stop`).set(bearer(admin));
    expect((await stop(id).expect(200)).body.autoEnabled).toBe(false);
    await assignSegment(other.id, LOYAL);
    minutesLater(1);
    expect(await campaignService.grantAutoOffers()).toBe(0);
    await auto('LOYAL', 'TUDONG3').expect(201);
    const manual = (await campaign('LOYAL', 'ALL', 'TAY').expect(201)).body.id;
    await stop(manual).expect(400);
    await stop(999_999).expect(404);
  });

  it('2 request bật cùng lúc chỉ 1 cái được', async () => {
    const statuses = (await Promise.all([auto('LOYAL', 'SONG1'), auto('LOYAL', 'SONG2')])).map(
      (r) => r.status
    );
    expect(statuses.sort()).toEqual([201, 409]);
    expect(await VoucherModel.countDocuments()).toBe(1);
  });

  it('dừng ở trần số khách', async () => {
    await auto('NEW', 'TRAN', { maxRecipients: 1 }).expect(201);
    await assignSegment(loyal.id, NEW);
    await assignSegment(regular.id, NEW);
    minutesLater(1);
    expect(await campaignService.grantAutoOffers()).toBe(1);
    minutesLater(2);
    expect(await campaignService.grantAutoOffers()).toBe(0);
    expect((await results('NEW'))[0]).toMatchObject({ recipientCount: 1, maxRecipients: 1 });
  });

  it('bỏ qua khách đổi nhóm chỉ vì huấn luyện lại', async () => {
    await auto('LOYAL', 'HUANLUYEN').expect(201);
    await CustomerSegmentModel.updateMany({}, { $set: { modelId: 2 } });
    await assignSegment(other.id, LOYAL);
    minutesLater(1);
    expect(await campaignService.grantAutoOffers()).toBe(0);
    expect((await SegmentEntryModel.findById(other.id).lean())?.movedByModel).toBe(true);
    // Sau đó khách mua thêm rồi mới vào nhóm (cùng mô hình): vào nhóm thật.
    await assignSegment(other.id, NEW);
    minutesLater(2);
    await campaignService.grantAutoOffers();
    await assignSegment(other.id, LOYAL, { frequency: 2 });
    minutesLater(3);
    expect(await campaignService.grantAutoOffers()).toBe(1);
  });
});

describe('quy tắc tính', () => {
  const group = (heldOut: boolean, customers: number, buyers: number, goods: number) => ({
    voucherId: 1,
    heldOut,
    customers,
    buyers,
    goods,
  });

  it('lãi tăng thêm quy nhóm đối chứng về cùng số khách', () => {
    expect(
      incrementalProfit(
        group(false, 1000, 420, 420 * 500_000),
        group(true, 1000, 385, 385 * 500_000),
        40,
        420 * 50_000
      )
    ).toBe(-14_000_000);
    expect(
      incrementalProfit(
        group(false, 900, 90, 90 * 400_000),
        group(true, 100, 5, 5 * 400_000),
        50,
        4_500_000
      )
    ).toBe(4_500_000);
    const treated = group(false, 10, 1, 100_000);
    expect(incrementalProfit(treated, undefined, 40, 0)).toBeNull();
    expect(incrementalProfit(treated, group(true, 0, 0, 0), 40, 0)).toBeNull();
    expect(incrementalProfit(treated, group(true, 5, 1, 1), null, 0)).toBeNull();
  });

  it.each(['VIP', 'LOYAL', 'SAVER', 'NEW', 'AT_RISK', 'LOST', 'OTHER', 'constructor'])(
    'gợi ý cho nhóm %s hợp lệ với quy tắc mã giảm giá',
    (code) => {
      const s = suggest(code, 200_000);
      expect(s.goal).toBe(goalOf(code));
      expect(s.target).toBe(code === 'AT_RISK' ? 'CARE' : 'ALL');
      expect(s.discountValue).toBeGreaterThan(0);
      if (s.discountType === 'PERCENT') expect(s.maxDiscountAmount).toBeGreaterThan(0);
      else expect(s.maxDiscountAmount).toBeNull();
    }
  );

  it('đơn tối thiểu làm tròn lên bội 50.000đ', () => {
    expect(suggest('SAVER', 120_000).minOrderAmount).toBe(200_000);
    expect(aboveAverage(100_000, 1.5)).toBe(150_000);
    expect(aboveAverage(0, 1.3)).toBeNull();
  });

  it('tuổi tính đến đúng ngày sinh nhật', () => {
    expect(ageGroup('2008-12-24', '2026-12-23')).toBe('UNDER_18');
    expect(ageGroup('2008-12-23', '2026-12-23')).toBe('18_24');
    expect(ageGroup('1971-01-01', '2026-12-23')).toBe('55_PLUS');
    expect(ageGroup(null, '2026-12-23')).toBe('UNKNOWN');
  });
});
