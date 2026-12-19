import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, inject } from 'vitest';
import { setNow } from '../src/core/time/clock.js';
import { resetLoginAttempts } from '../src/modules/auth/login-attempts.js';

process.env.NODE_ENV = 'test';

// Mỗi file test 1 CSDL riêng trên cùng replica set, nên các file chạy song song không đụng nhau.
beforeAll(async () => {
  const uri = new URL(inject('mongoUri'));
  uri.pathname = `/t_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  // Nạp app để mọi model được khai báo trước khi tạo collection, index.
  await import('../src/app.js');
  await mongoose.connect(uri.toString());
  await Promise.all(Object.values(mongoose.models).map((m) => m.createCollection()));
  await mongoose.connection.syncIndexes();
});

beforeEach(async () => {
  setNow(null);
  resetLoginAttempts();
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
