import type { Router } from 'express';
import { addressRouter } from './modules/address/address.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { cartRouter } from './modules/cart/cart.routes.js';
import {
  brandAdminRouter,
  categoryAdminRouter,
  productAdminRouter,
  productRouter,
  taxonomyRouter,
} from './modules/catalog/catalog.routes.js';
import { customerAdminRouter } from './modules/customer/customer.routes.js';
import { dashboardAdminRouter } from './modules/dashboard/dashboard.routes.js';
import { orderAdminRouter, orderRouter } from './modules/order/order.routes.js';
import { paymentRouter } from './modules/payment/payment.routes.js';
import {
  recommendationAdminRouter,
  recommendationRouter,
} from './modules/recommendation/recommendation.routes.js';
import { productReviewRouter, reviewRouter } from './modules/review/review.routes.js';
import { campaignAdminRouter, segmentAdminRouter } from './modules/segment/segment.routes.js';
import { surveyRouter } from './modules/survey/survey.routes.js';
import { voucherAdminRouter, voucherRouter } from './modules/voucher/voucher.routes.js';
import { wishlistRouter } from './modules/wishlist/wishlist.routes.js';

/** Router không thuộc /api/admin (mỗi route tự khai quyền). */
export function publicRouters(): [string, Router][] {
  return [
    ['/api/auth', authRouter],
    ['/api', taxonomyRouter],
    ['/api/products/:productId/reviews', productReviewRouter],
    ['/api/products', productRouter],
    ['/api/reviews', reviewRouter],
    ['/api/wishlist', wishlistRouter],
    ['/api/survey', surveyRouter],
    ['/api/recommendations', recommendationRouter],
    ['/api/cart', cartRouter],
    ['/api/addresses', addressRouter],
    ['/api/orders', orderRouter],
    ['/api/payments/vnpay', paymentRouter],
    ['/api/vouchers', voucherRouter],
  ];
}

/** Router gắn dưới /api/admin (đã chặn ADMIN ở chỗ gắn). */
export function adminRouters(): [string, Router][] {
  return [
    ['/categories', categoryAdminRouter],
    ['/brands', brandAdminRouter],
    ['/products', productAdminRouter],
    ['/orders', orderAdminRouter],
    ['/vouchers', voucherAdminRouter],
    ['/recommendations', recommendationAdminRouter],
    ['/customers', customerAdminRouter],
    ['/segments', segmentAdminRouter],
    ['/campaigns', campaignAdminRouter],
    ['/dashboard', dashboardAdminRouter],
  ];
}
