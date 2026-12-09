import { z } from 'zod';
import type { Product } from '@/contracts';
import { realApi } from './http';
import { BackendDeleted, BackendMyListing } from './schemas';
import { mapProductDetail, swatchFor, toPaisa, toTaka } from './mappers';

export type { BackendMyListing };
export type ListingInput = {
  productId: number;
  pricePerBox: number;
  availability?: 'IN_STOCK' | 'OUT_OF_STOCK';
};

const Listings = z.array(BackendMyListing);

/** A dealer listing shown through the frontend's PartnerProduct shape (stock = 1 when in stock). */
function listingToProduct(
  l: z.infer<typeof BackendMyListing>,
  categoryId = '',
): Product & { stock: number; missing: string[] } {
  const detail = mapProductDetail(
    {
      id: l.product.id,
      categoryId: Number(categoryId) || 0,
      name: l.product.name,
      brand: l.product.brand ?? null,
      size: l.product.size ?? null,
      finish: l.product.finish ?? null,
      sqftPerBox: l.product.sqftPerBox ?? null,
      listings: [],
      lowestPrice: l.pricePerBox,
    },
    { id: categoryId, slug: '', name: { bn: '', en: '' }, group: 'tiles', swatch: swatchFor(l.product.id) },
    [],
  );
  const product: Product = {
    ...detail.product,
    id: String(l.id), // the listing id, so PATCH/DELETE target the right record
    status: l.availability === 'IN_STOCK' ? 'published' : 'unpublished',
    partnerId: '',
  };
  product.variants[0]!.pricePerBox = toPaisa(l.pricePerBox);
  return { ...product, stock: l.availability === 'IN_STOCK' ? 1 : 0, missing: [] };
}

export const realListings = {
  /** Raw rows, with listing and product ids, for the edit/delete screen. */
  raw: () => realApi('/partner/listings', Listings, { auth: true }),
  async list(status?: string) {
    const rows = await realApi('/partner/listings', Listings, { auth: true });
    let items = rows.map((l) => listingToProduct(l));
    if (status) items = items.filter((p) => p.status === status);
    return { items, page: 1, pageSize: items.length, total: items.length };
  },
  create: (b: ListingInput) =>
    realApi('/partner/listings', BackendMyListing, {
      method: 'POST',
      body: { ...b, pricePerBox: b.pricePerBox },
      auth: true,
    }),
  update: (id: number, b: { pricePerBox?: number; availability?: 'IN_STOCK' | 'OUT_OF_STOCK' }) =>
    realApi(`/partner/listings/${id}`, BackendMyListing, { method: 'PATCH', body: b, auth: true }),
  remove: (id: number) =>
    realApi(`/partner/listings/${id}`, BackendDeleted, { method: 'DELETE', auth: true }),
  /** Frontend works in paisa, backend in taka. */
  priceFromPaisa: toTaka,
};
