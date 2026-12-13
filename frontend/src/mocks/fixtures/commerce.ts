import type { Rfq, Quotation, Order, OrderStatus, DeliveryEvent } from '@/contracts';
import { computeTotals } from '@/domain/totals';
import { ORDER_FLOW } from '@/domain/machines';
import { daysAgo, daysAhead } from './time';

const rfq = (
  x: Partial<Rfq> &
    Pick<
      Rfq,
      | 'id'
      | 'code'
      | 'title'
      | 'categoryId'
      | 'quantity'
      | 'unit'
      | 'district'
      | 'area'
      | 'status'
      | 'routedPartnerIds'
    > & { ago: number; due: number },
): Rfq => ({
  customerId: 'u-customer',
  customerName: 'Nusrat Jahan',
  notes: '',
  attachments: [],
  items: [],
  quotationCount: 0,
  neededBy: daysAhead(x.due),
  createdAt: daysAgo(x.ago),
  ...x,
});

export const rfqs: Rfq[] = [
  rfq({
    id: 'rfq-2041',
    code: 'DT-2041',
    title: '৫০০ sq.ft টাইলস — Alpine White 600×600',
    productId: 'pr-alpine',
    categoryId: 'c-floor',
    quantity: 500,
    unit: 'sqft',
    district: 'dhaka',
    area: 'Mohammadpur',
    status: 'quoted',
    routedPartnerIds: ['pa-gulshan', 'pa-mirpur', 'pa-uttara'],
    ago: 2,
    due: 10,
    notes: 'লিভিং ও ডাইনিং। একই শেড প্রয়োজন।',
    attachments: [{ id: 'att-1', name: 'floor-plan.pdf', sizeKb: 420, mime: 'application/pdf' }],
  }),
  rfq({
    id: 'rfq-2038',
    code: 'DT-2038',
    title: 'বাথরুম টাইলস — ওয়াল ও ফ্লোর',
    categoryId: 'c-wall',
    productId: 'pr-carrarawall',
    quantity: 220,
    unit: 'sqft',
    district: 'dhaka',
    area: 'Uttara',
    status: 'quoted',
    routedPartnerIds: ['pa-gulshan', 'pa-uttara'],
    ago: 4,
    due: 14,
  }),
  rfq({
    id: 'rfq-2031',
    code: 'DT-2031',
    title: 'মর্টার — ১০০ ব্যাগ',
    categoryId: 'c-cement',
    productId: 'pr-readymix',
    quantity: 100,
    unit: 'bag',
    district: 'dhaka',
    area: 'Tejgaon',
    status: 'closed',
    routedPartnerIds: ['pa-meghna', 'pa-gulshan'],
    ago: 12,
    due: -2,
  }),
  rfq({
    id: 'rfq-2028',
    code: 'DT-2028',
    title: 'ফ্লোর টাইলস — টেরাজো ২৫০ বক্স',
    categoryId: 'c-floor',
    productId: 'pr-terrazzo',
    quantity: 250,
    unit: 'box',
    district: 'chattogram',
    area: 'Agrabad',
    status: 'quoted',
    routedPartnerIds: ['pa-chattogram', 'pa-gulshan'],
    ago: 6,
    due: 20,
    customerId: 'u-arif',
    customerName: 'Arif Hossain',
  }),
  rfq({
    id: 'rfq-2019',
    code: 'DT-2019',
    title: 'স্টেটুয়ারিও ৮০০×৮০০ — ৬০ বক্স',
    categoryId: 'c-floor',
    productId: 'pr-statuario',
    quantity: 60,
    unit: 'box',
    district: 'dhaka',
    area: 'Banani',
    status: 'accepted',
    routedPartnerIds: ['pa-gulshan', 'pa-uttara'],
    ago: 20,
    due: -5,
  }),
  rfq({
    id: 'rfq-2012',
    code: 'DT-2012',
    title: 'কিচেন ব্যাকস্প্ল্যাশ',
    categoryId: 'c-wall',
    productId: 'pr-subway',
    quantity: 80,
    unit: 'sqft',
    district: 'dhaka',
    area: 'Dhanmondi',
    status: 'expired',
    routedPartnerIds: ['pa-chattogram', 'pa-gulshan'],
    ago: 40,
    due: -20,
  }),
  // Inbox fixtures for the approved partner (Gulshan) — new and in review.
  rfq({
    id: 'rfq-2052',
    code: 'DT-2052',
    title: 'ফ্লোর টাইলস — স্টেটুয়ারিও ৪০ বক্স',
    categoryId: 'c-floor',
    productId: 'pr-statuario',
    quantity: 40,
    unit: 'box',
    district: 'dhaka',
    area: 'Gulshan-2',
    status: 'open',
    routedPartnerIds: ['pa-gulshan', 'pa-uttara'],
    ago: 0,
    due: 12,
    customerId: 'u-arif',
    customerName: 'Arif Hossain',
  }),
  rfq({
    id: 'rfq-2049',
    code: 'DT-2049',
    title: 'বাথরুম টাইলস — কারারা ওয়াল',
    categoryId: 'c-wall',
    productId: 'pr-carrarawall',
    quantity: 300,
    unit: 'sqft',
    district: 'dhaka',
    area: 'Bashundhara',
    status: 'open',
    routedPartnerIds: ['pa-gulshan'],
    ago: 1,
    due: 15,
  }),
];

