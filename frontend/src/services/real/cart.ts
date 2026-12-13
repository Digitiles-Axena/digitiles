import { z } from 'zod';
import type { Cart, Order } from '@/contracts';
import { districtName } from '@/lib/geo';
import { ApiError } from '../http';
import { realApi, notImplemented } from './http';
import { toPaisa } from './mappers';
import { BackendProduct } from './schemas';
import { realProfile } from './token';

/**
 * Cart and cash-on-delivery checkout on the Express backend (documentation/api.md, "Cart" and "Orders"). The backend
 * keeps one cart line per dealer listing; the frontend's cart groups them by dealer. A line's `variantId` here is the
 * backend cart item id (`ci-<id>`), so updates and removals address the right line.
 */

const BackendCartItem = z.object({
  id: z.number(),
  listingId: z.number(),
  quantityBoxes: z.number(),
  pricePerBox: z.number(),
  lineTotal: z.number(),
  stockBoxes: z.number(),
  availability: z.enum(['IN_STOCK', 'OUT_OF_STOCK']),
  problem: z.string().nullable(),
  product: z.object({ id: z.number(), name: z.string(), size: z.string().nullable() }).passthrough(),
  dealer: z.object({ id: z.number(), username: z.string() }),
});
const BackendCart = z.object({
  items: z.array(BackendCartItem),
  totalBoxes: z.number(),
  totalAmount: z.number(),
  hasProblems: z.boolean(),
});

const BackendOrder = z.object({
  id: z.number(),
  status: z.enum(['PENDING', 'CONFIRMED', 'DELIVERED', 'CANCELLED']),
  paymentMethod: z.string(),
  totalAmount: z.number(),
  deliveryAddress: z.string(),
  phone: z.string(),
  note: z.string().nullable(),
  createdAt: z.string(),
  items: z.array(
    z.object({
      id: z.number(),
      productName: z.string(),
      quantityBoxes: z.number(),
      pricePerBox: z.number(),
      lineTotal: z.number(),
      partnerId: z.number(),
    }),
  ),
});
type BackendOrder = z.infer<typeof BackendOrder>;

const text = (s: string) => ({ bn: s, en: s });
const LINE = 'ci-';
const itemId = (variantId: string) => {
  const id = Number(variantId.startsWith(LINE) ? variantId.slice(LINE.length) : NaN);
  if (!Number.isInteger(id))
    throw new ApiError('NOT_FOUND', 404, { bn: 'পাওয়া যায়নি।', en: 'Cart line not found.' });
  return id;
};

const totals = (paisa: number) => ({
  subtotal: paisa,
  discount: 0,
  vatRateBps: 0,
  vat: 0,
  delivery: 0,
  total: paisa,
});

export function mapCart(c: z.infer<typeof BackendCart>): Cart {
  const groups = new Map<number, Cart['groups'][number]>();
  for (const i of c.items) {
    const g = groups.get(i.dealer.id) ?? {
      partnerId: String(i.dealer.id),
      partnerName: i.dealer.username,
      lines: [],
      totals: totals(0),
    };
    const lineTotal = toPaisa(i.lineTotal);
    g.lines.push({
      productId: String(i.product.id),
      variantId: `${LINE}${i.id}`,
      boxes: i.quantityBoxes,
      name: text(i.product.name),
      size: i.product.size ?? '',
      partnerId: String(i.dealer.id),
      partnerName: i.dealer.username,
      unitPrice: toPaisa(i.pricePerBox),
      vatRateBps: 0,
      lineTotal,
      available: i.problem === null,
    });
    g.totals = totals(g.totals.subtotal + lineTotal);
    groups.set(i.dealer.id, g);
  }
  return { groups: [...groups.values()], totals: totals(toPaisa(c.totalAmount)), count: c.items.length };
}

