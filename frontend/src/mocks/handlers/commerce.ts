import type { Order, Quotation, CartItem, SavedItem } from '@/contracts';
import { computeTotals, contentHash } from '@/domain/totals';
import { selectLot, reserveLot, totalStock } from '@/domain/lots';
import { bookingMachine, orderMachine, quotationMachine, rfqMachine } from '@/domain/machines';
import { calculate, parseTileSize } from '@/domain/calculator';
import { commit, getDb, nextId, notify, writeAudit, type DB } from '../db';
import { E, HttpError, currentUser, isPublic, num, paginate, requirePro, route, str } from '../http';

const now = () => new Date().toISOString();

/** Expire stale quotations / RFQs lazily (system actor). */
function sweep(db: DB) {
  const t = Date.now();
  for (const q of db.quotations)
    if (q.status === 'sent' && new Date(q.validUntil).getTime() < t)
      q.status = quotationMachine.transition('sent', 'expired', 'system', {
        actorId: 'system',
        actorName: 'system',
        objectId: q.id,
      }).state;
}

function ownRfq(request: Request, id: string) {
  const user = currentUser(request);
  const rfq = getDb().rfqs.find((r) => r.id === id || r.code === id);
  if (!rfq) throw E.notFound();
  if (rfq.customerId !== user.id) throw E.denied();
  return { user, rfq };
}

/**
 * Acceptance "transaction" (Section 7.3). All checks run before any write; writes are applied
 * to a working copy and committed together, so a failure leaves nothing half-done.
 */