type QIn = {
  id: string;
  rfqId: string;
  rfqCode: string;
  partnerId: string;
  partnerName: string;
  productId: string;
  variantId: string;
  desc: string;
  boxes: number;
  unitPrice: number;
  delivery: number;
  discount?: number;
  status: Quotation['status'];
  version?: number;
  supersedes?: string | null;
  lead: [number, number];
  lot: Quotation['lot'];
  ago: number;
  valid?: number;
};

const q = (x: QIn): Quotation => {
  const lines = [
    {
      productId: x.productId,
      variantId: x.variantId,
      description: x.desc,
      boxes: x.boxes,
      unitPrice: x.unitPrice * 100,
    },
  ];
  const totals = computeTotals({
    lines,
    discount: (x.discount ?? 0) * 100,
    deliveryCharge: x.delivery * 100,
    vatRateBps: 1500,
  });
  return {
    id: x.id,
    rfqId: x.rfqId,
    rfqCode: x.rfqCode,
    partnerId: x.partnerId,
    partnerName: x.partnerName,
    partnerVerified: true,
    version: x.version ?? 1,
    status: x.status,
    lines,
    deliveryCharge: x.delivery * 100,
    discount: (x.discount ?? 0) * 100,
    vatRateBps: 1500,
    totals,
    validUntil: daysAhead(x.valid ?? 7),
    leadTimeDays: { min: x.lead[0], max: x.lead[1] },
    terms: { warranty: 'Manufacturing defects — 1 year', payment: 'Cash on delivery or bank transfer' },
    lot: x.lot,
    sentAt: x.status === 'draft' ? null : daysAgo(x.ago),
    supersedes: x.supersedes ?? null,
    createdAt: daysAgo(x.ago),
  };
};
const L = (lotNo: string, shadeCode: string, caliber: string, availableBoxes: number) => ({
  lotNo,
  shadeCode,
  caliber,
  availableBoxes,
});

