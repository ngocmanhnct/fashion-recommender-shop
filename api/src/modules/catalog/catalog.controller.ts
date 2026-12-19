import type { Request, Response } from 'express';
import { currentAccountId } from '../../core/auth/guards.js';
import { AppError } from '../../core/http/errors.js';
import {
  boolParam,
  enumParam,
  optionalInt,
  optionalString,
  pageParams,
} from '../../core/http/page.js';
import { idParam, parseBody } from '../../core/http/validate.js';
import { viewService } from '../activity/view.service.js';
import {
  nameSchema,
  productCreateSchema,
  productUpdateSchema,
  variantSchema,
} from './catalog.schemas.js';
import { catalogService, PRODUCT_SORTS } from './catalog.service.js';
import { productService } from './product.service.js';
import { taxonomyService } from './taxonomy.service.js';

function intOr(req: Request, name: string, fallback: number): number {
  return optionalInt(req, name) ?? fallback;
}

/** API công khai: danh mục, thương hiệu, sản phẩm (US-01–US-03). */
export const catalogController = {
  async categories(_req: Request, res: Response) {
    res.json(await taxonomyService.categories());
  },
  async brands(_req: Request, res: Response) {
    res.json(await taxonomyService.brands());
  },
  async search(req: Request, res: Response) {
    res.json(
      await catalogService.search({
        keyword: optionalString(req, 'keyword'),
        categoryId: optionalInt(req, 'categoryId'),
        brandId: optionalInt(req, 'brandId'),
        minPrice: optionalInt(req, 'minPrice'),
        maxPrice: optionalInt(req, 'maxPrice'),
        minRating: optionalInt(req, 'minRating'),
        sort: enumParam(req, 'sort', PRODUCT_SORTS, 'POPULAR')!,
        page: intOr(req, 'page', 0),
        size: intOr(req, 'size', 20),
      })
    );
  },
  async suggestions(req: Request, res: Response) {
    res.json(await catalogService.suggestions(optionalString(req, 'keyword')));
  },
  async detail(req: Request, res: Response) {
    res.json(await catalogService.getDetail(idParam(req)));
  },
  async related(req: Request, res: Response) {
    res.json(await catalogService.related(idParam(req)));
  },
  async boughtTogether(req: Request, res: Response) {
    const raw = req.query.productIds;
    const parts = (Array.isArray(raw) ? raw : raw === undefined ? [] : [raw])
      .flatMap((v) => String(v).split(','))
      .map((v) => v.trim())
      .filter(Boolean);
    const ids = parts.map(Number);
    if (ids.some((id) => !Number.isSafeInteger(id))) {
      throw new AppError(400, 'Giá trị của tham số productIds không hợp lệ');
    }
    res.json(await catalogService.boughtTogether(ids));
  },
  async recordView(req: Request, res: Response) {
    await viewService.recordView(currentAccountId(req), idParam(req));
    res.status(204).end();
  },
};

/** API quản trị: danh mục, thương hiệu, sản phẩm, biến thể (US-16). */
export const catalogAdminController = {
  async createCategory(req: Request, res: Response) {
    res.status(201).json(await taxonomyService.createCategory(parseBody(nameSchema, req).name));
  },
  async renameCategory(req: Request, res: Response) {
    res.json(await taxonomyService.renameCategory(idParam(req), parseBody(nameSchema, req).name));
  },
  async deleteCategory(req: Request, res: Response) {
    await taxonomyService.deleteCategory(idParam(req));
    res.status(204).end();
  },
  async createBrand(req: Request, res: Response) {
    res.status(201).json(await taxonomyService.createBrand(parseBody(nameSchema, req).name));
  },
  async renameBrand(req: Request, res: Response) {
    res.json(await taxonomyService.renameBrand(idParam(req), parseBody(nameSchema, req).name));
  },
  async deleteBrand(req: Request, res: Response) {
    await taxonomyService.deleteBrand(idParam(req));
    res.status(204).end();
  },
  async searchProducts(req: Request, res: Response) {
    const { page, size } = pageParams(req);
    res.json(
      await productService.search(
        optionalString(req, 'keyword'),
        optionalInt(req, 'categoryId'),
        boolParam(req, 'includeDeleted', false),
        page,
        size
      )
    );
  },
  async getProduct(req: Request, res: Response) {
    res.json(await productService.get(idParam(req)));
  },
  async createProduct(req: Request, res: Response) {
    res.status(201).json(await productService.create(parseBody(productCreateSchema, req)));
  },
  async updateProduct(req: Request, res: Response) {
    res.json(await productService.update(idParam(req), parseBody(productUpdateSchema, req)));
  },
  async deleteProduct(req: Request, res: Response) {
    await productService.delete(idParam(req));
    res.status(204).end();
  },
  async addVariant(req: Request, res: Response) {
    res
      .status(201)
      .json(await productService.addVariant(idParam(req), parseBody(variantSchema, req)));
  },
  async updateVariant(req: Request, res: Response) {
    res.json(
      await productService.updateVariant(
        idParam(req),
        idParam(req, 'variantId'),
        parseBody(variantSchema, req)
      )
    );
  },
  async deleteVariant(req: Request, res: Response) {
    await productService.deleteVariant(idParam(req), idParam(req, 'variantId'));
    res.status(204).end();
  },
};