const STATUS: Record<BackendOrder['status'], Order['status']> = {
  PENDING: 'placed',
  CONFIRMED: 'confirmed',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

/** The backend's order (cash on delivery, one address line) in the frontend's order shape. */
export function mapOrder(o: BackendOrder): Order {
  const name = realProfile()?.name ?? '';
  const status = STATUS[o.status];
  return {
    id: String(o.id),
    code: `DT-${o.id}`,
    customerId: '',
    customerName: name,
    partnerId: String(o.items[0]?.partnerId ?? ''),
    partnerName: '',
    source: 'cart',
    quotationId: null,
    snapshotId: null,
    items: o.items.map((i) => ({
      productId: '',
      variantId: '',
      name: text(i.productName),
      boxes: i.quantityBoxes,
      unitPrice: toPaisa(i.pricePerBox),
      lotNo: '',
      shadeCode: '',
      caliber: '',
    })),
    totals: totals(toPaisa(o.totalAmount)),
    deliveryConfirmed: o.status === 'DELIVERED',
    status,
    payment: { method: 'cod', status: 'unpaid' },
    address: { label: '', recipient: name, phone: o.phone, district: '', area: '', line: o.deliveryAddress },
    delivery: { assignee: null, assigneeType: null, vehicle: null, eta: null },
    timeline: [{ status: 'placed', at: o.createdAt, by: name || 'customer' }],
    issue: null,
    createdAt: o.createdAt,
  };
}

/** The cheapest in-stock dealer listing of a product, or null when no dealer has it in stock. */
export async function cheapestListing(productId: string) {
  const p = await realApi(`/products/${encodeURIComponent(productId)}`, BackendProduct);
  return (
    [...p.listings]
      .filter((l) => l.availability === 'IN_STOCK')
      .sort((a, b) => a.pricePerBox - b.pricePerBox)[0] ?? null
  );
}

export const realCart = {
  get: async () => mapCart(await realApi('/cart', BackendCart, { auth: true })),
  /** The product page's variant is the product itself here: the cheapest in-stock listing is added. */
  async add(productId: string, _variantId: string, boxes: number) {
    const listing = await cheapestListing(productId);
    if (!listing)
      throw new ApiError('CONFLICT', 409, {
        bn: 'কোনো ডিলারের কাছে এটি স্টকে নেই।',
        en: 'No dealer has this in stock.',
      });
    return mapCart(
      await realApi('/cart', BackendCart, {
        method: 'POST',
        body: { listingId: listing.id, quantityBoxes: boxes },
        auth: true,
      }),
    );
  },
  update: async (variantId: string, boxes: number) =>
    mapCart(
      await realApi(`/cart/${itemId(variantId)}`, BackendCart, {
        method: 'PATCH',
        body: { quantityBoxes: boxes },
        auth: true,
      }),
    ),
  remove: async (variantId: string) =>
    mapCart(await realApi(`/cart/${itemId(variantId)}`, BackendCart, { method: 'DELETE', auth: true })),
  async checkout(body: Record<string, unknown>) {
    if (body.paymentMethod && body.paymentMethod !== 'cod')
      throw new ApiError('VALIDATION', 400, {
        bn: 'এখন শুধু ক্যাশ অন ডেলিভারি চালু আছে।',
        en: 'Only cash on delivery is available right now.',
      });
    const str = (k: string) => (typeof body[k] === 'string' ? (body[k] as string).trim() : '');
    const district = str('district') ? districtName(str('district'), 'en') : '';
    const deliveryAddress = [str('recipient'), str('line'), str('area'), district].filter(Boolean).join(', ');
    const o = await realApi('/orders', BackendOrder, {
      method: 'POST',
      body: { deliveryAddress, phone: str('phone'), note: str('notes') || undefined },
      auth: true,
    });
    return { orders: [mapOrder(o)] };
  },
  orders: async () => {
    const items = (await realApi('/orders', z.array(BackendOrder), { auth: true })).map(mapOrder);
    return { items, page: 1, pageSize: Math.max(1, items.length), total: items.length };
  },
  order: async (id: string) => ({
    order: mapOrder(await realApi(`/orders/${encodeURIComponent(id)}`, BackendOrder, { auth: true })),
    snapshot: null,
  }),
  cancel: () => Promise.reject(notImplemented('Cancelling an order')),
  issue: () => Promise.reject(notImplemented('Reporting an order problem')),
};