export const quotations: Quotation[] = [
  // DT-2041: 500 sqft Alpine White → 35 boxes. Gulshan has revised once (v1 superseded).
  q({
    id: 'q-2041-gul-1',
    rfqId: 'rfq-2041',
    rfqCode: 'DT-2041',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-alpine',
    variantId: 'RAK-AW-6060-v',
    desc: 'Alpine White 600×600 (Glossy)',
    boxes: 35,
    unitPrice: 16500,
    delivery: 1500,
    status: 'superseded',
    lead: [3, 5],
    lot: L('L-2411-A', 'AW-03', 'C1', 180),
    ago: 2,
  }),
  q({
    id: 'q-2041-gul-2',
    rfqId: 'rfq-2041',
    rfqCode: 'DT-2041',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-alpine',
    variantId: 'RAK-AW-6060-v',
    desc: 'Alpine White 600×600 (Glossy)',
    boxes: 35,
    unitPrice: 16200,
    delivery: 1200,
    status: 'sent',
    version: 2,
    supersedes: 'q-2041-gul-1',
    lead: [3, 5],
    lot: L('L-2411-A', 'AW-03', 'C1', 180),
    ago: 1,
  }),
  q({
    id: 'q-2041-mir',
    rfqId: 'rfq-2041',
    rfqCode: 'DT-2041',
    partnerId: 'pa-mirpur',
    partnerName: 'Mirpur Tiles & Sanitary',
    productId: 'pr-alpine',
    variantId: 'RAK-AW-6060-v',
    desc: 'Alpine White 600×600 (Glossy)',
    boxes: 35,
    unitPrice: 16400,
    delivery: 800,
    status: 'sent',
    lead: [2, 4],
    lot: L('L-2410-C', 'AW-02', 'C2', 60),
    ago: 1,
  }),
  q({
    id: 'q-2041-utt',
    rfqId: 'rfq-2041',
    rfqCode: 'DT-2041',
    partnerId: 'pa-uttara',
    partnerName: 'Uttara Tile Studio',
    productId: 'pr-alpine',
    variantId: 'RAK-AW-6060-v',
    desc: 'Alpine White 600×600 (Glossy)',
    boxes: 35,
    unitPrice: 16800,
    delivery: 0,
    discount: 2000,
    status: 'sent',
    lead: [4, 6],
    lot: L('L-2411-A', 'AW-03', 'C1', 180),
    ago: 1,
  }),
  // DT-2038
  q({
    id: 'q-2038-gul',
    rfqId: 'rfq-2038',
    rfqCode: 'DT-2038',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-carrarawall',
    variantId: 'RAK-CW-3060-v',
    desc: 'Carrara Wall 300×600',
    boxes: 16,
    unitPrice: 2350,
    delivery: 600,
    status: 'sent',
    lead: [2, 3],
    lot: L('L-2411-CW', 'CW-04', 'C1', 220),
    ago: 3,
  }),
  q({
    id: 'q-2038-utt',
    rfqId: 'rfq-2038',
    rfqCode: 'DT-2038',
    partnerId: 'pa-uttara',
    partnerName: 'Uttara Tile Studio',
    productId: 'pr-carrarawall',
    variantId: 'RAK-CW-3060-v',
    desc: 'Carrara Wall 300×600',
    boxes: 16,
    unitPrice: 2290,
    delivery: 900,
    status: 'sent',
    lead: [3, 5],
    lot: L('L-2411-CW', 'CW-04', 'C1', 220),
    ago: 3,
  }),
  // DT-2031 (accepted → order DT-1980, RFQ closed)
  q({
    id: 'q-2031-meg',
    rfqId: 'rfq-2031',
    rfqCode: 'DT-2031',
    partnerId: 'pa-meghna',
    partnerName: 'Meghna Construction Supply',
    productId: 'pr-readymix',
    variantId: 'BDS-RM-v',
    desc: 'Ready-Mix Mortar 40 kg',
    boxes: 100,
    unitPrice: 470,
    delivery: 2500,
    status: 'accepted',
    lead: [1, 2],
    lot: L('R-2411', 'N/A', 'C1', 700),
    ago: 10,
  }),
  q({
    id: 'q-2031-gul',
    rfqId: 'rfq-2031',
    rfqCode: 'DT-2031',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-readymix',
    variantId: 'BDS-RM-v',
    desc: 'Ready-Mix Mortar 40 kg',
    boxes: 100,
    unitPrice: 495,
    delivery: 2000,
    status: 'rejected',
    lead: [2, 3],
    lot: L('R-2411', 'N/A', 'C1', 700),
    ago: 10,
  }),
  // DT-2028: 250 boxes terrazzo — Chattogram lots are 150 + 120 → no single lot covers it (acceptance must fail cleanly).
  q({
    id: 'q-2028-ctg',
    rfqId: 'rfq-2028',
    rfqCode: 'DT-2028',
    partnerId: 'pa-chattogram',
    partnerName: 'Chattogram Ceramic House',
    productId: 'pr-terrazzo',
    variantId: 'MIR-TZ-6060-v',
    desc: 'Terrazzo Chip 600×600',
    boxes: 250,
    unitPrice: 7000,
    delivery: 3000,
    status: 'sent',
    lead: [5, 8],
    lot: null,
    ago: 5,
  }),
  q({
    id: 'q-2028-gul',
    rfqId: 'rfq-2028',
    rfqCode: 'DT-2028',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-terrazzo',
    variantId: 'MIR-TZ-6060-v',
    desc: 'Terrazzo Chip 600×600',
    boxes: 250,
    unitPrice: 7350,
    delivery: 5000,
    status: 'sent',
    lead: [7, 10],
    lot: null,
    ago: 4,
  }),
  // DT-2019 (accepted → order DT-1975)
  q({
    id: 'q-2019-gul',
    rfqId: 'rfq-2019',
    rfqCode: 'DT-2019',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-statuario',
    variantId: 'RAK-ST-8080-v',
    desc: 'Statuario 800×800 (Polished)',
    boxes: 60,
    unitPrice: 9800,
    delivery: 1500,
    status: 'accepted',
    lead: [3, 4],
    lot: L('L-2411-S', 'ST-07', 'C1', 140),
    ago: 18,
  }),
  q({
    id: 'q-2019-utt',
    rfqId: 'rfq-2019',
    rfqCode: 'DT-2019',
    partnerId: 'pa-uttara',
    partnerName: 'Uttara Tile Studio',
    productId: 'pr-statuario',
    variantId: 'RAK-ST-8080-v',
    desc: 'Statuario 800×800 (Polished)',
    boxes: 60,
    unitPrice: 9950,
    delivery: 1000,
    status: 'rejected',
    lead: [4, 6],
    lot: L('L-2407-S', 'ST-05', 'C2', 45),
    ago: 18,
  }),
  // DT-2012 (expired)
  q({
    id: 'q-2012-ctg',
    rfqId: 'rfq-2012',
    rfqCode: 'DT-2012',
    partnerId: 'pa-chattogram',
    partnerName: 'Chattogram Ceramic House',
    productId: 'pr-subway',
    variantId: 'MIR-SW-1030-v',
    desc: 'Subway White 100×300',
    boxes: 8,
    unitPrice: 1450,
    delivery: 900,
    status: 'expired',
    lead: [3, 5],
    lot: L('M-2411-W', 'SW-01', 'C1', 400),
    ago: 38,
    valid: -25,
  }),
  q({
    id: 'q-2012-gul',
    rfqId: 'rfq-2012',
    rfqCode: 'DT-2012',
    partnerId: 'pa-gulshan',
    partnerName: 'Gulshan Tiles Gallery',
    productId: 'pr-subway',
    variantId: 'MIR-SW-1030-v',
    desc: 'Subway White 100×300',
    boxes: 8,
    unitPrice: 1500,
    delivery: 500,
    status: 'expired',
    lead: [2, 3],
    lot: L('M-2411-W', 'SW-01', 'C1', 400),
    ago: 37,
    valid: -24,
  }),
  // Others on the partner inbox RFQs
  q({
    id: 'q-2052-utt',
    rfqId: 'rfq-2052',
    rfqCode: 'DT-2052',
    partnerId: 'pa-uttara',
    partnerName: 'Uttara Tile Studio',
    productId: 'pr-statuario',
    variantId: 'RAK-ST-8080-v',
    desc: 'Statuario 800×800',
    boxes: 40,
    unitPrice: 9900,
    delivery: 1000,
    status: 'sent',
    lead: [3, 4],
    lot: L('L-2411-S', 'ST-07', 'C1', 140),
    ago: 0,
  }),
];

