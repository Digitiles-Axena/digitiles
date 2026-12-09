import { z } from 'zod';
import {
  Brand,
  Category,
  Facets,
  Partner,
  ProductCard,
  ProductDetail,
  Professional,
  Review,
  SearchSuggestion,
  paged,
  type ProductQuery,
} from '@/contracts';
import { api, items } from './http';
import { isReal } from './real/config';
import { realCatalog } from './real/catalog';

export const ProductList = paged(ProductCard).extend({ facets: Facets });
export type ProductList = z.infer<typeof ProductList>;
export const PartnerStorefront = z.object({
  partner: Partner,
  products: z.array(ProductCard),
  reviews: z.array(Review),
});
export const ProfessionalProfile = z.object({ professional: Professional, reviews: z.array(Review) });

export const catalogService = {
  categories: () =>
    isReal('catalog') ? realCatalog.categories() : api('/catalog/categories', items(Category)),
  brands: () => (isReal('catalog') ? realCatalog.brands() : api('/catalog/brands', items(Brand))),
  products: (q: ProductQuery = {}) =>
    isReal('catalog')
      ? realCatalog.products(q)
      : api('/catalog/products', ProductList, { query: q as Record<string, string> }),
  product: (slug: string) =>
    isReal('catalog')
      ? realCatalog.product(slug)
      : api(`/catalog/products/${encodeURIComponent(slug)}`, ProductDetail),
  trending: () => (isReal('catalog') ? realCatalog.trending() : api('/catalog/trending', items(ProductCard))),
  suggest: (q: string) =>
    isReal('catalog')
      ? realCatalog.suggest(q)
      : api('/search/suggest', items(SearchSuggestion), { query: { q } }),
  imageSearch: (name: string) =>
    api('/search/image', z.object({ status: z.enum(['staged', 'ok']), items: z.array(ProductCard) }), {
      method: 'POST',
      body: { name },
    }),
};

export const directoryService = {
  partners: (q: { type?: string; district?: string; q?: string; page?: number; pageSize?: number } = {}) =>
    api('/partners', paged(Partner), { query: q }),
  partner: (slug: string) => api(`/partners/${encodeURIComponent(slug)}`, PartnerStorefront),
  partnerContact: (id: string) =>
    api(
      `/partners/${id}/contact`,
      z.object({ contact: z.object({ phone: z.string(), email: z.string() }).nullable() }),
    ),
  professionals: (q: { profession?: string; district?: string; q?: string; page?: number } = {}) =>
    api('/professionals', paged(Professional), { query: q }),
  professional: (slug: string) => api(`/professionals/${encodeURIComponent(slug)}`, ProfessionalProfile),
  reviews: (targetType: string, targetId: string) =>
    api('/reviews', items(Review), { query: { targetType, targetId } }),
};
