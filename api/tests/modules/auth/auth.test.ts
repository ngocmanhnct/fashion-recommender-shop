import { describe, expect, it } from 'vitest';
import { setNow } from '../../../src/core/time/clock.js';
import { api, bearer, createAdmin, createCustomer } from '../../helpers.js';

const valid = { email: 'An@Test.VN ', password: 'matkhau123', fullName: 'Nguyễn Văn An' };

describe('POST /api/auth/register', () => {
  it('tạo khách hàng, email chữ thường, trả token', async () => {
    const res = await api().post('/api/auth/register').send(valid).expect(201);
    expect(res.body.tokenType).toBe('Bearer');
    expect(res.body.expiresIn).toBe(86400);
    expect(res.body.account).toMatchObject({ email: 'an@test.vn', role: 'CUSTOMER' });
    const me = await api().get('/api/auth/me').set(bearer(res.body.accessToken)).expect(200);
    expect(me.body.fullName).toBe('Nguyễn Văn An');
  });

  it('email trùng thì 409', async () => {
    await api().post('/api/auth/register').send(valid).expect(201);
    const res = await api()
      .post('/api/auth/register')
      .send({ ...valid, email: 'an@test.vn' })
      .expect(409);
    expect(res.body).toMatchObject({ status: 409, title: 'Conflict' });
  });

  it('dữ liệu sai thì 400 kèm errors theo trường', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ email: 'sai', password: 'abcdefgh', fullName: ' ' })
      .expect(400);
    expect(res.body.detail).toBe('Dữ liệu không hợp lệ');
    expect(res.body.errors).toEqual({
      email: 'Email không đúng định dạng',
      password: 'Mật khẩu phải có ít nhất 1 chữ cái và 1 chữ số',
      fullName: 'Họ và tên không được để trống',
    });
  });

  it('không nhận vai trò từ request', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ ...valid, role: 'ADMIN' })
      .expect(201);
    expect(res.body.account.role).toBe('CUSTOMER');
  });
});

describe('POST /api/auth/login', () => {
  it('đúng mật khẩu thì 200, sai thì 401', async () => {
    const c = await createCustomer();
    await api().post('/api/auth/login').send({ email: c.email, password: c.password }).expect(200);
    const res = await api()
      .post('/api/auth/login')
      .send({ email: c.email, password: 'sai12345' })
      .expect(401);
    expect(res.body.detail).toBe('Email hoặc mật khẩu không đúng');
  });

  it('sai 5 lần thì khóa 15 phút, kể cả mật khẩu đúng', async () => {
    const c = await createCustomer();
    for (let i = 0; i < 5; i++) {
      await api()
        .post('/api/auth/login')
        .send({ email: c.email, password: 'sai12345' })
        .expect(401);
    }
    const res = await api()
      .post('/api/auth/login')
      .send({ email: c.email, password: c.password })
      .expect(429);
    expect(res.headers['retry-after']).toBe('900');
    const later = new Date(Date.now() + 16 * 60_000);
    setNow(() => later);
    await api().post('/api/auth/login').send({ email: c.email, password: c.password }).expect(200);
  });
});

describe('phân quyền', () => {
  it('không token 401, token sai 401, admin gọi API admin không bị chặn ở cửa', async () => {
    await api().get('/api/auth/me').expect(401);
    await api().get('/api/auth/me').set(bearer('abc')).expect(401);
    const customer = await createCustomer();
    await api().get('/api/admin/khong-co').set(bearer(customer.token)).expect(403);
    const admin = await createAdmin();
    await api().get('/api/admin/khong-co').set(bearer(admin.token)).expect(404);
  });

  it('health trả UP', async () => {
    expect((await api().get('/actuator/health').expect(200)).body).toEqual({ status: 'UP' });
  });
});

describe('hồ sơ và mật khẩu', () => {
  it('sửa hồ sơ', async () => {
    const c = await createCustomer();
    const res = await api()
      .put('/api/auth/me')
      .set(bearer(c.token))
      .send({ fullName: 'Tên Mới', gender: 'FEMALE', birthdate: '2000-01-02' })
      .expect(200);
    expect(res.body).toMatchObject({
      fullName: 'Tên Mới',
      gender: 'FEMALE',
      birthdate: '2000-01-02',
    });
  });

  it('đổi mật khẩu: sai mật khẩu hiện tại 400, đúng thì 204 và đăng nhập bằng mật khẩu mới', async () => {
    const c = await createCustomer();
    await api()
      .put('/api/auth/me/password')
      .set(bearer(c.token))
      .send({ currentPassword: 'sai', newPassword: 'moimoi123' })
      .expect(400);
    await api()
      .put('/api/auth/me/password')
      .set(bearer(c.token))
      .send({ currentPassword: c.password, newPassword: 'moimoi123' })
      .expect(204);
    await api().post('/api/auth/login').send({ email: c.email, password: 'moimoi123' }).expect(200);
  });

  it('quên mật khẩu luôn 202; mã sai thì 400', async () => {
    await api().post('/api/auth/forgot-password').send({ email: 'khongco@test.vn' }).expect(202);
    const res = await api()
      .post('/api/auth/reset-password')
      .send({ token: 'abc', newPassword: 'moimoi123' })
      .expect(400);
    expect(res.body.detail).toContain('Liên kết đặt lại mật khẩu không hợp lệ');
  });
});