// Quotation counts on RFQs
for (const r of rfqs)
  r.quotationCount = quotations.filter((x) => x.rfqId === r.id && x.status !== 'superseded').length;

const timelineTo = (status: OrderStatus, startAgo: number): DeliveryEvent[] => {
  const by: Record<string, string> = {
    placed: 'Customer',
    confirmed: 'Partner',
    preparing: 'Partner',
    picked_up: 'Jamuna Transport',
    in_transit: 'Jamuna Transport',
    delivered: 'Jamuna Transport',
  };
  const idx = ORDER_FLOW.indexOf(status);
  const flow = idx >= 0 ? ORDER_FLOW.slice(0, idx + 1) : ORDER_FLOW;
  return flow.map((s, i) => ({ status: s, at: daysAgo(Math.max(0, startAgo - i * 0.6)), by: by[s] }));
};

const addr = {
  id: 'ad-1',
  label: 'বাসা',
  recipient: 'Nusrat Jahan',
  phone: '01711000001',
  district: 'dhaka',
  area: 'Mohammadpur',
  line: 'House 12, Road 4, Block C',
};

type OIn = {
  id: string;
  code: string;
  status: OrderStatus;
  partnerId?: string;
  partnerName?: string;
  productId: string;
  variantId: string;
  nameBn: string;
  nameEn: string;
  boxes: number;
  unitPrice: number;
  lot: [string, string, string];
  delivery: number;
  ago: number;
  source?: Order['source'];
  quotationId?: string | null;
  customerId?: string;
  customerName?: string;
};
const o = (x: OIn): Order => {
  const items = [
    {
      productId: x.productId,
      variantId: x.variantId,
      name: { bn: x.nameBn, en: x.nameEn },
      boxes: x.boxes,
      unitPrice: x.unitPrice * 100,
      lotNo: x.lot[0],
      shadeCode: x.lot[1],
      caliber: x.lot[2],
    },
  ];
  const totals = computeTotals({
    lines: items,
    discount: 0,
    deliveryCharge: x.delivery * 100,
    vatRateBps: 1500,
  });
  const side = ['cancelled', 'return_requested', 'issue_open', 'refunded'].includes(x.status);
  let timeline = timelineTo(side ? (x.status === 'cancelled' ? 'placed' : 'delivered') : x.status, x.ago);
  if (side)
    timeline = [
      ...timeline,
      {
        status: x.status,
        at: daysAgo(Math.max(0, x.ago - 4)),
        by: x.status === 'cancelled' ? 'Customer' : x.status === 'refunded' ? 'Partner' : 'Customer',
      },
    ];
  const moving = ['picked_up', 'in_transit', 'delivered'].includes(x.status) || side;
  return {
    id: x.id,
    code: x.code,
    customerId: x.customerId ?? 'u-customer',
    customerName: x.customerName ?? 'Nusrat Jahan',
    partnerId: x.partnerId ?? 'pa-gulshan',
    partnerName: x.partnerName ?? 'Gulshan Tiles Gallery',
    source: x.source ?? 'cart',
    quotationId: x.quotationId ?? null,
    snapshotId: x.quotationId ? `snap-${x.id}` : null,
    items,
    totals,
    deliveryConfirmed: x.status !== 'placed',
    status: x.status,
    payment: {
      method: 'cod',
      status: x.status === 'delivered' ? 'recorded' : x.status === 'refunded' ? 'refunded' : 'unpaid',
    },
    address: addr,
    delivery: moving
      ? {
          assignee: 'Jamuna Transport & Logistics',
          assigneeType: 'transport_partner',
          vehicle: 'Covered van DHK-MA-11-2233',
          eta: daysAhead(1),
        }
      : { assignee: null, assigneeType: null, vehicle: null, eta: null },
    timeline,
    issue:
      x.status === 'issue_open'
        ? {
            id: 'is-1',
            kind: 'shade_mismatch',
            description: '৩টি বক্সের শেড ভিন্ন মনে হচ্ছে।',
            photos: 3,
            status: 'open',
            openedAt: daysAgo(1),
          }
        : x.status === 'return_requested'
          ? {
              id: 'is-2',
              kind: 'breakage',
              description: '২টি বক্স ভাঙা অবস্থায় এসেছে।',
              photos: 2,
              status: 'open',
              openedAt: daysAgo(2),
            }
          : null,
    createdAt: daysAgo(x.ago),
  };
};

