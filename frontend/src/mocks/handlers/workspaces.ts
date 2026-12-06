import type { Product, Quotation } from '@/contracts';
import { computeTotals } from '@/domain/totals';
import { selectLot, totalStock } from '@/domain/lots';
import {
  bookingMachine,
  orderMachine,
  productMachine,
  quotationMachine,
  rfqMachine,
} from '@/domain/machines';
import { commit, getDb, nextId, notify, writeAudit } from '../db';
import { E, currentUser, num, paginate, requirePartner, requirePro, route, str } from '../http';

const now = () => new Date().toISOString();
const REQUIRED_SPECS = ['waterAbsorption', 'pei', 'slipResistance', 'thicknessMm'] as const;

export function missingSpecs(p: Product): string[] {
  const miss: string[] = [];
  const tileLike = ['c-floor', 'c-wall'].includes(p.categoryId);
  if (tileLike) for (const k of REQUIRED_SPECS) if (!p.specs[k]) miss.push(k);
  if (!p.specs.origin) miss.push('origin');
  if (!p.specs.usage.bn || !p.specs.usage.en) miss.push('usage');
  for (const v of p.variants) {
    if (!v.size) miss.push('size');
    if (!v.finish) miss.push('finish');
    if (!v.piecesPerBox) miss.push('piecesPerBox');
    if (!v.coveragePerBoxSqft) miss.push('coveragePerBox');
  }
  return [...new Set(miss)];
}

const inboxStatus = (partnerId: string, rfqId: string): 'new' | 'review' | 'quoted' => {
  const db = getDb();
  if (db.quotations.some((q) => q.rfqId === rfqId && q.partnerId === partnerId && q.status !== 'draft'))
    return 'quoted';
  return (db.partnerViews[partnerId] ?? []).includes(rfqId) ? 'review' : 'new';
};

