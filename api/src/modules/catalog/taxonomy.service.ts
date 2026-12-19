import { ConflictError, NotFoundError } from '../../core/http/errors.js';
import { fold, nfc } from '../../core/text/normalize.js';
import { isDuplicateKey } from '../auth/auth.service.js';
import type { Brand, Category } from './catalog.model.js';
import { productRepository, taxonomyRepository as repo } from './catalog.repository.js';
import { toBrandResponse, toCategoryResponse } from './product.mapper.js';

const DUP_CATEGORY = 'Tên danh mục đã tồn tại';
const DUP_BRAND = 'Tên thương hiệu đã tồn tại';

async function guardDuplicate<T>(message: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (isDuplicateKey(err)) throw new ConflictError(message);
    throw err;
  }
}

/** Danh mục, thương hiệu (US-16). Tên trùng so bỏ dấu, không phân biệt hoa thường. */
export const taxonomyService = {
  async categories() {
    return (await repo.categories()).map(toCategoryResponse);
  },
  async brands() {
    return (await repo.brands()).map((b) => toBrandResponse(b)!);
  },

  async getCategory(id: number): Promise<Category> {
    const c = await repo.findCategory(id);
    if (!c) throw new NotFoundError('Không tìm thấy danh mục');
    return c;
  },
  async getBrand(id: number): Promise<Brand> {
    const b = await repo.findBrand(id);
    if (!b) throw new NotFoundError('Không tìm thấy thương hiệu');
    return b;
  },

  async createCategory(name: string) {
    const trimmed = nfc(name.trim());
    if (await repo.findCategoryByKey(fold(trimmed))) throw new ConflictError(DUP_CATEGORY);
    return toCategoryResponse(
      await guardDuplicate(DUP_CATEGORY, () => repo.createCategory(trimmed))
    );
  },
  async renameCategory(id: number, name: string) {
    await this.getCategory(id);
    const trimmed = nfc(name.trim());
    const other = await repo.findCategoryByKey(fold(trimmed));
    if (other && other._id !== id) throw new ConflictError(DUP_CATEGORY);
    return toCategoryResponse(
      (await guardDuplicate(DUP_CATEGORY, () => repo.renameCategory(id, trimmed)))!
    );
  },
  async deleteCategory(id: number) {
    await this.getCategory(id);
    if (await productRepository.existsByCategory(id)) {
      throw new ConflictError('Danh mục còn sản phẩm, không xóa được');
    }
    await repo.deleteCategory(id);
  },

  async createBrand(name: string) {
    const trimmed = nfc(name.trim());
    if (await repo.findBrandByKey(fold(trimmed))) throw new ConflictError(DUP_BRAND);
    return toBrandResponse(await guardDuplicate(DUP_BRAND, () => repo.createBrand(trimmed)));
  },
  async renameBrand(id: number, name: string) {
    await this.getBrand(id);
    const trimmed = nfc(name.trim());
    const other = await repo.findBrandByKey(fold(trimmed));
    if (other && other._id !== id) throw new ConflictError(DUP_BRAND);
    return toBrandResponse((await guardDuplicate(DUP_BRAND, () => repo.renameBrand(id, trimmed)))!);
  },
  async deleteBrand(id: number) {
    await this.getBrand(id);
    if (await productRepository.existsByBrand(id)) {
      throw new ConflictError('Thương hiệu còn sản phẩm, không xóa được');
    }
    await repo.deleteBrand(id);
  },
};