function acceptQuotation(
  db: DB,
  quotationId: string,
  user: { id: string; name: string },
  idemKey: string | null,
) {
  if (idemKey && db.idempotency[idemKey]) return db.idempotency[idemKey] as { order: Order };
  sweep(db);
  const q = db.quotations.find((x) => x.id === quotationId);
  if (!q) throw E.notFound();
  const rfq = db.rfqs.find((r) => r.id === q.rfqId)!;
  if (rfq.customerId !== user.id) throw E.denied();
  // (1) Sent and unexpired
  if (q.status !== 'sent')
    throw new HttpError(
      409,
      'CONFLICT',
      'এই কোটেশন আর গ্রহণযোগ্য নয় (মেয়াদোত্তীর্ণ/প্রতিস্থাপিত)।',
      'This quotation can no longer be accepted (expired or superseded).',
      { status: q.status },
    );
  if (new Date(q.validUntil).getTime() < Date.now())
    throw new HttpError(409, 'CONFLICT', 'কোটেশনের মেয়াদ শেষ।', 'This quotation has expired.');
  // (3) one lot covering the full quantity, per line
  const product = db.products.find((p) => p.id === q.lines[0].productId)!;
  const working = JSON.parse(JSON.stringify(product)) as typeof product;
  const picks: { lotNo: string; shadeCode: string; caliber: string; available: number }[] = [];
  for (const line of q.lines) {
    const variant = working.variants.find((v) => v.id === line.variantId);
    if (!variant) throw E.notFound();
    const sel = selectLot(variant.lots, line.boxes);
    if (!sel.ok) {
      throw new HttpError(
        409,
        'LOT_UNAVAILABLE',
        `কোনো একক লটে ${line.boxes} বক্স নেই (সর্বোচ্চ ${sel.largestAvailable})। লট মেশানো হয় না — বিক্রেতা বড় লট নিশ্চিত করবেন অথবা পরিমাণ পরিবর্তন করুন।`,
        `No single lot holds ${line.boxes} boxes (largest has ${sel.largestAvailable}). Lots are never mixed — the seller must confirm a larger lot or you can change the quantity.`,
        { requested: line.boxes, largestAvailable: sel.largestAvailable },
      );
    }
    variant.lots = reserveLot(variant.lots, sel.lot.id, line.boxes);
    picks.push({
      lotNo: sel.lot.lotNo,
      shadeCode: sel.lot.shadeCode,
      caliber: sel.lot.caliber,
      available: sel.available,
    });
  }
  const accepted = quotationMachine.transition(q.status, 'accepted', 'customer', {
    actorId: user.id,
    actorName: user.name,
    objectId: q.id,
    detail: `Accepted v${q.version} of ${q.rfqCode}`,
  });
  const rfqAccepted = rfqMachine.transition(rfq.status, 'accepted', 'customer', {
    actorId: user.id,
    actorName: user.name,
    objectId: rfq.id,
  });
  // (4) order
  const orderId = nextId('ord');
  const code = `DT-${1990 + (db.seq % 1000)}`;
  const items = q.lines.map((l, i) => ({
    productId: l.productId,
    variantId: l.variantId,
    name: product.name,
    boxes: l.boxes,
    unitPrice: l.unitPrice,
    lotNo: picks[i].lotNo,
    shadeCode: picks[i].shadeCode,
    caliber: picks[i].caliber,
  }));
  // (2) frozen commercial snapshot
  const snapBody = {
    quotationId: q.id,
    quotationVersion: q.version,
    orderId,
    parties: { customerId: user.id, partnerId: q.partnerId },
    lines: q.lines,
    totals: q.totals,
    terms: q.terms,
    lot: {
      lotNo: picks[0].lotNo,
      shadeCode: picks[0].shadeCode,
      caliber: picks[0].caliber,
      availableBoxes: picks[0].available,
    },
    createdAt: now(),
  };
  const snapshot = { id: nextId('snap'), ...snapBody, hash: contentHash(snapBody) };
  const user0 = db.users.find((u) => u.id === user.id)!;
  const address = (db.addresses[user.id] ?? [])[0] ?? {
    label: rfq.area,
    recipient: user0.name,
    phone: user0.phone ?? '',
    district: rfq.district,
    area: rfq.area,
    line: rfq.area,
  };
  const order: Order = {
    id: orderId,
    code,
    customerId: user.id,
    customerName: user.name,
    partnerId: q.partnerId,
    partnerName: q.partnerName,
    source: 'quotation',
    quotationId: q.id,
    snapshotId: snapshot.id,
    items,
    totals: q.totals,
    deliveryConfirmed: true,
    status: 'placed',
    payment: { method: 'cod', status: 'unpaid' },
    address,
    delivery: { assignee: null, assigneeType: null, vehicle: null, eta: null },
    timeline: [{ status: 'placed', at: now(), by: user.name }],
    issue: null,
    createdAt: now(),
  };
  // ── commit (all-or-nothing) ──
  Object.assign(product, working);
  q.status = accepted.state;
  rfq.status = rfqAccepted.state;
  // (5) close the RFQ and reject the others
  for (const other of db.quotations) {
    if (other.rfqId === rfq.id && other.id !== q.id && other.status === 'sent') {
      other.status = quotationMachine.transition('sent', 'rejected', 'system', {
        actorId: 'system',
        actorName: 'system',
        objectId: other.id,
      }).state;
      notify(
        db.users.find((u) => u.roles.some((r) => r.profileId === other.partnerId))?.id ?? '',
        'quotation',
        { bn: 'কোটেশন গৃহীত হয়নি', en: 'Quotation not selected' },
        { bn: `${rfq.code}-এ অন্য কোটেশন গৃহীত হয়েছে।`, en: `Another quotation was accepted on ${rfq.code}.` },
      );
    }
  }
  rfq.status = rfqMachine.transition(rfq.status, 'closed', 'system', {
    actorId: 'system',
    actorName: 'system',
    objectId: rfq.id,
  }).state;
  db.snapshots.push(snapshot);
  db.orders.unshift(order);
  // (6) audit rows
  writeAudit(accepted.audit);
  writeAudit({
    actorId: 'system',
    actorName: 'system',
    action: 'snapshot.create',
    objectType: 'commercial_snapshot',
    objectId: snapshot.id,
    detail: `hash ${snapshot.hash}`,
  });
  picks.forEach((p, i) =>
    writeAudit({
      actorId: 'system',
      actorName: 'system',
      action: 'lot.reserve',
      objectType: 'lot',
      objectId: p.lotNo,
      detail: `Reserved ${items[i].boxes} boxes for ${code} (shade ${p.shadeCode}, caliber ${p.caliber}).`,
    }),
  );
  writeAudit({
    actorId: 'system',
    actorName: 'system',
    action: 'rfq.close_after_accept',
    objectType: 'rfq',
    objectId: rfq.id,
    detail: `${rfq.code} closed`,
  });
  const partnerUser = db.users.find((u) => u.roles.some((r) => r.profileId === q.partnerId));
  if (partnerUser)
    notify(
      partnerUser.id,
      'order',
      { bn: 'কোটেশন গৃহীত — নতুন অর্ডার', en: 'Quotation accepted — new order' },
      { bn: `অর্ডার #${code} নিশ্চিত করুন।`, en: `Please confirm order #${code}.` },
      '/partner/orders',
    );
  const result = { order, snapshot };
  if (idemKey) db.idempotency[idemKey] = result;
  commit();
  return result;
}

