import { z } from 'zod';
import {
  AcceptQuotationResponse,
  Booking,
  Cart,
  CommercialSnapshot,
  Order,
  Project,
  Quotation,
  Rfq,
  SavedItem,
  paged,
  type Paged,
} from '@/contracts';
import { api, items, newIdempotencyKey, OkSchema } from './http';
import { isReal } from './real/config';
import { realCart } from './real/cart';

export const rfqService = {
  create: (body: Record<string, unknown>) => api('/rfqs', Rfq, { method: 'POST', body }),
  mine: (status?: string) => api('/me/rfqs', paged(Rfq), { query: { status } }),
  get: (id: string) => api(`/rfqs/${id}`, Rfq),
  quotations: (id: string) =>
    api(`/rfqs/${id}/quotations`, z.object({ rfq: Rfq, items: z.array(Quotation) })),
  close: (id: string) => api(`/rfqs/${id}/close`, Rfq, { method: 'POST' }),
};

export const quotationService = {
  get: (id: string) =>
    api(`/quotations/${id}`, z.object({ quotation: Quotation, history: z.array(Quotation) })),
  /** Sends an idempotency key: a double click can never create two orders. */
  accept: (id: string, key = newIdempotencyKey()) =>
    api(`/quotations/${id}/accept`, AcceptQuotationResponse, { method: 'POST', idempotencyKey: key }),
  reject: (id: string, reason: string) =>
    api(`/quotations/${id}/reject`, Quotation, { method: 'POST', body: { reason } }),
};

const liveCart = () => isReal('cart');

/** Mock API unless the 'cart' area is live (then the backend's cart and cash-on-delivery orders). */
export const cartService = {
  get: (): Promise<Cart> => (liveCart() ? realCart.get() : api('/cart', Cart)),
  add: (productId: string, variantId: string, boxes: number): Promise<Cart> =>
    liveCart()
      ? realCart.add(productId, variantId, boxes)
      : api('/cart/items', Cart, { method: 'POST', body: { productId, variantId, boxes } }),
  update: (variantId: string, boxes: number): Promise<Cart> =>
    liveCart()
      ? realCart.update(variantId, boxes)
      : api('/cart/items', Cart, { method: 'PATCH', body: { variantId, boxes } }),
  remove: (variantId: string): Promise<Cart> =>
    liveCart() ? realCart.remove(variantId) : api(`/cart/items/${variantId}`, Cart, { method: 'DELETE' }),
  checkout: (body: Record<string, unknown>, key = newIdempotencyKey()): Promise<{ orders: Order[] }> =>
    liveCart()
      ? realCart.checkout(body)
      : api('/checkout', z.object({ orders: z.array(Order) }), { method: 'POST', body, idempotencyKey: key }),
};

export const orderService = {
  mine: (): Promise<Paged<Order>> => (liveCart() ? realCart.orders() : api('/me/orders', paged(Order))),
  get: (id: string): Promise<{ order: Order; snapshot: CommercialSnapshot | null }> =>
    liveCart()
      ? realCart.order(id)
      : api(`/orders/${id}`, z.object({ order: Order, snapshot: CommercialSnapshot.nullable() })),
  cancel: (id: string, reason: string): Promise<Order> =>
    liveCart() ? realCart.cancel() : api(`/orders/${id}/cancel`, Order, { method: 'POST', body: { reason } }),
  issue: (id: string, body: { kind: string; description: string; photos: number }): Promise<Order> =>
    liveCart() ? realCart.issue() : api(`/orders/${id}/issue`, Order, { method: 'POST', body }),
};

export const savedService = {
  list: () => api('/saved', items(SavedItem)),
  toggle: (body: { refId: string; kind?: string; title?: unknown; swatch?: unknown; href?: string }) =>
    api('/saved', z.object({ saved: z.boolean() }), { method: 'POST', body }),
};

export const bookingService = {
  create: (body: Record<string, unknown>) => api('/bookings', Booking, { method: 'POST', body }),
  mine: () => api('/me/bookings', paged(Booking)),
  cancel: (id: string) => api(`/me/bookings/${id}/cancel`, Booking, { method: 'POST' }),
  review: (bookingId: string, rating: number, body: string) =>
    api('/reviews', OkSchema, { method: 'POST', body: { bookingId, rating, body } }),
};

export const projectService = {
  list: () => api('/projects', items(Project)),
  get: (id: string) => api(`/projects/${id}`, Project),
  message: (id: string, body: string) =>
    api(`/projects/${id}/messages`, Project, { method: 'POST', body: { body } }),
  milestone: (id: string, mid: string, done: boolean) =>
    api(`/projects/${id}/milestones/${mid}`, Project, { method: 'PATCH', body: { done } }),
};
