import { Router } from 'express';
import { requireRole } from '../../core/auth/guards.js';
import { catalogAdminController as a, catalogController as c } from './catalog.controller.js';

/** /api: danh mục, thương hiệu công khai. */
export const taxonomyRouter = Router();
taxonomyRouter.get('/categories', c.categories);
taxonomyRouter.get('/brands', c.brands);

/** /api/products: công khai, trừ ghi lượt xem (chỉ CUSTOMER). */
export const productRouter = Router();
productRouter.get('/', c.search);
productRouter.get('/suggestions', c.suggestions);
productRouter.get('/bought-together', c.boughtTogether);
productRouter.get('/:id', c.detail);
productRouter.get('/:id/related', c.related);
productRouter.post('/:id/views', requireRole('CUSTOMER'), c.recordView);

/** /api/admin/categories. */
export const categoryAdminRouter = Router();
categoryAdminRouter.post('/', a.createCategory);
categoryAdminRouter.put('/:id', a.renameCategory);
categoryAdminRouter.delete('/:id', a.deleteCategory);

/** /api/admin/brands. */
export const brandAdminRouter = Router();
brandAdminRouter.post('/', a.createBrand);
brandAdminRouter.put('/:id', a.renameBrand);
brandAdminRouter.delete('/:id', a.deleteBrand);

/** /api/admin/products. */
export const productAdminRouter = Router();
productAdminRouter.get('/', a.searchProducts);
productAdminRouter.get('/:id', a.getProduct);
productAdminRouter.post('/', a.createProduct);
productAdminRouter.put('/:id', a.updateProduct);
productAdminRouter.delete('/:id', a.deleteProduct);
productAdminRouter.post('/:id/variants', a.addVariant);
productAdminRouter.put('/:id/variants/:variantId', a.updateVariant);
productAdminRouter.delete('/:id/variants/:variantId', a.deleteVariant);
