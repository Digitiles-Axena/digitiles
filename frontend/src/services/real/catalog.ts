import type { ProductCard, ProductQuery } from '@/contracts';
import { ApiError } from '../http';
import { realApi } from './http';
import { BackendCategory, BackendProduct, BackendProductPage } from './schemas';
import { z } from 'zod';
import { categoryNameFor, mapBrand, mapCategory, mapProductCard, mapProductDetail, toTaka } from './mappers';

const Categories = z.array(BackendCategory);

let catCache: { at: number; items: BackendCategory[] } | null = null;
async function backendCategories(): Promise<BackendCategory[]> {
  if (catCache && Date.now() - catCache.at < 60_000) return catCache.items;
  const items = await realApi('/categories', Categories);
  catCache = { at: Date.now(), items };
  return items;
}
export const _resetCategoryCache = () => {
  catCache = null;
};

const facet = (vals: string[]) =>
  Object.entries(
    vals.filter(Boolean).reduce<Record<string, number>>((m, v) => ({ ...m, [v]: (m[v] ?? 0) + 1 }), {}),
  )
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);

/** Filters the backend cannot do are applied here, on up to 100 products (fine for a small catalogue). */
const hasClientFilters = (q: ProductQuery) =>
  !!(
    q.size?.length ||
    q.finish?.length ||
    q.inStock ||
    (q.brand?.length ?? 0) > 1 ||
    (q.sort && q.sort !== 'relevance')
  );

export function sortProducts(items: BackendProduct[], sort?: ProductQuery['sort']): BackendProduct[] {
  const price = (p: BackendProduct) => p.lowestPrice ?? Number.POSITIVE_INFINITY;
  const copy = [...items];
  if (sort === 'price_asc') copy.sort((a, b) => price(a) - price(b));
  else if (sort === 'price_desc') copy.sort((a, b) => (b.lowestPrice ?? -1) - (a.lowestPrice ?? -1));
  else if (sort === 'newest' || sort === 'trending')
    copy.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  return copy;
}

export const realCatalog = {
  async categories() {
    return { items: (await backendCategories()).map(mapCategory) };
  },

  /** The backend has no brands endpoint; brands are the distinct values on the first 100 products. */
  async brands() {
    const page = await realApi('/products', BackendProductPage, { query: { limit: 100 } });
    const names = [...new Set(page.items.map((p) => p.brand).filter((b): b is string => !!b))].sort();
    return { items: names.map(mapBrand) };
  },

  async products(q: ProductQuery = {}) {
    const pageNo = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    let categoryName: string | undefined;
    if (q.category) {
      categoryName = categoryNameFor(q.category, await backendCategories());
      if (!categoryName) return { items: [], page: pageNo, pageSize, total: 0, facets: emptyFacets() };
    }
    const local = hasClientFilters(q);
    const page = await realApi('/products', BackendProductPage, {
      query: {
        q: q.q,
        category: categoryName,
        brand: q.brand?.length === 1 ? q.brand[0] : undefined,
        // ProductQuery prices are paisa; the backend takes taka.
        minPrice: q.priceMin ? toTaka(q.priceMin) : undefined,
        maxPrice: q.priceMax ? toTaka(q.priceMax) : undefined,
        page: local ? 1 : pageNo,
        limit: local ? 100 : Math.min(pageSize, 100),
      },
    });

    let items = page.items;
    let total = page.total;
    if (local) {
      items = items.filter(
        (p) =>
          (!q.size?.length || (p.size && q.size.includes(p.size))) &&
          (!q.finish?.length || (p.finish && q.finish.includes(p.finish))) &&
          (!q.inStock || p.listings.some((l) => l.availability === 'IN_STOCK')) &&
          (!q.brand || q.brand.length <= 1 || (p.brand && q.brand.includes(p.brand))),
      );
      items = sortProducts(items, q.sort);
      total = items.length;
      items = items.slice((pageNo - 1) * pageSize, pageNo * pageSize);
    }
    const facets = {
      brands: facet(page.items.map((p) => p.brand ?? '')),
      sizes: facet(page.items.map((p) => p.size ?? '')),
      finishes: facet(page.items.map((p) => p.finish ?? '')),
      colours: [],
      origins: [],
    };
    return { items: items.map(mapProductCard), page: pageNo, pageSize, total, facets };
  },

  async product(slug: string) {
    const id = Number(slug);
    if (!Number.isInteger(id) || id <= 0)
      throw new ApiError('NOT_FOUND', 404, { bn: 'পাওয়া যায়নি।', en: 'Product not found.' });
    const p = await realApi(`/products/${id}`, BackendProduct);
    const cats = await backendCategories();
    const cat = cats.find((c) => c.id === p.categoryId) ?? p.category;
    if (!cat) throw new ApiError('NOT_FOUND', 404, { bn: 'পাওয়া যায়নি।', en: 'Category not found.' });
    const sameCategory = await realApi('/products', BackendProductPage, {
      query: { category: cat.name, limit: 5 },
    }).catch(() => null);
    const related: ProductCard[] = (sameCategory?.items ?? [])
      .filter((x) => x.id !== p.id)
      .slice(0, 4)
      .map(mapProductCard);
    return mapProductDetail(p, mapCategory(cat), related);
  },

  async trending() {
    const page = await realApi('/products', BackendProductPage, { query: { limit: 8 } });
    return { items: page.items.map(mapProductCard) };
  },

  /** Typeahead over product names; categories come from the cached category list. */
  async suggest(q: string) {
    const term = q.trim();
    if (!term) return { items: [] };
    const [page, cats] = await Promise.all([
      realApi('/products', BackendProductPage, { query: { q: term, limit: 5 } }),
      backendCategories(),
    ]);
    const catHits = cats
      .filter((c) => c.name.toLowerCase().includes(term.toLowerCase()))
      .map((c) => ({
        kind: 'category' as const,
        label: c.name,
        href: `/marketplace?category=${mapCategory(c).slug}`,
      }));
    const prodHits = page.items.map((p) => ({
      kind: 'product' as const,
      label: p.name,
      href: `/marketplace/${p.id}`,
    }));
    return { items: [...catHits, ...prodHits] };
  },
};

function emptyFacets() {
  return { brands: [], sizes: [], finishes: [], colours: [], origins: [] };
}