export const partnerHandlers = [
  route('get', '/partner/me', ({ request }) => {
    // Gateway: also answers for pending/rejected memberships so the UI can render DT-100/DT-101.
    const user = currentUser(request);
    const m = user.roles.find((r) => r.role === 'partner');
    const db = getDb();
    const partner = m?.profileId ? (db.partners.find((p) => p.id === m.profileId) ?? null) : null;
    const app = db.roleApplications.find((a) => a.userId === user.id && a.role === 'partner') ?? null;
    return {
      membership: m ?? null,
      partner: m?.status === 'approved' ? partner : partner ? { ...partner, contact: null } : null,
      application: app,
    };
  }),
  route('get', '/partner/stats', ({ request }) => {
    const { partner } = requirePartner(request);
    const db = getDb();
    const inbox = db.rfqs.filter(
      (r) => r.routedPartnerIds.includes(partner.id) && ['open', 'quoted'].includes(r.status),
    );
    const fields = [
      partner.about.bn,
      partner.area,
      partner.branches.length,
      partner.brands.length,
      partner.coverageDistricts.length,
      partner.contact,
    ];
    return {
      activeProducts: db.products.filter((p) => p.partnerId === partner.id && p.status === 'published')
        .length,
      newInquiries: inbox.filter((r) => inboxStatus(partner.id, r.id) === 'new').length,
      pendingQuotations: db.quotations.filter((q) => q.partnerId === partner.id && q.status === 'sent')
        .length,
      activeOrders: db.orders.filter(
        (o) => o.partnerId === partner.id && !['delivered', 'cancelled', 'refunded'].includes(o.status),
      ).length,
      profileCompletion: Math.round((fields.filter(Boolean).length / fields.length) * 100),
    };
  }),
  route('patch', '/partner/profile', ({ request, body }) => {
    const { user, partner } = requirePartner(request);
    if (body.aboutBn) partner.about.bn = str(body.aboutBn);
    if (body.aboutEn) partner.about.en = str(body.aboutEn);
    if (body.area) partner.area = str(body.area);
    if (body.district) partner.district = str(body.district);
    if (Array.isArray(body.coverageDistricts)) partner.coverageDistricts = body.coverageDistricts as string[];
    if (Array.isArray(body.branches)) partner.branches = body.branches as typeof partner.branches;
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'partner.profile_update',
      objectType: 'partner',
      objectId: partner.id,
      detail: Object.keys(body).join(', '),
    });
    commit();
    return partner;
  }),

  // Catalog
  route('get', '/partner/products', ({ request, url }) => {
    const { partner } = requirePartner(request);
    const status = url.searchParams.get('status');
    const items = getDb()
      .products.filter((p) => p.partnerId === partner.id && (!status || p.status === status))
      .map((p) => ({
        ...p,
        stock: p.variants.reduce((s, v) => s + totalStock(v.lots), 0),
        missing: missingSpecs(p),
      }));
    return paginate(items, url, 20);
  }),
  route('get', '/partner/products/:id', ({ request, params }) => {
    const { partner } = requirePartner(request);
    const p = getDb().products.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!p) throw E.notFound();
    return { ...p, missing: missingSpecs(p) };
  }),
  route('post', '/partner/products', ({ request, body }) => {
    const { user, partner } = requirePartner(request);
    const db = getDb();
    const id = nextId('pr');
    const slug = `${str(body.nameEn)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}-${id}`;
    const p: Product = {
      id,
      slug,
      name: { bn: str(body.nameBn), en: str(body.nameEn) },
      description: { bn: str(body.descriptionBn), en: str(body.descriptionEn) },
      categoryId: str(body.categoryId),
      brandId: str(body.brandId),
      partnerId: partner.id,
      status: 'draft',
      spaces: (body.spaces as string[]) ?? ['living'],
      type: str(body.type, 'ceramic'),
      colour: str(body.colour, 'white'),
      design: str(body.design, 'plain'),
      specs: {
        origin: str(body.origin),
        usage: { bn: str(body.usage), en: str(body.usage) },
        waterAbsorption: str(body.waterAbsorption),
        pei: str(body.pei),
        slipResistance: str(body.slipResistance),
        thicknessMm: num(body.thicknessMm),
        antiSkid: !!body.antiSkid,
      },
      variants: [
        {
          id: `${id}-v0`,
          sku: `${partner.slug.slice(0, 3).toUpperCase()}-${id}`,
          size: str(body.size),
          finish: str(body.finish),
          pricePerBox: Math.round(num(body.pricePerBox) * 100),
          vatRateBps: 1500,
          piecesPerBox: num(body.piecesPerBox),
          coveragePerBoxSqft: num(body.coveragePerBoxSqft),
          weightPerBoxKg: num(body.weightPerBoxKg),
          unit: 'box',
          lots: [],
        },
      ],
      swatch: {
        base: str(body.swatchBase, '#EEF1F4'),
        accent: '#B95408',
        pattern: str(body.pattern, 'plain') as Product['swatch']['pattern'],
      },
      rating: 0,
      trending: 0,
      createdAt: now(),
    };
    db.products.unshift(p);
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'product.create',
      objectType: 'product',
      objectId: id,
      detail: p.name.en,
    });
    commit();
    return p;
  }),
  route('patch', '/partner/products/:id', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const p = getDb().products.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!p) throw E.notFound();
    if (['submitted', 'in_review'].includes(p.status))
      throw E.conflict('রিভিউ চলাকালীন সম্পাদনা করা যাবে না।', 'Listings under review cannot be edited.');
    const v = p.variants[0];
    if (body.nameBn) p.name.bn = str(body.nameBn);
    if (body.nameEn) p.name.en = str(body.nameEn);
    if (body.pricePerBox !== undefined) v.pricePerBox = Math.round(num(body.pricePerBox) * 100);
    for (const k of ['size', 'finish'] as const) if (body[k]) v[k] = str(body[k]);
    for (const k of ['piecesPerBox', 'coveragePerBoxSqft', 'weightPerBoxKg'] as const)
      if (body[k] !== undefined) v[k] = num(body[k]);
    for (const k of ['waterAbsorption', 'pei', 'slipResistance', 'origin'] as const)
      if (body[k] !== undefined) p.specs[k] = str(body[k]);
    if (body.thicknessMm !== undefined) p.specs.thicknessMm = num(body.thicknessMm);
    if (body.usage) p.specs.usage = { bn: str(body.usage), en: str(body.usage) };
    // Editing a published listing sends it back through moderation.
    if (p.status === 'published' && (body.nameBn || body.nameEn || body.size)) p.status = 'unpublished';
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'product.update',
      objectType: 'product',
      objectId: p.id,
      detail: Object.keys(body).join(', '),
    });
    commit();
    return p;
  }),
  route('post', '/partner/products/:id/submit', ({ request, params }) => {
    const { user, partner } = requirePartner(request);
    const p = getDb().products.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!p) throw E.notFound();
    const miss = missingSpecs(p);
    if (miss.length)
      throw E.validation(
        'প্রকাশের জন্য সব স্পেসিফিকেশন প্রয়োজন।',
        'All specifications are required for publication.',
        { missing: miss },
      );
    const t = productMachine.transition(p.status, 'submitted', 'partner', {
      actorId: user.id,
      actorName: user.name,
      objectId: p.id,
    });
    p.status = t.state;
    writeAudit(t.audit);
    commit();
    return p;
  }),
  route('post', '/partner/products/:id/unpublish', ({ request, params }) => {
    const { user, partner } = requirePartner(request);
    const p = getDb().products.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!p) throw E.notFound();
    const t = productMachine.transition(p.status, 'unpublished', 'partner', {
      actorId: user.id,
      actorName: user.name,
      objectId: p.id,
    });
    p.status = t.state;
    writeAudit(t.audit);
    commit();
    return p;
  }),
  route('post', '/partner/products/:id/lots', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const p = getDb().products.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!p) throw E.notFound();
    const v = p.variants.find((x) => x.id === str(body.variantId)) ?? p.variants[0];
    const lot = {
      id: nextId('lot'),
      lotNo: str(body.lotNo),
      shadeCode: str(body.shadeCode),
      caliber: str(body.caliber),
      boxes: Math.round(num(body.boxes)),
      reserved: 0,
      receivedAt: now(),
    };
    if (v.lots.some((l) => l.lotNo === lot.lotNo))
      throw E.conflict('এই লট নম্বর আগেই আছে।', 'This lot number already exists.');
    v.lots.push(lot);
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'lot.receive',
      objectType: 'lot',
      objectId: lot.lotNo,
      detail: `${lot.boxes} boxes, shade ${lot.shadeCode}, caliber ${lot.caliber}`,
    });
    commit();
    return p;
  }),
  route('patch', '/partner/lots/:lotId', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const lot = getDb()
      .products.filter((p) => p.partnerId === partner.id)
      .flatMap((p) => p.variants)
      .flatMap((v) => v.lots)
      .find((l) => l.id === params.lotId);
    if (!lot) throw E.notFound();
    const boxes = Math.round(num(body.boxes, lot.boxes));
    if (boxes < lot.reserved)
      throw E.conflict(
        'রিজার্ভ করা বক্সের চেয়ে কম স্টক রাখা যাবে না।',
        'Stock cannot go below reserved boxes.',
        { reserved: lot.reserved },
      );
    lot.boxes = boxes;
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'lot.adjust',
      objectType: 'lot',
      objectId: lot.lotNo,
      detail: `boxes → ${boxes}`,
    });
    commit();
    return lot;
  }),
  route('post', '/partner/import', ({ request, body }) => {
    const { user, partner } = requirePartner(request);
    const text = str(body.csv);
    const rows = text.split(/\r?\n/).filter((l) => l.trim());
    const header = (rows.shift() ?? '').split(',').map((h) => h.trim());
    const need = [
      'nameBn',
      'nameEn',
      'categoryId',
      'size',
      'finish',
      'pricePerBox',
      'piecesPerBox',
      'coveragePerBoxSqft',
    ];
    const missingCols = need.filter((n) => !header.includes(n));
    if (missingCols.length)
      throw E.validation('CSV-তে প্রয়োজনীয় কলাম নেই।', 'The CSV is missing required columns.', {
        missing: missingCols,
      });
    const errors: { row: number; message: string }[] = [];
    let accepted = 0;
    rows.forEach((line, i) => {
      const cells = line.split(',').map((c) => c.trim());
      const rec = Object.fromEntries(header.map((h, j) => [h, cells[j] ?? '']));
      const bad = need.filter((n) => !rec[n]);
      if (bad.length) {
        errors.push({ row: i + 2, message: `Missing: ${bad.join(', ')}` });
        return;
      }
      if (!Number.isFinite(Number(rec.pricePerBox))) {
        errors.push({ row: i + 2, message: 'pricePerBox must be a number' });
        return;
      }
      const db = getDb();
      const id = nextId('pr');
      db.products.unshift({
        id,
        slug: `${rec.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id}`,
        name: { bn: rec.nameBn, en: rec.nameEn },
        description: { bn: '', en: '' },
        categoryId: rec.categoryId,
        brandId: rec.brandId || 'b-rak',
        partnerId: partner.id,
        status: 'draft',
        spaces: ['living'],
        type: 'ceramic',
        colour: 'white',
        design: 'plain',
        specs: { origin: rec.origin ?? '', usage: { bn: '', en: '' }, antiSkid: false },
        variants: [
          {
            id: `${id}-v0`,
            sku: `IMP-${id}`,
            size: rec.size,
            finish: rec.finish,
            pricePerBox: Math.round(Number(rec.pricePerBox) * 100),
            vatRateBps: 1500,
            piecesPerBox: Number(rec.piecesPerBox),
            coveragePerBoxSqft: Number(rec.coveragePerBoxSqft),
            weightPerBoxKg: Number(rec.weightPerBoxKg || 1),
            unit: 'box',
            lots: [],
          },
        ],
        swatch: { base: '#EEF1F4', accent: '#B95408', pattern: 'plain' },
        rating: 0,
        trending: 0,
        createdAt: now(),
      });
      accepted++;
    });
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'product.bulk_import',
      objectType: 'partner',
      objectId: partner.id,
      detail: `${accepted} drafts, ${errors.length} errors`,
    });
    commit();
    return {
      id: nextId('imp'),
      fileName: str(body.fileName, 'import.csv'),
      rows: rows.length,
      accepted,
      errors,
      at: now(),
    };
  }),

  // Sales
  route('get', '/partner/inquiries', ({ request, url }) => {
    const { partner } = requirePartner(request);
    const filter = url.searchParams.get('status');
    const items = getDb()
      .rfqs.filter((r) => r.routedPartnerIds.includes(partner.id))
      .map((r) => ({ ...r, inbox: inboxStatus(partner.id, r.id) }))
      .filter((r) => !filter || r.inbox === filter)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return paginate(items, url, 20);
  }),
  route('get', '/partner/inquiries/:id', ({ request, params }) => {
    const { partner } = requirePartner(request);
    const db = getDb();
    const rfq = db.rfqs.find((r) => r.id === params.id && r.routedPartnerIds.includes(partner.id));
    if (!rfq) throw E.notFound();
    const seen = (db.partnerViews[partner.id] ??= []);
    if (!seen.includes(rfq.id)) seen.push(rfq.id);
    commit();
    const product = rfq.productId ? db.products.find((p) => p.id === rfq.productId) : null;
    const ownProducts = db.products.filter(
      (p) =>
        p.partnerId === partner.id &&
        p.status === 'published' &&
        (p.categoryId === rfq.categoryId || p.id === rfq.productId),
    );
    // Customer identity stays minimal (first name + area) — zero-PII toward partners until an order exists.
    return {
      rfq: { ...rfq, customerName: rfq.customerName.split(' ')[0] },
      product,
      ownProducts,
      inbox: inboxStatus(partner.id, rfq.id),
      myQuotations: db.quotations
        .filter((q) => q.rfqId === rfq.id && q.partnerId === partner.id)
        .sort((a, b) => b.version - a.version),
    };
  }),
  /** Create + send (or revise → v n+1, old one superseded). Sent quotations are never edited. */
  route('post', '/partner/inquiries/:id/quotations', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const db = getDb();
    const rfq = db.rfqs.find((r) => r.id === params.id && r.routedPartnerIds.includes(partner.id));
    if (!rfq) throw E.notFound();
    if (!['open', 'quoted'].includes(rfq.status))
      throw E.conflict('এই RFQ আর কোটেশন গ্রহণ করছে না।', 'This RFQ is no longer accepting quotations.');
    const product = db.products.find(
      (p) => p.partnerId === partner.id && p.variants.some((v) => v.id === str(body.variantId)),
    );
    if (!product)
      throw E.validation(
        'আপনার নিজের প্রকাশিত পণ্য নির্বাচন করুন।',
        'Choose one of your own published products.',
      );
    const variant = product.variants.find((v) => v.id === str(body.variantId))!;
    const boxes = Math.round(num(body.boxes));
    const lines = [
      {
        productId: product.id,
        variantId: variant.id,
        description: `${product.name.en} ${variant.size} (${variant.finish})`,
        boxes,
        unitPrice: Math.round(num(body.unitPrice) * 100),
      },
    ];
    const sel = selectLot(variant.lots, boxes);
    const prev = db.quotations
      .filter((q) => q.rfqId === rfq.id && q.partnerId === partner.id)
      .sort((a, b) => b.version - a.version)[0];
    const q: Quotation = {
      id: nextId('q'),
      rfqId: rfq.id,
      rfqCode: rfq.code,
      partnerId: partner.id,
      partnerName: partner.name,
      partnerVerified: true,
      version: (prev?.version ?? 0) + 1,
      status: 'draft',
      lines,
      deliveryCharge: Math.round(num(body.deliveryCharge) * 100),
      discount: Math.round(num(body.discount) * 100),
      vatRateBps: variant.vatRateBps,
      totals: computeTotals({
        lines,
        discount: Math.round(num(body.discount) * 100),
        deliveryCharge: Math.round(num(body.deliveryCharge) * 100),
        vatRateBps: variant.vatRateBps,
      }),
      validUntil: new Date(Date.now() + num(body.validityDays, 7) * 86_400_000).toISOString(),
      leadTimeDays: { min: num(body.leadMin), max: num(body.leadMax) },
      terms: { warranty: str(body.warranty), payment: str(body.payment) },
      lot: sel.ok
        ? {
            lotNo: sel.lot.lotNo,
            shadeCode: sel.lot.shadeCode,
            caliber: sel.lot.caliber,
            availableBoxes: sel.available,
          }
        : null,
      sentAt: null,
      supersedes: prev && prev.status === 'sent' ? prev.id : null,
      createdAt: now(),
    };
    const send = quotationMachine.transition('draft', 'sent', 'partner', {
      actorId: user.id,
      actorName: user.name,
      objectId: q.id,
      detail: `v${q.version} for ${rfq.code}`,
    });
    if (prev && prev.status === 'sent') {
      const sup = quotationMachine.transition('sent', 'superseded', 'partner', {
        actorId: user.id,
        actorName: user.name,
        objectId: prev.id,
        detail: `superseded by v${q.version}`,
      });
      prev.status = sup.state;
      writeAudit(sup.audit);
    }
    q.status = send.state;
    q.sentAt = now();
    db.quotations.push(q);
    if (rfq.status === 'open') {
      const t = rfqMachine.transition('open', 'quoted', 'system', {
        actorId: 'system',
        actorName: 'system',
        objectId: rfq.id,
      });
      rfq.status = t.state;
      writeAudit(t.audit);
    }
    rfq.quotationCount = db.quotations.filter((x) => x.rfqId === rfq.id && x.status !== 'superseded').length;
    writeAudit(send.audit);
    notify(
      rfq.customerId,
      'quotation',
      { bn: 'নতুন কোটেশন এসেছে', en: 'New quotation received' },
      {
        bn: `RFQ #${rfq.code}-এ ${partner.name} কোটেশন পাঠিয়েছে।`,
        en: `${partner.name} quoted on RFQ #${rfq.code}.`,
      },
      `/account/rfqs/${rfq.id}/quotations`,
    );
    commit();
    return q;
  }),
  route('get', '/partner/quotations', ({ request, url }) =>
    paginate(
      getDb()
        .quotations.filter((q) => q.partnerId === requirePartner(request).partner.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      url,
      20,
    ),
  ),
  route('get', '/partner/orders', ({ request, url }) => {
    const { partner } = requirePartner(request);
    const status = url.searchParams.get('status');
    const transport = partner.type === 'transport';
    return paginate(
      getDb().orders.filter(
        (o) =>
          (transport ? o.delivery.assignee === partner.name : o.partnerId === partner.id) &&
          (!status || o.status === status),
      ),
      url,
      20,
    );
  }),
  route('get', '/partner/orders/:id', ({ request, params }) => {
    const { partner } = requirePartner(request);
    const db = getDb();
    const o = db.orders.find(
      (x) => x.id === params.id && (x.partnerId === partner.id || x.delivery.assignee === partner.name),
    );
    if (!o) throw E.notFound();
    return {
      order: o,
      snapshot: db.snapshots.find((s) => s.id === o.snapshotId) ?? null,
      transporters: db.partners
        .filter(
          (p) =>
            p.type === 'transport' &&
            p.verification === 'approved' &&
            p.coverageDistricts.includes(o.address.district),
        )
        .map((p) => ({ id: p.id, name: p.name, fleet: p.fleet })),
    };
  }),
  route('post', '/partner/orders/:id/status', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const db = getDb();
    const o = db.orders.find(
      (x) => x.id === params.id && (x.partnerId === partner.id || x.delivery.assignee === partner.name),
    );
    if (!o) throw E.notFound();
    const actor = partner.type === 'transport' ? 'transport' : 'partner';
    const to = str(body.to) as typeof o.status;
    if (to === 'confirmed' && !o.deliveryConfirmed)
      throw E.conflict('আগে ডেলিভারি চার্জ নিশ্চিত করুন।', 'Confirm the delivery charge first.');
    const t = orderMachine.transition(o.status, to, actor, {
      actorId: user.id,
      actorName: user.name,
      objectId: o.id,
      detail: str(body.note),
    });
    o.status = t.state;
    o.timeline.push({ status: t.state, at: now(), by: partner.name, note: str(body.note) || undefined });
    if (to === 'refunded') o.payment.status = 'refunded';
    if (to === 'delivered' && o.payment.method === 'cod') o.payment.status = 'recorded';
    if (o.issue && ['delivered', 'refunded'].includes(to)) {
      o.issue.status = 'resolved';
      o.issue.resolution = str(body.note);
    }
    writeAudit(t.audit);
    notify(
      o.customerId,
      'order',
      { bn: 'অর্ডার আপডেট', en: 'Order update' },
      { bn: `#${o.code}: ${t.state}`, en: `#${o.code}: ${t.state.replace('_', ' ')}` },
      `/account/orders/${o.id}`,
    );
    commit();
    return o;
  }),
  route('post', '/partner/orders/:id/delivery-charge', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const o = getDb().orders.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!o) throw E.notFound();
    if (o.status !== 'placed')
      throw E.conflict('শুধু নতুন অর্ডারে চার্জ নিশ্চিত করা যায়।', 'Charges can only be confirmed on new orders.');
    o.totals = computeTotals({
      lines: o.items,
      discount: o.totals.discount,
      deliveryCharge: Math.round(num(body.amount) * 100),
      vatRateBps: o.totals.vatRateBps,
    });
    o.deliveryConfirmed = true;
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'order.delivery_charge',
      objectType: 'order',
      objectId: o.id,
      detail: `৳${num(body.amount)}`,
    });
    commit();
    return o;
  }),
  route('post', '/partner/orders/:id/assign', ({ request, params, body }) => {
    const { user, partner } = requirePartner(request);
    const db = getDb();
    const o = db.orders.find((x) => x.id === params.id && x.partnerId === partner.id);
    if (!o) throw E.notFound();
    const type = str(body.assigneeType) as 'own_vehicle' | 'transport_partner';
    const tp =
      type === 'transport_partner'
        ? db.partners.find((p) => p.id === str(body.transporterId) && p.type === 'transport')
        : null;
    if (type === 'transport_partner' && !tp)
      throw E.validation('ট্রান্সপোর্ট পার্টনার নির্বাচন করুন।', 'Choose a transport partner.');
    o.delivery = {
      assignee: tp ? tp.name : partner.name,
      assigneeType: type,
      vehicle: str(body.vehicle) || null,
      eta: str(body.eta) ? new Date(str(body.eta)).toISOString() : null,
    };
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'delivery.assign',
      objectType: 'order',
      objectId: o.id,
      detail: `${o.delivery.assignee} ${o.delivery.vehicle ?? ''}`,
    });
    if (tp) {
      const tu = db.users.find((u) => u.roles.some((r) => r.profileId === tp.id));
      if (tu)
        notify(
          tu.id,
          'delivery',
          { bn: 'নতুন ডেলিভারি অ্যাসাইনমেন্ট', en: 'New delivery assignment' },
          { bn: `অর্ডার #${o.code}`, en: `Order #${o.code}` },
          `/partner/deliveries/${o.id}`,
        );
    }
    commit();
    return o;
  }),
  route('get', '/partner/demand', ({ request }) => {
    const { partner } = requirePartner(request);
    return { items: getDb().demand[partner.id] ?? [] };
  }),
  route('get', '/partner/analytics', ({ request }) => {
    const { partner } = requirePartner(request);
    const db = getDb();
    const orders = db.orders.filter((o) => o.partnerId === partner.id);
    const quotes = db.quotations.filter((q) => q.partnerId === partner.id && q.status !== 'superseded');
    const routed = db.rfqs.filter((r) => r.routedPartnerIds.includes(partner.id));
    return {
      revenue: orders
        .filter((o) => !['cancelled', 'refunded'].includes(o.status))
        .reduce((s, o) => s + o.totals.total, 0),
      orders: orders.length,
      quoteRate: routed.length
        ? Math.round((new Set(quotes.map((q) => q.rfqId)).size / routed.length) * 100)
        : 0,
      winRate: quotes.length
        ? Math.round((quotes.filter((q) => q.status === 'accepted').length / quotes.length) * 100)
        : 0,
      topProducts: db.products
        .filter((p) => p.partnerId === partner.id && p.status === 'published')
        .sort((a, b) => b.trending - a.trending)
        .slice(0, 5)
        .map((p) => ({
          id: p.id,
          name: p.name,
          views: p.trending * 37,
          rfqs: Math.round(p.trending / 9),
          orders: Math.round(p.trending / 20),
        })),
      monthly: Array.from({ length: 6 }, (_, i) => ({
        month: i,
        orders: 4 + ((i * 7 + partner.id.length) % 9),
        rfqs: 9 + ((i * 5) % 11),
      })),
    };
  }),
];