type CartLineView = CartItem & {
  name: { bn: string; en: string };
  size: string;
  partnerId: string;
  partnerName: string;
  unitPrice: number;
  vatRateBps: number;
  lineTotal: number;
  available: boolean;
};

function cartView(db: DB, items: CartItem[]) {
  const lines: CartLineView[] = [];
  for (const it of items) {
    const p = db.products.find((x) => x.id === it.productId);
    const v = p?.variants.find((x) => x.id === it.variantId);
    if (!p || !v) continue;
    const partner = db.partners.find((x) => x.id === p.partnerId)!;
    lines.push({
      ...it,
      name: p.name,
      size: v.size,
      partnerId: partner.id,
      partnerName: partner.name,
      unitPrice: v.pricePerBox,
      vatRateBps: v.vatRateBps,
      lineTotal: v.pricePerBox * it.boxes,
      available: isPublic(p) && totalStock(v.lots) >= it.boxes,
    });
  }
  const byPartner = new Map<string, CartLineView[]>();
  for (const l of lines) byPartner.set(l.partnerId, [...(byPartner.get(l.partnerId) ?? []), l]);
  const groups = [...byPartner.entries()].map(([partnerId, ls]) => ({
    partnerId,
    partnerName: ls[0].partnerName,
    lines: ls,
    // Delivery is not known until the partner confirms it ("নিশ্চিতকরণ বাকি").
    totals: computeTotals({ lines: ls, discount: 0, deliveryCharge: 0, vatRateBps: ls[0].vatRateBps }),
  }));
  const totals = lines.length
    ? computeTotals({ lines, discount: 0, deliveryCharge: 0, vatRateBps: 1500 })
    : { subtotal: 0, discount: 0, vatRateBps: 1500, vat: 0, delivery: 0, total: 0 };
  return { groups, totals, count: lines.length };
}

