import mongoose, { Schema } from 'mongoose';

export const ORDER_STATUSES = [
  'PENDING',
  'PROCESSING',
  'SHIPPING',
  'DELIVERED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentMethod = 'ONLINE' | 'COD';
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED';
export const REFUND_STATUSES = ['PROCESSING', 'COMPLETED', 'FAILED'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

/** Thời gian chờ khách thanh toán online trước khi đơn tự hủy (BR-34). */
export const PAYMENT_TIMEOUT_MS = 30 * 60_000;

/** Dòng đơn (nhúng trong đơn), giữ bản sao tên, nhãn, giá lúc đặt (BR-15). */
export interface OrderItem {
  _id: number;
  variantId: number;
  productId: number;
  productNameSnapshot: string;
  variantLabelSnapshot: string | null;
  unitPriceSnapshot: number;
  quantity: number;
  lineTotal: number;
}

/** Lần hoàn tiền của đơn đã thanh toán online rồi bị hủy (BR-28), nhúng trong đơn. */
export interface Refund {
  _id: number;
  status: RefundStatus;
  amount: number;
  idempotencyKey: string;
  retryCount: number;
  initiatedAt: Date;
  completedAt: Date | null;
  failureReason: string | null;
}

/** Đơn hàng (collection orders: "order" là từ khóa ở bản MySQL, giữ tên cũ). */
export interface Order {
  _id: number;
  accountId: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus | null;
  paymentTxnRef: string | null;
  paymentTransactionNo: string | null;
  paidAt: Date | null;
  idempotencyKey: string;
  addressId: number | null;
  recipientNameSnapshot: string;
  phoneSnapshot: string;
  addressDetailSnapshot: string;
  voucherId: number | null;
  voucherCode: string | null;
  discountAmount: number;
  subtotalAmount: number;
  shippingFee: number;
  totalAmount: number;
  items: OrderItem[];
  refund: Refund | null;
  /** Lúc chuyển sang Đã giao (thống kê, RFM). */
  deliveredAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const itemSchema = new Schema<OrderItem>(
  {
    _id: { type: Number, required: true },
    variantId: { type: Number, required: true },
    productId: { type: Number, required: true },
    productNameSnapshot: { type: String, required: true },
    variantLabelSnapshot: { type: String, default: null },
    unitPriceSnapshot: { type: Number, required: true },
    quantity: { type: Number, required: true },
    lineTotal: { type: Number, required: true },
  },
  { versionKey: false }
);

const refundSchema = new Schema<Refund>(
  {
    _id: { type: Number, required: true },
    status: { type: String, enum: REFUND_STATUSES, required: true },
    amount: { type: Number, required: true },
    idempotencyKey: { type: String, required: true },
    retryCount: { type: Number, default: 0 },
    initiatedAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
  },
  { versionKey: false }
);

const orderSchema = new Schema<Order>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    status: { type: String, enum: ORDER_STATUSES, required: true },
    paymentMethod: { type: String, enum: ['ONLINE', 'COD'], required: true },
    paymentStatus: { type: String, enum: ['PENDING', 'PAID', 'FAILED', null], default: null },
    paymentTxnRef: { type: String, default: null },
    paymentTransactionNo: { type: String, default: null },
    paidAt: { type: Date, default: null },
    idempotencyKey: { type: String, required: true },
    addressId: { type: Number, default: null },
    recipientNameSnapshot: { type: String, required: true },
    phoneSnapshot: { type: String, required: true },
    addressDetailSnapshot: { type: String, required: true },
    voucherId: { type: Number, default: null },
    voucherCode: { type: String, default: null },
    discountAmount: { type: Number, default: 0 },
    subtotalAmount: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    items: { type: [itemSchema], default: [] },
    refund: { type: refundSchema, default: null },
    deliveredAt: { type: Date, default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
orderSchema.index({ idempotencyKey: 1 }, { unique: true });
orderSchema.index({ accountId: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ paymentTxnRef: 1 }, { sparse: true });
orderSchema.index(
  { voucherId: 1 },
  { partialFilterExpression: { voucherId: { $type: 'number' } } }
);
orderSchema.index({ createdAt: 1 });
// ml-service hỏi updatedAt mới nhất mỗi vài giây để biết dữ liệu đã đổi.
orderSchema.index({ updatedAt: -1 });
orderSchema.index({ 'refund.status': 1 });
orderSchema.index({ 'items.productId': 1 });

export const OrderModel = mongoose.model<Order>('Order', orderSchema, 'orders');
