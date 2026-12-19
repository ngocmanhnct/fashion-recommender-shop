import { env } from '../config/env.js';
import { logger } from '../core/logger.js';

/** 1 gợi ý của ml-service. */
export interface MlSuggestion {
  productId: number;
  score: number;
  reason: string;
  source: string;
}

/** Thân request gợi ý theo khảo sát. */
export interface MlSurveyRequest {
  categoryIds: number[];
  brandId: number | null;
  priceMin: number;
  priceMax: number | null;
  style: string | null;
  minRating: number | null;
  gender: string | null;
  keywords: string | null;
  excludeProductIds: number[];
  limit: number;
}

/** Test: thay hàm gọi ml-service. */
let override: ((path: string, body?: unknown) => Promise<MlSuggestion[] | null>) | null = null;
export function setMlOverride(
  fn: ((path: string, body?: unknown) => Promise<MlSuggestion[] | null>) | null
): void {
  override = fn;
}

async function call(what: string, path: string, body?: unknown): Promise<MlSuggestion[] | null> {
  if (override) return override(path, body);
  if (!env.ML_SERVICE_ENABLED || env.NODE_ENV === 'test') return null;
  try {
    const res = await fetch(`${env.ML_SERVICE_URL.replace(/\/+$/, '')}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(env.ML_SERVICE_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as MlSuggestion[];
  } catch (err) {
    logger.warn(
      `Không gọi được ml-service (${what}), dùng gợi ý theo quy tắc: ${(err as Error).message}`
    );
    return null;
  }
}

/**
 * Gọi nội bộ sang ml-service (FastAPI). Trình duyệt không bao giờ gọi thẳng ml-service. Lỗi, quá
 * hạn (ML_SERVICE_TIMEOUT_MS) hoặc tắt (ML_SERVICE_ENABLED=false) thì trả null để dùng quy tắc.
 */
export const mlServiceClient = {
  related(productId: number, limit: number) {
    return call('sản phẩm liên quan', `/recommendations/related/${productId}?limit=${limit}`);
  },
  forSurvey(request: MlSurveyRequest) {
    return call('gợi ý theo khảo sát', '/recommendations/survey', request);
  },
  boughtTogether(productIds: number[], limit: number) {
    return call('thường được mua cùng', '/recommendations/bought-together', { productIds, limit });
  },
};