export const proHandlers = [
  route('get', '/pro/me', ({ request }) => {
    const user = currentUser(request);
    const m = user.roles.find((r) => r.role === 'professional');
    const db = getDb();
    const pro = m?.profileId ? (db.professionals.find((p) => p.id === m.profileId) ?? null) : null;
    const app = db.roleApplications.find((a) => a.userId === user.id && a.role === 'professional') ?? null;
    return { membership: m ?? null, professional: pro, application: app };
  }),
  route('get', '/pro/stats', ({ request }) => {
    const { pro } = requirePro(request);
    const db = getDb();
    const bs = db.bookings.filter((b) => b.professionalId === pro.id);
    return {
      newRequests: bs.filter((b) => b.status === 'requested').length,
      upcomingBookings: bs.filter((b) => ['accepted', 'scheduled'].includes(b.status)).length,
      activeProjects: db.projects.filter((p) => p.professionalId === pro.id && p.status === 'active').length,
      rating: pro.rating,
    };
  }),
  route('patch', '/pro/profile', ({ request, body }) => {
    const { user, pro } = requirePro(request);
    if (body.bioBn) pro.bio.bn = str(body.bioBn);
    if (body.bioEn) pro.bio.en = str(body.bioEn);
    if (body.years !== undefined) pro.years = num(body.years);
    if (Array.isArray(body.skills)) pro.skills = body.skills as string[];
    if (Array.isArray(body.serviceAreas)) pro.serviceAreas = body.serviceAreas as string[];
    if (Array.isArray(body.availability)) pro.availability = body.availability as number[];
    if (body.rateFrom !== undefined) pro.rateFrom = Math.round(num(body.rateFrom) * 100);
    writeAudit({
      actorId: user.id,
      actorName: user.name,
      action: 'professional.profile_update',
      objectType: 'professional',
      objectId: pro.id,
      detail: Object.keys(body).join(', '),
    });
    commit();
    return pro;
  }),
  route('post', '/pro/services', ({ request, body }) => {
    const { pro } = requirePro(request);
    const s = {
      id: nextId('s'),
      title: { bn: str(body.titleBn), en: str(body.titleEn) },
      description: { bn: str(body.descriptionBn), en: str(body.descriptionEn) },
      priceFrom: Math.round(num(body.priceFrom) * 100),
      unit: str(body.unit, 'sqft') as 'sqft',
      durationDays: num(body.durationDays, 1),
      active: true,
    };
    pro.services.push(s);
    commit();
    return s;
  }),
  route('patch', '/pro/services/:id', ({ request, params, body }) => {
    const { pro } = requirePro(request);
    const s = pro.services.find((x) => x.id === params.id);
    if (!s) throw E.notFound();
    if (body.active !== undefined) s.active = !!body.active;
    if (body.priceFrom !== undefined) s.priceFrom = Math.round(num(body.priceFrom) * 100);
    if (body.titleBn) s.title.bn = str(body.titleBn);
    if (body.titleEn) s.title.en = str(body.titleEn);
    commit();
    return s;
  }),
  route('post', '/pro/portfolio', ({ request, body }) => {
    const { pro } = requirePro(request);
    const item = {
      id: nextId('pf'),
      title: { bn: str(body.titleBn), en: str(body.titleEn) },
      location: str(body.location),
      year: num(body.year, new Date().getFullYear()),
      swatch: {
        base: str(body.base, '#EEF1F4'),
        accent: '#B95408',
        pattern: str(body.pattern, 'ceramic') as 'ceramic',
      },
    };
    pro.portfolio.unshift(item);
    commit();
    return item;
  }),
  route('get', '/pro/requests', ({ request, url }) => {
    const { pro } = requirePro(request);
    const status = url.searchParams.get('status');
    return paginate(
      getDb().bookings.filter((b) => b.professionalId === pro.id && (!status || b.status === status)),
      url,
      20,
    );
  }),
  route('get', '/pro/bookings/:id', ({ request, params }) => {
    const { pro } = requirePro(request);
    const b = getDb().bookings.find((x) => x.id === params.id && x.professionalId === pro.id);
    if (!b) throw E.notFound();
    return b;
  }),
  route('post', '/pro/bookings/:id/status', ({ request, params, body }) => {
    const { user, pro } = requirePro(request);
    const db = getDb();
    const b = db.bookings.find((x) => x.id === params.id && x.professionalId === pro.id);
    if (!b) throw E.notFound();
    const to = str(body.to) as typeof b.status;
    const t = bookingMachine.transition(b.status, to, 'professional', {
      actorId: user.id,
      actorName: user.name,
      objectId: b.id,
      detail: str(body.reason),
    });
    b.status = t.state;
    if (body.quote !== undefined) b.quote = Math.round(num(body.quote) * 100);
    writeAudit(t.audit);
    // An accepted booking creates a project (Section 7.4).
    if (to === 'accepted' && !b.projectId) {
      const pid = nextId('prj');
      db.projects.unshift({
        id: pid,
        title: `${b.serviceTitle.bn} — ${b.area}`,
        location: `${b.area}, ${b.district}`,
        customerId: b.customerId,
        customerName: b.customerName,
        professionalId: pro.id,
        professionalName: pro.name,
        bookingId: b.id,
        rooms: [],
        progress: 0,
        status: 'active',
        milestones: [
          { id: 'm1', title: { bn: 'সাইট ভিজিট', en: 'Site visit' }, due: b.date, done: false },
          {
            id: 'm2',
            title: { bn: 'কাজ সম্পন্ন', en: 'Work complete' },
            due: new Date(new Date(b.date).getTime() + 5 * 86_400_000).toISOString(),
            done: false,
          },
        ],
        messages: [],
        files: [],
        linked: { rfqIds: [], orderIds: [], calcIds: [] },
        updatedAt: now(),
      });
      b.projectId = pid;
      writeAudit({
        actorId: 'system',
        actorName: 'system',
        action: 'project.create',
        objectType: 'project',
        objectId: pid,
        detail: `From booking ${b.code}`,
      });
    }
    notify(
      b.customerId,
      'booking',
      { bn: 'বুকিং আপডেট', en: 'Booking update' },
      { bn: `${b.code}: ${t.state}`, en: `${b.code}: ${t.state}` },
      '/account/bookings',
    );
    commit();
    return b;
  }),
  route('get', '/pro/reviews', ({ request }) => {
    const { pro } = requirePro(request);
    return { items: getDb().reviews.filter((r) => r.targetType === 'professional' && r.targetId === pro.id) };
  }),
  route('post', '/reviews', ({ request, body }) => {
    const user = currentUser(request);
    const db = getDb();
    const b = db.bookings.find((x) => x.id === str(body.bookingId) && x.customerId === user.id);
    if (!b) throw E.notFound();
    const t = bookingMachine.transition(b.status, 'reviewed', 'customer', {
      actorId: user.id,
      actorName: user.name,
      objectId: b.id,
    });
    b.status = t.state;
    db.reviews.unshift({
      id: nextId('rv'),
      targetType: 'professional',
      targetId: b.professionalId,
      author: user.name.split(' ')[0],
      rating: num(body.rating, 5),
      body: { bn: str(body.body), en: str(body.body) },
      at: now(),
    });
    writeAudit(t.audit);
    commit();
    return { ok: true };
  }),
];
