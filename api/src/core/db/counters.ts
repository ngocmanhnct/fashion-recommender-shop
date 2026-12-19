import mongoose, { Schema } from 'mongoose';

interface Counter {
  _id: string;
  seq: number;
}

const CounterModel = mongoose.model<Counter>(
  'Counter',
  new Schema<Counter>({ _id: String, seq: Number }, { versionKey: false }),
  'counters'
);

/**
 * Sinh mã số nguyên tăng dần cho 1 collection (thay AUTO_INCREMENT của MySQL). Chạy ngoài giao
 * dịch đang mở (giống AUTO_INCREMENT không quay lui) để 2 giao dịch đồng thời không xung đột ghi
 * trên cùng bộ đếm.
 */
export async function nextId(name: string, count = 1): Promise<number> {
  const doc = await CounterModel.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: 'after', session: null }
  ).lean();
  return doc!.seq - count + 1;
}