export const orders: Order[] = [
  o({
    id: 'ord-1980',
    code: 'DT-1980',
    status: 'in_transit',
    partnerId: 'pa-meghna',
    partnerName: 'Meghna Construction Supply',
    productId: 'pr-readymix',
    variantId: 'BDS-RM-v',
    nameBn: 'রেডি-মিক্স মর্টার',
    nameEn: 'Ready-Mix Mortar',
    boxes: 100,
    unitPrice: 470,
    lot: ['R-2411', 'N/A', 'C1'],
    delivery: 2500,
    ago: 4,
    source: 'quotation',
    quotationId: 'q-2031-meg',
  }),
  o({
    id: 'ord-1975',
    code: 'DT-1975',
    status: 'delivered',
    productId: 'pr-statuario',
    variantId: 'RAK-ST-8080-v',
    nameBn: 'স্ট্যাচুয়ারিও মার্বেল লুক',
    nameEn: 'Statuario Marble Look',
    boxes: 60,
    unitPrice: 9800,
    lot: ['L-2411-S', 'ST-07', 'C1'],
    delivery: 1500,
    ago: 16,
    source: 'quotation',
    quotationId: 'q-2019-gul',
  }),
  o({
    id: 'ord-1991',
    code: 'DT-1991',
    status: 'placed',
    productId: 'pr-carrarawall',
    variantId: 'RAK-CW-3060-v',
    nameBn: 'কারারা মার্বেল ওয়াল',
    nameEn: 'Carrara Marble Wall',
    boxes: 12,
    unitPrice: 2350,
    lot: ['L-2411-CW', 'CW-04', 'C1'],
    delivery: 0,
    ago: 0,
    customerId: 'u-arif',
    customerName: 'Arif Hossain',
  }),
  o({
    id: 'ord-1988',
    code: 'DT-1988',
    status: 'confirmed',
    productId: 'pr-wc',
    variantId: 'RAK-WC-v',
    nameBn: 'ওয়ান-পিস কমোড',
    nameEn: 'One-Piece Commode',
    boxes: 2,
    unitPrice: 18500,
    lot: ['W-2411-1', 'WHT', 'C1'],
    delivery: 800,
    ago: 1,
  }),
  o({
    id: 'ord-1985',
    code: 'DT-1985',
    status: 'preparing',
    productId: 'pr-alpine',
    variantId: 'RAK-AW-6060-v',
    nameBn: 'আলপাইন হোয়াইট',
    nameEn: 'Alpine White',
    boxes: 20,
    unitPrice: 16500,
    lot: ['L-2409-B', 'AW-02', 'C1'],
    delivery: 1000,
    ago: 2,
    customerId: 'u-arif',
    customerName: 'Arif Hossain',
  }),
  o({
    id: 'ord-1983',
    code: 'DT-1983',
    status: 'picked_up',
    productId: 'pr-statuario',
    variantId: 'RAK-ST-60120-v',
    nameBn: 'স্ট্যাচুয়ারিও ৬০০×১২০০',
    nameEn: 'Statuario 600×1200',
    boxes: 10,
    unitPrice: 12400,
    lot: ['L-2410-T', 'ST-06', 'C1'],
    delivery: 1200,
    ago: 3,
  }),
  o({
    id: 'ord-1970',
    code: 'DT-1970',
    status: 'cancelled',
    productId: 'pr-carrarawall',
    variantId: 'RAK-CW-3060-v',
    nameBn: 'কারারা মার্বেল ওয়াল',
    nameEn: 'Carrara Marble Wall',
    boxes: 6,
    unitPrice: 2350,
    lot: ['L-2410-CW', 'CW-03', 'C2'],
    delivery: 500,
    ago: 25,
  }),
  o({
    id: 'ord-1966',
    code: 'DT-1966',
    status: 'return_requested',
    productId: 'pr-wc',
    variantId: 'RAK-WC-v',
    nameBn: 'ওয়ান-পিস কমোড',
    nameEn: 'One-Piece Commode',
    boxes: 1,
    unitPrice: 18500,
    lot: ['W-2411-1', 'WHT', 'C1'],
    delivery: 800,
    ago: 9,
  }),
  o({
    id: 'ord-1961',
    code: 'DT-1961',
    status: 'issue_open',
    productId: 'pr-alpine',
    variantId: 'RAK-AW-6060-v',
    nameBn: 'আলপাইন হোয়াইট',
    nameEn: 'Alpine White',
    boxes: 30,
    unitPrice: 16500,
    lot: ['L-2410-C', 'AW-02', 'C2'],
    delivery: 1200,
    ago: 11,
  }),
  o({
    id: 'ord-1955',
    code: 'DT-1955',
    status: 'refunded',
    productId: 'pr-carrarawall',
    variantId: 'RAK-CW-3060-v',
    nameBn: 'কারারা মার্বেল ওয়াল',
    nameEn: 'Carrara Marble Wall',
    boxes: 4,
    unitPrice: 2350,
    lot: ['L-2410-CW', 'CW-03', 'C2'],
    delivery: 400,
    ago: 35,
  }),
];
