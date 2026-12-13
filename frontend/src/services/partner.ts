import { z } from 'zod';
import {
  CommercialSnapshot,
  ImportJob,
  MembershipStatus,
  Order,
  Partner,
  PartnerStats,
  Product,
  Quotation,
  RoleApplication,
  RoleMembership,
  Rfq,
  SkuDemand,
  Lot,
  paged,
} from '@/contracts';
import { api, items } from './http';
import { isReal } from './real/config';
import { realListings } from './real/listings';

export const PartnerProduct = Product.extend({ stock: z.number(), missing: z.array(z.string()) });
export const InboxRfq = Rfq.extend({ inbox: z.enum(['new', 'review', 'quoted']) });
export const PartnerMe = z.object({
  membership: RoleMembership.nullable(),
  partner: Partner.nullable(),
  application: RoleApplication.nullable(),
});

export const partnerService = {
  me: () => api('/partner/me', PartnerMe),
  stats: () => api('/partner/stats', PartnerStats),
  updateProfile: (body: Record<string, unknown>) =>
    api('/partner/profile', Partner, { method: 'PATCH', body }),
  products: (status?: string) =>
    isReal('partner-listings')
      ? realListings.list(status)
      : api('/partner/products', paged(PartnerProduct), { query: { status, pageSize: 50 } }),
  product: (id: string) => api(`/partner/products/${id}`, Product.extend({ missing: z.array(z.string()) })),
  createProduct: (body: Record<string, unknown>) =>
    api('/partner/products', Product, { method: 'POST', body }),
  updateProduct: (id: string, body: Record<string, unknown>) =>
    api(`/partner/products/${id}`, Product, { method: 'PATCH', body }),
  submitProduct: (id: string) => api(`/partner/products/${id}/submit`, Product, { method: 'POST' }),
  unpublishProduct: (id: string) => api(`/partner/products/${id}/unpublish`, Product, { method: 'POST' }),
  addLot: (id: string, body: Record<string, unknown>) =>
    api(`/partner/products/${id}/lots`, Product, { method: 'POST', body }),
  adjustLot: (lotId: string, boxes: number) =>
    api(`/partner/lots/${lotId}`, Lot, { method: 'PATCH', body: { boxes } }),
  importCsv: (fileName: string, csv: string) =>
    api('/partner/import', ImportJob, { method: 'POST', body: { fileName, csv } }),
  inquiries: (status?: string) => api('/partner/inquiries', paged(InboxRfq), { query: { status } }),
  inquiry: (id: string) =>
    api(
      `/partner/inquiries/${id}`,
      z.object({
        rfq: Rfq,
        product: Product.nullable().optional(),
        ownProducts: z.array(Product),
        inbox: z.enum(['new', 'review', 'quoted']),
        myQuotations: z.array(Quotation),
      }),
    ),
  sendQuotation: (rfqId: string, body: Record<string, unknown>) =>
    api(`/partner/inquiries/${rfqId}/quotations`, Quotation, { method: 'POST', body }),
  quotations: () => api('/partner/quotations', paged(Quotation)),
  orders: (status?: string) => api('/partner/orders', paged(Order), { query: { status } }),
  order: (id: string) =>
    api(
      `/partner/orders/${id}`,
      z.object({
        order: Order,
        snapshot: CommercialSnapshot.nullable(),
        transporters: z.array(
          z.object({
            id: z.string(),
            name: z.string(),
            fleet: z
              .array(z.object({ type: z.string(), count: z.number(), capacityTons: z.number() }))
              .optional(),
          }),
        ),
      }),
    ),
  setStatus: (id: string, to: string, note?: string) =>
    api(`/partner/orders/${id}/status`, Order, { method: 'POST', body: { to, note } }),
  confirmDeliveryCharge: (id: string, amount: number) =>
    api(`/partner/orders/${id}/delivery-charge`, Order, { method: 'POST', body: { amount } }),
  assign: (id: string, body: Record<string, unknown>) =>
    api(`/partner/orders/${id}/assign`, Order, { method: 'POST', body }),
  demand: () => api('/partner/demand', items(SkuDemand)),
  analytics: () =>
    api(
      '/partner/analytics',
      z.object({
        revenue: z.number(),
        orders: z.number(),
        quoteRate: z.number(),
        winRate: z.number(),
        topProducts: z.array(
          z.object({
            id: z.string(),
            name: z.object({ bn: z.string(), en: z.string() }),
            views: z.number(),
            rfqs: z.number(),
            orders: z.number(),
          }),
        ),
        monthly: z.array(z.object({ month: z.number(), orders: z.number(), rfqs: z.number() })),
      }),
    ),
};
export type MembershipStatusT = z.infer<typeof MembershipStatus>;
