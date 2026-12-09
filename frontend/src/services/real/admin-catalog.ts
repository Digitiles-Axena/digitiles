import { realApi, notImplemented } from './http';
import { BackendCategory, BackendDeleted, BackendProduct } from './schemas';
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
  updateCategory: (id: number, b: { name?: string; description?: string | null }) =>
    realApi(`/admin/categories/${id}`, BackendCategory, { method: 'PATCH', body: b, auth: true }),
  deleteCategory: (id: number) =>
    realApi(`/admin/categories/${id}`, BackendDeleted, { method: 'DELETE', auth: true }),
  createProduct: (b: AdminProductInput) =>
    realApi('/admin/products', BackendProductPlain, { method: 'POST', body: b, auth: true }),
  updateProduct: (id: number, b: Partial<AdminProductInput>) =>
    realApi(`/admin/products/${id}`, BackendProductPlain, { method: 'PATCH', body: b, auth: true }),
  deleteProduct: (id: number) =>
    realApi(`/admin/products/${id}`, BackendDeleted, { method: 'DELETE', auth: true }),
};
