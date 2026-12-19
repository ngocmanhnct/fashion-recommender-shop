import mongoose from 'mongoose';
import { logger } from '../logger.js';

// Mọi thao tác Mongoose chạy trong connection.transaction() tự dùng session của giao dịch
// (AsyncLocalStorage), không phải truyền session qua từng repository.
mongoose.set('transactionAsyncLocalStorage', true);
mongoose.set('strictQuery', true);

/** Kết nối MongoDB và tạo index của mọi model đã khai báo. */
export async function connectMongo(uri: string): Promise<void> {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 30_000 });
  await mongoose.connection.syncIndexes();
  logger.info({ db: mongoose.connection.name }, 'Đã kết nối MongoDB');
}

/** Đóng kết nối. */
export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}
