import { z } from 'zod';
import { IsoDate, LocalizedText, Paisa } from './common';

export const RfqStatus = z.enum(['draft', 'submitted', 'open', 'quoted', 'accepted', 'closed', 'expired']);
export type RfqStatus = z.infer<typeof RfqStatus>;

export const Attachment = z.object({
  id: z.string(),
  name: z.string(),
  sizeKb: z.number(),
  mime: z.string(),
});

/** One product of a multi-product request (e.g. from a saved visualizer design). */
export const RfqItem = z.object({
  productId: z.string(),
  name: LocalizedText,
  boxes: z.number().int().positive(),
});
export type RfqItem = z.infer<typeof RfqItem>;

export const Rfq = z.object({
  id: z.string(),
  code: z.string(),
  customerId: z.string(),
  customerName: z.string(),
  productId: z.string().optional(),
  categoryId: z.string(),
  title: z.string(),
  quantity: z.number().positive(),
  unit: z.enum(['sqft', 'box', 'bag', 'piece']),
  district: z.string(),
  area: z.string(),
  neededBy: IsoDate,
  notes: z.string().default(''),
  attachments: z.array(Attachment),
  /** Products and boxes when the request covers several products; quantity is then their total in boxes. */
  items: z.array(RfqItem).default([]),
  status: RfqStatus,
  routedPartnerIds: z.array(z.string()),
  quotationCount: z.number().int(),
  createdAt: IsoDate,
});
export type Rfq = z.infer<typeof Rfq>;

export const QuotationStatus = z.enum(['draft', 'sent', 'accepted', 'rejected', 'expired', 'superseded']);
export type QuotationStatus = z.infer<typeof QuotationStatus>;

export const QuotationLine = z.object({
  productId: z.string(),
  variantId: z.string(),
  description: z.string(),
  boxes: z.number().int().positive(),
  unitPrice: Paisa,
});
export type QuotationLine = z.infer<typeof QuotationLine>;

export const Totals = z.object({
  subtotal: Paisa,
  discount: Paisa,
  vatRateBps: z.number().int(),
  vat: Paisa,
  delivery: Paisa,
  total: Paisa,
});
export type Totals = z.infer<typeof Totals>;

export const LotInfo = z.object({
  lotNo: z.string(),
  shadeCode: z.string(),
  caliber: z.string(),
  availableBoxes: z.number().int(),
});

export const Quotation = z.object({
  id: z.string(),
  rfqId: z.string(),
  rfqCode: z.string(),
  partnerId: z.string(),
  partnerName: z.string(),
  partnerVerified: z.boolean(),
  version: z.number().int().positive(),
  status: QuotationStatus,
  lines: z.array(QuotationLine).min(1),
  deliveryCharge: Paisa,
  discount: Paisa,
  vatRateBps: z.number().int(),
  totals: Totals,
  validUntil: IsoDate,
  leadTimeDays: z.object({ min: z.number().int(), max: z.number().int() }),
  terms: z.object({ warranty: z.string(), payment: z.string() }),
  lot: LotInfo.nullable(),
  sentAt: IsoDate.nullable(),
  supersedes: z.string().nullable(),
  createdAt: IsoDate,
});
export type Quotation = z.infer<typeof Quotation>;

export const CommercialSnapshot = z.object({
  id: z.string(),
  quotationId: z.string(),
  quotationVersion: z.number().int(),
  orderId: z.string(),
  parties: z.object({ customerId: z.string(), partnerId: z.string() }),
  lines: z.array(QuotationLine),
  totals: Totals,
  terms: z.object({ warranty: z.string(), payment: z.string() }),
  lot: LotInfo,
  createdAt: IsoDate,
  hash: z.string(),
});
export type CommercialSnapshot = z.infer<typeof CommercialSnapshot>;

export const OrderStatus = z.enum([
  'placed',
  'confirmed',
  'preparing',
  'picked_up',
  'in_transit',
  'delivered',
  'cancelled',
  'return_requested',
  'issue_open',
  'refunded',
]);
export type OrderStatus = z.infer<typeof OrderStatus>;

export const OrderItem = z.object({
  productId: z.string(),
  variantId: z.string(),
  name: LocalizedText,
  boxes: z.number().int(),
  unitPrice: Paisa,
  lotNo: z.string(),
  shadeCode: z.string(),
  caliber: z.string(),
});
export type OrderItem = z.infer<typeof OrderItem>;

export const Address = z.object({
  id: z.string().optional(),
  label: z.string(),
  recipient: z.string(),
  phone: z.string(),
  district: z.string(),
  area: z.string(),
  line: z.string(),
});
export type Address = z.infer<typeof Address>;

export const DeliveryEvent = z.object({
  status: OrderStatus,
  at: IsoDate,
  by: z.string(),
  note: z.string().optional(),
});
export type DeliveryEvent = z.infer<typeof DeliveryEvent>;

export const Issue = z.object({
  id: z.string(),
  kind: z.enum(['shade_mismatch', 'breakage', 'short_delivery', 'cancel', 'return', 'other']),
  description: z.string(),
  photos: z.number().int(),
  status: z.enum(['open', 'resolved', 'rejected']),
  openedAt: IsoDate,
  resolution: z.string().optional(),
});
export type Issue = z.infer<typeof Issue>;

export const Order = z.object({
  id: z.string(),
  code: z.string(),
  customerId: z.string(),
  customerName: z.string(),
  partnerId: z.string(),
  partnerName: z.string(),
  source: z.enum(['quotation', 'cart']),
  quotationId: z.string().nullable(),
  snapshotId: z.string().nullable(),
  items: z.array(OrderItem),
  totals: Totals,
  deliveryConfirmed: z.boolean(),
  status: OrderStatus,
  payment: z.object({
    method: z.enum(['cod', 'bank_transfer']),
    status: z.enum(['unpaid', 'recorded', 'refunded']),
  }),
  address: Address,
  delivery: z.object({
    assignee: z.string().nullable(),
    assigneeType: z.enum(['own_vehicle', 'transport_partner']).nullable(),
    vehicle: z.string().nullable(),
    eta: IsoDate.nullable(),
  }),
  timeline: z.array(DeliveryEvent),
  issue: Issue.nullable(),
  createdAt: IsoDate,
});
export type Order = z.infer<typeof Order>;

export const CartItem = z.object({
  productId: z.string(),
  variantId: z.string(),
  boxes: z.number().int().positive(),
});
export type CartItem = z.infer<typeof CartItem>;

export const CartLine = CartItem.extend({
  name: LocalizedText,
  size: z.string(),
  partnerId: z.string(),
  partnerName: z.string(),
  unitPrice: Paisa,
  vatRateBps: z.number().int(),
  lineTotal: Paisa,
  available: z.boolean(),
});
export const Cart = z.object({
  groups: z.array(
    z.object({ partnerId: z.string(), partnerName: z.string(), lines: z.array(CartLine), totals: Totals }),
  ),
  totals: Totals,
  count: z.number().int(),
});
export type Cart = z.infer<typeof Cart>;

export const AcceptQuotationResponse = z.object({ order: Order, snapshot: CommercialSnapshot });
