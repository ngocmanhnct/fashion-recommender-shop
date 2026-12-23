import { type Order, OrderModel, type OrderItem } from '../src/modules/order/order.model.js';
import {
  AccountSegmentModel,
  CustomerSegmentModel,
  SegmentTrainingModel,
} from '../src/modules/segment/segment.model.js';

let seq = 0;

/** Ghi thẳng 1 đơn vào CSDL (không qua API) để chọn được ngày đặt, trạng thái, số tiền. */
export async function insertOrder(
  accountId: number,
  fields: Partial<Omit<Order, 'items'>> & {
    items?: { productId: number; quantity: number; lineTotal?: number }[];
  } = {}
): Promise<number> {
  const id = 900_000 + ++seq;
  const at = fields.createdAt ?? new Date();
  const items: OrderItem[] = (fields.items ?? []).map((i, n) => ({
    _id: id * 10 + n,
    variantId: i.productId,
    productId: i.productId,
    productNameSnapshot: 'Sản phẩm',
    variantLabelSnapshot: null,
    unitPriceSnapshot: 1_000,
    quantity: i.quantity,
    lineTotal: i.lineTotal ?? i.quantity * 1_000,
  }));
  await OrderModel.create({
    status: 'DELIVERED',
    paymentMethod: 'COD',
    idempotencyKey: `don-test-${id}`,
    recipientNameSnapshot: 'Người nhận',
    phoneSnapshot: '0901234567',
    addressDetailSnapshot: '1 Võ Văn Ngân',
    ...fields,
    _id: id,
    accountId,
    items,
    createdAt: at,
    updatedAt: at,
  });
  return id;
}

/** Ghi 1 lần huấn luyện như ml-service. */
export async function insertTraining(id: number, trainedAt: Date): Promise<void> {
  await SegmentTrainingModel.create({
    _id: id,
    clusterCount: 2,
    elbowClusterCount: 2,
    customerCount: 40,
    silhouette: 0.42,
    logRecencyMean: 3,
    logRecencyStd: 1,
    logFrequencyMean: 1,
    logFrequencyStd: 0.5,
    logMonetaryMean: 13,
    logMonetaryStd: 1,
    trainedAt,
  });
}

/** Ghi 1 nhóm như ml-service. */
export async function insertSegment(id: number, code: string, name: string, modelId = 1) {
  await CustomerSegmentModel.create({
    _id: id,
    modelId,
    code,
    name,
    description: `Mô tả ${name}`,
    centerRecency: 0,
    centerFrequency: 0,
    centerMonetary: 0,
    computedAt: new Date(),
  });
}

/** Xếp khách vào nhóm (ghi đè nhóm cũ) như ml-service. */
export async function assignSegment(
  accountId: number,
  segmentId: number,
  rfm: { recency?: number; frequency?: number; monetary?: number } = {}
) {
  await AccountSegmentModel.updateOne(
    { _id: accountId },
    {
      $set: {
        segmentId,
        rfmRecency: rfm.recency ?? 1,
        rfmFrequency: rfm.frequency ?? 1,
        rfmMonetary: rfm.monetary ?? 1,
        computedAt: new Date(),
      },
    },
    { upsert: true }
  );
}
