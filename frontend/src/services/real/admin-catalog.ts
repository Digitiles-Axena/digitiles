import { z } from 'zod';
import { realApi, notImplemented } from './http';
import { BackendCategory, BackendDeleted, BackendProduct, BackendProductPage } from './schemas';
import type { CategoryPatch, ProductPatch } from './patches';
import { realCatalog, _resetCategoryCache } from './catalog';

export type AdminProductInput = {
  name: string;
  categoryId: number;
  description?: string | null;
  sku?: string | null;
  brand?: string | null;
  size?: string | null;
  finish?: string | null;
  imageUrl?: string | null;
  sqftPerBox?: number | null;
};

const BackendProductPlain = BackendProduct.partial({ listings: true });

export const realAdminCatalog = {
  /** Categories and brands for the admin catalogue screen. Attributes do not exist in the backend. */
  async catalog() {
    const [cats, brands] = await Promise.all([realCatalog.categories(), realCatalog.brands()]);
    return { categories: cats.items, brands: brands.items, attributes: [] };
  },
  async addCategory(body: { slug: string; nameBn: string; nameEn: string }) {
    const c = await realApi('/admin/categories', BackendCategory, {
      method: 'POST',
      body: { name: body.nameEn || body.nameBn, description: body.nameBn || undefined },
      auth: true,
    });
    _resetCategoryCache();
    return (await realCatalog.categories()).items.find((x) => x.id === String(c.id))!;
  },
  /** Brand is a free-text field on a product in the backend, not its own record. */
  addBrand: async (_b: { name: string; origin: string; verified: boolean }): Promise<never> => {
    throw notImplemented('Brand management');
  },
  /** Raw backend rows for the management lists (the mapped ones lose description, sku and category ids). */
  rawCategories: () => realApi('/categories', z.array(BackendCategory)),
  rawProducts: async () => (await realApi('/products', BackendProductPage, { query: { limit: 100 } })).items,
  async updateCategory(id: number, b: CategoryPatch) {
    const r = await realApi(`/admin/categories/${id}`, BackendCategory, {
      method: 'PATCH',
      body: b,
      auth: true,
    });
    _resetCategoryCache();
    return r;
  },
  async deleteCategory(id: number) {
    const r = await realApi(`/admin/categories/${id}`, BackendDeleted, { method: 'DELETE', auth: true });
    _resetCategoryCache();
    return r;
  },
  createProduct: (b: AdminProductInput) =>
    realApi('/admin/products', BackendProductPlain, { method: 'POST', body: b, auth: true }),
  updateProduct: (id: number, b: ProductPatch) =>
    realApi(`/admin/products/${id}`, BackendProductPlain, { method: 'PATCH', body: b, auth: true }),
  deleteProduct: (id: number) =>
    realApi(`/admin/products/${id}`, BackendDeleted, { method: 'DELETE', auth: true }),
};
