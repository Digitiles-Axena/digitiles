const lower = (s) => String(s).toLowerCase();
const loc = (t) => ({ en: t, bn: t });
const iso = (d) => d.toISOString();
const toPaisa = (taka) => Math.round(Number(taka) * 100);
const code = (prefix, id) => `${prefix}-${String(id).padStart(6, '0')}`;

const rfqInclude = {
  customer: { select: { username: true } },
  items: true,
  routes: { select: { partnerId: true } },
  _count: { select: { quotations: true } },
};

const quotationInclude = {
  lines: true,
  partner: { select: { username: true } },
  rfq: { select: { code: true } },
};

const orderInclude = {
  customer: { select: { username: true } },
  items: { include: { partner: { select: { username: true } } }, orderBy: { id: 'asc' } },
  snapshot: true,
};

const ORDER_STATUS = {
  PENDING: 'placed',
  CONFIRMED: 'confirmed',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

function toRfqDto(r) {
  return {
    id: String(r.id),
    code: r.code,
    customerId: String(r.customerId),
    customerName: r.customer.username,
    productId: r.productId ? String(r.productId) : undefined,
    categoryId: String(r.categoryId),
    title: r.title,
    quantity: Number(r.quantity),
    unit: r.unit,
    district: r.district,
    area: r.area,
    neededBy: iso(r.neededBy),
    notes: r.notes,
    attachments: [],
    items: r.items.map((i) => ({ productId: String(i.productId), name: loc(i.name), boxes: i.boxes })),
    status: lower(r.status),
    routedPartnerIds: r.routes.map((x) => String(x.partnerId)),
    quotationCount: r._count.quotations,
    createdAt: iso(r.createdAt),
  };
}

function toTotals(q) {
  return {
    subtotal: q.subtotalPaisa,
    discount: q.discountPaisa,
    delivery: q.deliveryPaisa,
    vat: q.vatPaisa,
    total: q.totalPaisa,
  };
}

function toQuotationDto(q) {
  return {
    id: String(q.id),
    rfqId: String(q.rfqId),
    rfqCode: q.rfq.code,
    partnerId: String(q.partnerId),
    partnerName: q.partner.username,
    version: q.version,
    supersedes: q.supersedesId ? String(q.supersedesId) : null,
    status: lower(q.status),
    lines: q.lines.map((l) => ({
      productId: String(l.productId),
      variantId: 'default',
      description: l.description,
      boxes: l.boxes,
      unitPrice: l.unitPricePaisa,
    })),
    deliveryCharge: q.deliveryPaisa,
    discount: q.discountPaisa,
    vatRateBps: q.vatBps,
    totals: toTotals(q),
    validUntil: iso(q.validUntil),
    leadTimeDays: q.leadTimeDays,
    terms: q.terms,
    lots: [],
    createdAt: iso(q.createdAt),
  };
}

function toSnapshotDto(s) {
  return {
    id: String(s.id),
    orderId: String(s.orderId),
    quotationId: String(s.quotationId),
    hash: s.hash,
    terms: JSON.parse(s.payload),
    createdAt: iso(s.createdAt),
  };
}

function toOrderDto(o) {
  const first = o.items[0];
  const itemsTotal = o.items.reduce((s, i) => s + toPaisa(i.pricePerBox) * i.quantityBoxes, 0);
  const total = toPaisa(o.totalAmount);
  return {
    id: String(o.id),
    code: code('ORD', o.id),
    customerId: String(o.customerId),
    customerName: o.customer.username,
    partnerId: first ? String(first.partnerId) : '',
    partnerName: first ? first.partner.username : '',
    source: o.snapshot ? 'quotation' : 'cart',
    quotationId: o.snapshot ? String(o.snapshot.quotationId) : null,
    snapshotId: o.snapshot ? String(o.snapshot.id) : null,
    items: o.items.map((i) => ({
      productId: i.productId ? String(i.productId) : '',
      variantId: 'default',
      name: loc(i.productName),
      boxes: i.quantityBoxes,
      unitPrice: toPaisa(i.pricePerBox),
      lotNo: '',
      shadeCode: '',
      caliber: '',
    })),
        totals: o.snapshot
      ? (() => {
          const t = JSON.parse(o.snapshot.payload);
          return {
            subtotal: t.subtotalPaisa,
            discount: t.discountPaisa,
            delivery: t.deliveryPaisa,
            vat: t.vatPaisa,
            total: t.totalPaisa,
          };
        })()
      : { subtotal: itemsTotal, discount: 0, delivery: 0, vat: Math.max(total - itemsTotal, 0), total },
    deliveryConfirmed: false,
    status: ORDER_STATUS[o.status],
    payment: { method: 'cod', status: 'unpaid' },
    address: {
      label: 'Delivery',
      recipient: o.customer.username,
      phone: o.phone,
      district: '',
      area: '',
      line: o.deliveryAddress,
    },
    delivery: { assignee: null, assigneeType: null, vehicle: null, eta: null },
    timeline: [{ status: ORDER_STATUS[o.status], at: iso(o.createdAt), by: o.customer.username }],
    issue: null,
    createdAt: iso(o.createdAt),
  };
}

module.exports = {
  rfqInclude, quotationInclude, orderInclude,
  toRfqDto, toQuotationDto, toSnapshotDto, toOrderDto,
  code,
};