// Chụp ảnh giao diện cho luận văn và slide (chạy 1 lần trên GitHub Actions, nhánh tạm).
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = 'http://localhost:3000';
const API = 'http://localhost:8080';
const OUT = process.env.OUT_DIR;
mkdirSync(OUT, { recursive: true });
const DEMO = { email: 'demo.vip@mophong.test', password: process.env.SIM_DEMO_PASSWORD };
const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}
const login = async (u) => (await api('POST', '/api/auth/login', null, u)).accessToken;
const fmt = (d) => d.toISOString().slice(0, 19);

const adminToken = await login(ADMIN);
const demoToken = await login(DEMO);

// Mã giảm giá để chụp trang thanh toán
const now = Date.now();
try {
  await api('POST', '/api/admin/vouchers', adminToken, {
    code: 'GIAM10', discountType: 'PERCENT', discountValue: 10, minOrderAmount: 200000,
    maxDiscountAmount: 100000, validFrom: fmt(new Date(now - 86400000)),
    validUntil: fmt(new Date(now + 30 * 86400000)), usageLimitTotal: 100, usageLimitPerAccount: 1,
  });
} catch (e) { console.log('voucher:', e.message); }

// Sản phẩm cho trang chi tiết: váy có ảnh thật, có màu và cỡ
async function pick(keyword, needVariation) {
  const page = await api('GET', `/api/products?keyword=${encodeURIComponent(keyword)}&size=24`);
  for (const card of page.content) {
    if (!card.inStock) continue;
    const p = await api('GET', `/api/products/${card.id}`);
    if (!p.imageUrls?.length || p.imageUrls[0].includes('anh-danh-muc')) continue;
    if (needVariation && !p.variationName1) continue;
    return p;
  }
  throw new Error('không tìm thấy ' + keyword);
}
const dress = await pick('dress', true);
const bag = await pick('bag', false);
console.log('dress', dress.id, dress.name, '| bag', bag.id, bag.name);

// Giỏ của khách demo: bỏ hết rồi thêm túi (để trang chủ có hàng "Vì bạn vừa thêm vào giỏ")
const cart = await api('GET', '/api/cart', demoToken);
for (const item of cart.items ?? []) {
  await api('DELETE', `/api/cart/items/${item.variantId}`, demoToken).catch((e) => console.log(e.message));
}
const addresses = await api('GET', '/api/addresses', demoToken);
if (!addresses.length) {
  await api('POST', '/api/addresses', demoToken, {
    recipientName: 'Khách demo', phone: '0901234567',
    addressDetail: '1 Võ Văn Ngân, Thủ Đức, TP.HCM', isDefault: true,
  });
}

const browser = await chromium.launch();

async function newPage(opts, user) {
  const ctx = await browser.newContext({ locale: 'vi-VN', ...opts });
  await ctx.addInitScript(() => sessionStorage.setItem('fashionshop.survey-later', '1'));
  const page = await ctx.newPage();
  await page.goto(BASE + '/login');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(user.password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.waitForLoadState('networkidle');
  return page;
}
async function scrollAll(page) {
  const h = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < h; y += 400) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await sleep(150);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(500);
}
async function shot(page, name, full = true) {
  await page.waitForLoadState('networkidle');
  if (full) await scrollAll(page);
  await sleep(1500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: full, animations: 'disabled' });
  console.log('đã chụp', name);
}

const desk = { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 };
const page = await newPage(desk, DEMO);

// Chi tiết sản phẩm
await page.goto(`${BASE}/products/${dress.id}`);
await shot(page, 'san-pham', false);
await shot(page, 'san-pham-full');

// Thêm túi vào giỏ qua giao diện người dùng thật: dùng API cho chắc
const bagVariant = bag.variants.find((v) => v.stock > 0);
await api('POST', '/api/cart/items', demoToken, { variantId: bagVariant.id, quantity: 1 });
await sleep(12000);
await page.goto(BASE + '/');
await sleep(8000);
await page.reload();
await shot(page, 'trang-chu-full');
await shot(page, 'trang-chu', false);

// Thêm váy vào giỏ rồi thanh toán có mã giảm giá
const dressVariant = dress.variants.find((v) => v.stock > 0);
await api('POST', '/api/cart/items', demoToken, { variantId: dressVariant.id, quantity: 1 });
await page.goto(BASE + '/checkout');
await page.waitForLoadState('networkidle');
await page.locator('#voucher-code').fill('GIAM10');
await page.getByRole('button', { name: 'Áp dụng' }).click();
await sleep(2000);
await shot(page, 'thanh-toan-full');
await shot(page, 'thanh-toan', false);

// Giỏ hàng (có "Thường được mua cùng")
await page.goto(BASE + '/cart');
await shot(page, 'gio-hang-full');

// Điện thoại
const mob = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, DEMO);
await mob.goto(BASE + '/');
await sleep(3000);
await shot(mob, 'dien-thoai', false);
await shot(mob, 'dien-thoai-full');
const heading = mob.getByRole('heading', { name: 'Gợi ý cho bạn' });
await heading.scrollIntoViewIfNeeded();
await mob.evaluate(() => window.scrollBy(0, -150));
await sleep(2500);
await mob.screenshot({ path: `${OUT}/dien-thoai-goi-y.png`, animations: 'disabled' });
console.log('đã chụp dien-thoai-goi-y');

// Quản trị
const adm = await newPage(desk, ADMIN);
await adm.goto(BASE + '/admin');
await sleep(2000);
await shot(adm, 'quan-tri-tong-quan', false);
await shot(adm, 'quan-tri-tong-quan-full');
await adm.goto(BASE + '/admin/segments');
await sleep(2000);
await shot(adm, 'quan-tri-phan-nhom', false);
await shot(adm, 'quan-tri-phan-nhom-full');
await adm.goto(BASE + '/admin/products');
await shot(adm, 'quan-tri-san-pham', false);

await browser.close();