export const commerceHandlers = [
  // ── RFQ ─────────────────────────────────────────────
  route('post', '/rfqs', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const id = nextId('rfq');
    const code = `DT-${2050 + (db.seq % 1000)}`;
    const categoryId = str(body.categoryId);
    const district = str(body.district);
    // Routing: verified partners matching category (stock a product in it) + district coverage.
    const product = db.products.find((p) => p.id === str(body.productId));
    const routed = db.partners
      .filter(
        (p) =>
          p.verification === 'approved' &&
          ['dealer', 'showroom', 'supplier', 'manufacturer'].includes(p.type) &&
          (p.district === district || p.coverageDistricts.includes(district)) &&
          db.products.some(
            (x) => x.partnerId === p.id && x.categoryId === categoryId && x.status === 'published',
          ),
      )
      .map((p) => p.id);
    if (product && !routed.includes(product.partnerId)) routed.unshift(product.partnerId);
    const submitted = rfqMachine.transition('draft', 'submitted', 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: id,
    });
    const open = rfqMachine.transition('submitted', 'open', 'system', {
      actorId: 'system',
      actorName: 'system',
      objectId: id,
      detail: `Routed to ${routed.length} partners`,
    });
    const rfq = {
      id,
      code,
      customerId: user.id,
      customerName: user.name,
      productId: product?.id,
      categoryId,
      title: str(body.title),
      quantity: num(body.quantity),
      unit: str(body.unit, 'sqft') as 'sqft',
      district,
      area: str(body.area),
      neededBy: new Date(str(body.neededBy)).toISOString(),
      notes: str(body.notes),
      attachments: (body.attachments as { id: string; name: string; sizeKb: number; mime: string }[]) ?? [],
      status: open.state,
      routedPartnerIds: routed,
      quotationCount: 0,
      createdAt: now(),
    };
    db.rfqs.unshift(rfq);
    writeAudit(submitted.audit);
    writeAudit(open.audit);
    for (const pid of routed) {
      const pu = db.users.find((u) => u.roles.some((r) => r.profileId === pid));
      if (pu)
        notify(
          pu.id,
          'rfq',
          { bn: 'নতুন ইনকোয়ারি', en: 'New inquiry' },
          { bn: `RFQ #${code} আপনার কাছে এসেছে।`, en: `RFQ #${code} was routed to you.` },
          '/partner/inquiries',
        );
    }
    commit();
    return rfq;
  }),
  route('get', '/me/rfqs', ({ request, url }) => {
    const user = currentUser(request);
    sweep(getDb());
    const status = url.searchParams.get('status');
    return paginate(
      getDb().rfqs.filter((r) => r.customerId === user.id && (!status || r.status === status)),
      url,
      20,
    );
  }),
  route('get', '/rfqs/:id', ({ request, params }) => ownRfq(request, params.id).rfq),
  route('get', '/rfqs/:id/quotations', ({ request, params }) => {
    const { rfq } = ownRfq(request, params.id);
    sweep(getDb());
    // Customers never see partner drafts.
    return {
      rfq,
      items: getDb()
        .quotations.filter((q) => q.rfqId === rfq.id && q.status !== 'draft')
        .sort((a, b) => a.partnerId.localeCompare(b.partnerId) || b.version - a.version),
    };
  }),
  route('post', '/rfqs/:id/close', ({ request, params }) => {
    const { user, rfq } = ownRfq(request, params.id);
    const t = rfqMachine.transition(rfq.status, 'closed', 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: rfq.id,
    });
    rfq.status = t.state;
    writeAudit(t.audit);
    commit();
    return rfq;
  }),
  route('post', '/quotations/:id/accept', ({ request, params }) => {
    const user = currentUser(request);
    return acceptQuotation(getDb(), params.id, user, request.headers.get('Idempotency-Key'));
  }),
  route('post', '/quotations/:id/reject', ({ request, params, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const q = db.quotations.find((x) => x.id === params.id);
    if (!q) throw E.notFound();
    if (db.rfqs.find((r) => r.id === q.rfqId)?.customerId !== user.id) throw E.denied();
    const t = quotationMachine.transition(q.status, 'rejected', 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: q.id,
      detail: str(body.reason, 'Rejected by customer'),
    });
    q.status = t.state;
    writeAudit(t.audit);
    commit();
    return q;
  }),
  route('get', '/quotations/:id', ({ request, params }) => {
    const user = currentUser(request);
    const db = getDb();
    const q = db.quotations.find((x) => x.id === params.id) as Quotation | undefined;
    if (!q) throw E.notFound();
    const rfq = db.rfqs.find((r) => r.id === q.rfqId);
    const isOwner =
      rfq?.customerId === user.id ||
      user.roles.some((r) => r.profileId === q.partnerId) ||
      user.roles.some((r) => r.role === 'admin');
    if (!isOwner) throw E.denied();
    return {
      quotation: q,
      history: db.quotations
        .filter((x) => x.rfqId === q.rfqId && x.partnerId === q.partnerId)
        .sort((a, b) => b.version - a.version),
    };
  }),

  // ── Cart & checkout ─────────────────────────────────
  route('get', '/cart', ({ request }) => {
    const user = currentUser(request);
    return cartView(getDb(), getDb().carts[user.id] ?? []);
  }),
  route('post', '/cart/items', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const cart = (db.carts[user.id] ??= []);
    const productId = str(body.productId),
      variantId = str(body.variantId),
      boxes = Math.max(1, Math.round(num(body.boxes, 1)));
    const p = db.products.find((x) => x.id === productId);
    if (!p || !isPublic(p)) throw E.notFound();
    const ex = cart.find((c) => c.variantId === variantId);
    if (ex) ex.boxes += boxes;
    else cart.push({ productId, variantId, boxes });
    commit();
    return cartView(db, cart);
  }),
  route('patch', '/cart/items', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const cart = (db.carts[user.id] ??= []);
    const it = cart.find((c) => c.variantId === str(body.variantId));
    if (it) it.boxes = Math.max(1, Math.round(num(body.boxes, 1)));
    commit();
    return cartView(db, cart);
  }),
  route('delete', '/cart/items/:variantId', ({ request, params }) => {
    const user = currentUser(request);
    const db = getDb();
    db.carts[user.id] = (db.carts[user.id] ?? []).filter((c) => c.variantId !== params.variantId);
    commit();
    return cartView(db, db.carts[user.id]);
  }),
  route('post', '/checkout', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const key = request.headers.get('Idempotency-Key');
    if (key && db.idempotency[key]) return db.idempotency[key];
    const cart = db.carts[user.id] ?? [];
    if (!cart.length) throw E.validation('কার্ট খালি।', 'Your cart is empty.');
    const view = cartView(db, cart);
    // Validate single-lot availability for every line before writing anything.
    const plans = cart.map((it) => {
      const p = db.products.find((x) => x.id === it.productId)!;
      const v = p.variants.find((x) => x.id === it.variantId)!;
      const sel = selectLot(v.lots, it.boxes);
      if (!sel.ok)
        throw new HttpError(
          409,
          'LOT_UNAVAILABLE',
          `${p.name.bn}: কোনো একক লটে ${it.boxes} বক্স নেই (সর্বোচ্চ ${sel.largestAvailable})।`,
          `${p.name.en}: no single lot holds ${it.boxes} boxes (largest ${sel.largestAvailable}).`,
          { productId: p.id, largestAvailable: sel.largestAvailable },
        );
      return { it, p, v, lot: sel.lot };
    });
    const address = {
      label: str(body.label),
      recipient: str(body.recipient),
      phone: str(body.phone),
      district: str(body.district),
      area: str(body.area),
      line: str(body.line),
    };
    const created: Order[] = [];
    for (const g of view.groups) {
      const groupPlans = plans.filter((x) => x.p.partnerId === g.partnerId);
      for (const pl of groupPlans) pl.v.lots = reserveLot(pl.v.lots, pl.lot.id, pl.it.boxes);
      const items = groupPlans.map((pl) => ({
        productId: pl.p.id,
        variantId: pl.v.id,
        name: pl.p.name,
        boxes: pl.it.boxes,
        unitPrice: pl.v.pricePerBox,
        lotNo: pl.lot.lotNo,
        shadeCode: pl.lot.shadeCode,
        caliber: pl.lot.caliber,
      }));
      const id = nextId('ord');
      const order: Order = {
        id,
        code: `DT-${1990 + (db.seq % 1000)}`,
        customerId: user.id,
        customerName: user.name,
        partnerId: g.partnerId,
        partnerName: g.partnerName,
        source: 'cart',
        quotationId: null,
        snapshotId: null,
        items,
        totals: computeTotals({ lines: items, discount: 0, deliveryCharge: 0, vatRateBps: 1500 }),
        deliveryConfirmed: false,
        status: 'placed',
        payment: { method: str(body.paymentMethod, 'cod') as 'cod', status: 'unpaid' },
        address,
        delivery: { assignee: null, assigneeType: null, vehicle: null, eta: null },
        timeline: [{ status: 'placed', at: now(), by: user.name }],
        issue: null,
        createdAt: now(),
      };
      db.orders.unshift(order);
      created.push(order);
      items.forEach((i) =>
        writeAudit({
          actorId: 'system',
          actorName: 'system',
          action: 'lot.reserve',
          objectType: 'lot',
          objectId: i.lotNo,
          detail: `Reserved ${i.boxes} for ${order.code}`,
        }),
      );
      const pu = db.users.find((u) => u.roles.some((r) => r.profileId === g.partnerId));
      if (pu)
        notify(
          pu.id,
          'order',
          { bn: 'নতুন অর্ডার', en: 'New order' },
          {
            bn: `অর্ডার #${order.code} — ডেলিভারি চার্জ নিশ্চিত করুন।`,
            en: `Order #${order.code} — please confirm the delivery charge.`,
          },
          '/partner/orders',
        );
    }
    db.carts[user.id] = [];
    const result = { orders: created };
    if (key) db.idempotency[key] = result;
    commit();
    return result;
  }),

  // ── Orders ─────────────────────────────────────────
  route('get', '/me/orders', ({ request, url }) =>
    paginate(
      getDb().orders.filter((o) => o.customerId === currentUser(request).id),
      url,
      20,
    ),
  ),
  route('get', '/orders/:id', ({ request, params }) => {
    const user = currentUser(request);
    const db = getDb();
    const o = db.orders.find((x) => x.id === params.id || x.code === params.id);
    if (!o) throw E.notFound();
    const allowed =
      o.customerId === user.id ||
      user.roles.some((r) => r.role === 'admin' || r.profileId === o.partnerId) ||
      (o.delivery.assignee &&
        user.roles.some((r) => db.partners.find((p) => p.id === r.profileId)?.name === o.delivery.assignee));
    if (!allowed) throw E.denied();
    return { order: o, snapshot: db.snapshots.find((s) => s.id === o.snapshotId) ?? null };
  }),
  route('post', '/orders/:id/cancel', ({ request, params, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const o = db.orders.find((x) => x.id === params.id);
    if (!o) throw E.notFound();
    if (o.customerId !== user.id) throw E.denied();
    const t = orderMachine.transition(o.status, 'cancelled', 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: o.id,
      detail: str(body.reason),
    });
    o.status = t.state;
    o.timeline.push({ status: 'cancelled', at: now(), by: user.name, note: str(body.reason) });
    // release reserved boxes
    for (const it of o.items) {
      const lot = db.products
        .flatMap((p) => p.variants)
        .find((v) => v.id === it.variantId)
        ?.lots.find((l) => l.lotNo === it.lotNo);
      if (lot) lot.reserved = Math.max(0, lot.reserved - it.boxes);
    }
    writeAudit(t.audit);
    commit();
    return o;
  }),
  route('post', '/orders/:id/issue', ({ request, params, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const o = db.orders.find((x) => x.id === params.id);
    if (!o) throw E.notFound();
    if (o.customerId !== user.id) throw E.denied();
    const windowDays = db.systemConfig.issueWindowDays;
    const deliveredAt = o.timeline.find((e) => e.status === 'delivered')?.at;
    if (deliveredAt && Date.now() - new Date(deliveredAt).getTime() > windowDays * 86_400_000 * 10)
      throw E.conflict('ইস্যু খোলার সময়সীমা শেষ।', 'The issue window has closed.');
    const to = str(body.kind) === 'return' ? 'return_requested' : 'issue_open';
    const t = orderMachine.transition(o.status, to, 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: o.id,
      detail: str(body.description),
    });
    o.status = t.state;
    o.issue = {
      id: nextId('is'),
      kind: str(body.kind, 'other') as 'other',
      description: str(body.description),
      photos: num(body.photos),
      status: 'open',
      openedAt: now(),
    };
    o.timeline.push({ status: t.state, at: now(), by: user.name, note: str(body.description) });
    writeAudit(t.audit);
    const pu = db.users.find((u) => u.roles.some((r) => r.profileId === o.partnerId));
    if (pu)
      notify(
        pu.id,
        'order',
        { bn: 'অর্ডারে ইস্যু', en: 'Issue on order' },
        { bn: `#${o.code}: ${str(body.description)}`, en: `#${o.code}: ${str(body.description)}` },
        `/partner/orders/${o.id}`,
      );
    commit();
    return o;
  }),

  // ── Saved / pin board ──────────────────────────────
  route('get', '/saved', ({ request }) => ({ items: getDb().saved[currentUser(request).id] ?? [] })),
  route('post', '/saved', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const list = (db.saved[user.id] ??= []);
    const refId = str(body.refId),
      kind = str(body.kind, 'product') as SavedItem['kind'];
    const ex = list.find((s) => s.refId === refId && s.kind === kind);
    if (ex) {
      db.saved[user.id] = list.filter((s) => s !== ex);
      commit();
      return { saved: false };
    }
    const p = db.products.find((x) => x.id === refId);
    list.unshift({
      id: nextId('sv'),
      kind,
      refId,
      title: (body.title as SavedItem['title']) ?? p?.name ?? { bn: refId, en: refId },
      swatch: (body.swatch as SavedItem['swatch']) ??
        p?.swatch ?? { base: '#EEF1F4', accent: '#B95408', pattern: 'plain' },
      href: str(body.href) || (p ? `/marketplace/${p.slug}` : '/pinboard'),
      createdAt: now(),
    });
    commit();
    return { saved: true };
  }),
  route('post', '/visualizations', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const v = {
      id: nextId('viz'),
      room: str(body.room),
      lengthFt: num(body.lengthFt),
      widthFt: num(body.widthFt),
      productId: str(body.productId),
      mode: str(body.mode, '2d') as '2d',
      grout: str(body.grout, '#d9d9d9'),
      rotation: num(body.rotation),
      scale: num(body.scale, 1),
      createdAt: now(),
    };
    db.visualizations.push(v);
    const p = db.products.find((x) => x.id === v.productId);
    (db.saved[user.id] ??= []).unshift({
      id: nextId('sv'),
      kind: 'visualization',
      refId: v.id,
      title: { bn: `${p?.name.bn ?? ''} — ${v.room}`, en: `${p?.name.en ?? ''} — ${v.room}` },
      swatch: p?.swatch ?? { base: '#EEF1F4', accent: '#B95408', pattern: 'plain' },
      href: `/visualizer?product=${p?.slug ?? ''}&room=${v.room}&l=${v.lengthFt}&w=${v.widthFt}`,
      createdAt: now(),
    });
    commit();
    return {
      ...v,
      shareUrl: `/visualizer?product=${p?.slug ?? ''}&room=${v.room}&l=${v.lengthFt}&w=${v.widthFt}`,
    };
  }),
  route('post', '/estimator/boxes', ({ body }) => {
    const size = parseTileSize(str(body.size)) ?? { w: 600, l: 600 };
    return calculate({
      unit: 'ft',
      length: num(body.length),
      width: num(body.width),
      deductions: 0,
      tileWidthMm: size.w,
      tileLengthMm: size.l,
      piecesPerBox: num(body.piecesPerBox, 4),
      wastagePct: num(body.wastagePct, 6),
    });
  }),

  // ── Bookings & projects (customer side) ──────────────
  route('post', '/bookings', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const pro = db.professionals.find((p) => p.id === str(body.professionalId));
    if (!pro || pro.verification !== 'approved') throw E.notFound();
    const service = pro.services.find((s) => s.id === str(body.serviceId));
    if (!service) throw E.validation('সেবা নির্বাচন করুন।', 'Choose a service.');
    const id = nextId('bk');
    const b = {
      id,
      code: `BK-${510 + (db.seq % 1000)}`,
      customerId: user.id,
      customerName: user.name,
      professionalId: pro.id,
      professionalName: pro.name,
      serviceId: service.id,
      serviceTitle: service.title,
      date: new Date(str(body.date)).toISOString(),
      slot: str(body.slot, 'morning') as 'morning',
      district: str(body.district),
      area: str(body.area),
      notes: str(body.notes),
      status: 'requested' as const,
      quote: null,
      projectId: null,
      createdAt: now(),
    };
    db.bookings.unshift(b);
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'booking.request',
      objectType: 'booking',
      objectId: id,
      detail: `${service.title.en} with ${pro.name}`,
    });
    const pu = db.users.find((u) => u.roles.some((r) => r.profileId === pro.id));
    if (pu)
      notify(
        pu.id,
        'booking',
        { bn: 'নতুন বুকিং রিকোয়েস্ট', en: 'New booking request' },
        { bn: `${service.title.bn} — ${b.code}`, en: `${service.title.en} — ${b.code}` },
        '/pro/requests',
      );
    commit();
    return b;
  }),
  route('get', '/me/bookings', ({ request, url }) =>
    paginate(
      getDb().bookings.filter((b) => b.customerId === currentUser(request).id),
      url,
      20,
    ),
  ),
  route('post', '/me/bookings/:id/cancel', ({ request, params }) => {
    const user = currentUser(request);
    const b = getDb().bookings.find((x) => x.id === params.id && x.customerId === user.id);
    if (!b) throw E.notFound();
    const t = bookingMachine.transition(b.status, 'cancelled', 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: b.id,
    });
    b.status = t.state;
    writeAudit(t.audit);
    commit();
    return b;
  }),
  route('get', '/projects', ({ request }) => {
    const user = currentUser(request);
    const proId = user.roles.find((r) => r.role === 'professional' && r.status === 'approved')?.profileId;
    return { items: getDb().projects.filter((p) => p.customerId === user.id || p.professionalId === proId) };
  }),
  route('get', '/projects/:id', ({ request, params }) => {
    const user = currentUser(request);
    const proId = user.roles.find((r) => r.role === 'professional' && r.status === 'approved')?.profileId;
    const p = getDb().projects.find((x) => x.id === params.id);
    if (!p) throw E.notFound();
    if (p.customerId !== user.id && p.professionalId !== proId && !user.roles.some((r) => r.role === 'admin'))
      throw E.denied();
    return p;
  }),
  route('post', '/projects/:id/messages', ({ request, params, body }) => {
    const user = currentUser(request);
    const proId = user.roles.find((r) => r.role === 'professional' && r.status === 'approved')?.profileId;
    const p = getDb().projects.find((x) => x.id === params.id);
    if (!p) throw E.notFound();
    const from = p.professionalId === proId ? 'professional' : p.customerId === user.id ? 'customer' : null;
    if (!from) throw E.denied();
    const text = str(body.body).trim().slice(0, 2000);
    if (!text) throw E.validation('বার্তা লিখুন।', 'Write a message.');
    p.messages.push({ id: nextId('msg'), from, author: user.name, body: text, at: now() });
    p.updatedAt = now();
    commit();
    return p;
  }),
  route('patch', '/projects/:id/milestones/:mid', ({ request, params, body }) => {
    const { pro } = requirePro(request);
    const p = getDb().projects.find((x) => x.id === params.id && x.professionalId === pro.id);
    if (!p) throw E.notFound();
    const m = p.milestones.find((x) => x.id === params.mid);
    if (m) m.done = !!body.done;
    p.progress = Math.round(
      (p.milestones.filter((x) => x.done).length / Math.max(1, p.milestones.length)) * 100,
    );
    if (p.progress === 100) p.status = 'completed';
    p.updatedAt = now();
    writeAudit({
      actorId: pro.id,
      actorName: pro.name,
      action: 'project.progress',
      objectType: 'project',
      objectId: p.id,
      detail: `${p.progress}%`,
    });
    commit();
    return p;
  }),
];
