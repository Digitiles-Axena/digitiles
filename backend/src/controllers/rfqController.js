const crypto = require('crypto');
const prisma = require('../config/prisma');
const { rfqInclude, quotationInclude, toRfqDto, toQuotationDto, code } = require('../services/rfqMapper');
const { expireStale } = require('../services/rfqService');

const UNITS = ['sqft', 'box', 'bag', 'piece'];
const RFQ_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_PARTNERS = 50;

const text = (v, min, max) => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length >= min && t.length <= max ? t : null;
};
const posInt = (v, max = 1e9) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

exports.create = async (req, res, next) => {
  try {
    const b = req.body || {};
    const title = text(b.title, 3, 150);
    const district = text(b.district, 2, 100);
    const area = text(b.area, 2, 100);
    const notes = b.notes === undefined || b.notes === null ? '' : text(b.notes, 0, 2000);
    const categoryId = posInt(b.categoryId);
    const needed = new Date(b.neededBy);

    if (!title) return res.status(400).json({ error: 'title is required (3 to 150 characters)' });
    if (!district || !area) return res.status(400).json({ error: 'district and area are required' });
    if (notes === null) return res.status(400).json({ error: 'notes must be text up to 2000 characters' });
    if (!categoryId) return res.status(400).json({ error: 'categoryId must be a whole number' });
    if (Number.isNaN(needed.getTime()) || needed.getTime() < Date.now() - 24 * 3600 * 1000) {
      return res.status(400).json({ error: 'neededBy must be today or a future date' });
    }

    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) return res.status(404).json({ error: 'Category not found' });

    // multi-product request, or a single quantity
    const items = [];
    let quantity;
    let unit;
    let productId = null;

    if (b.items !== undefined) {
      if (!Array.isArray(b.items) || b.items.length < 1 || b.items.length > 50) {
        return res.status(400).json({ error: 'items must be a list of 1 to 50 products' });
      }
      const seen = new Set();
      for (const it of b.items) {
        const pid = posInt(it && it.productId);
        const boxes = posInt(it && it.boxes, 100000);
        if (!pid || !boxes || seen.has(pid)) {
          return res.status(400).json({ error: 'each item needs a unique productId and boxes (1 to 100000)' });
        }
        seen.add(pid);
        items.push({ productId: pid, boxes });
      }
      quantity = items.reduce((s, i) => s + i.boxes, 0);
      unit = 'box';
    } else {
      quantity = Number(b.quantity);
      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000000) {
        return res.status(400).json({ error: 'quantity must be a positive number' });
      }
      unit = b.unit;
      if (!UNITS.includes(unit)) {
        return res.status(400).json({ error: `unit must be one of: ${UNITS.join(', ')}` });
      }
      if (b.productId !== undefined && b.productId !== null && b.productId !== '') {
        productId = posInt(b.productId);
        if (!productId) return res.status(400).json({ error: 'productId must be a whole number' });
      }
    }

    const ids = [...items.map((i) => i.productId), ...(productId ? [productId] : [])];
    const products = ids.length
      ? await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
      : [];
    if (products.length !== ids.length) return res.status(400).json({ error: 'One or more products do not exist' });
    const names = new Map(products.map((p) => [p.id, p.name]));

    // route to dealers who list this category or these products
    const listings = await prisma.partnerProduct.findMany({
      where: {
        partnerId: { not: req.user.id },
        product: { OR: [{ categoryId }, ...(ids.length ? [{ id: { in: ids } }] : [])] },
      },
      select: { partnerId: true },
      distinct: ['partnerId'],
      take: MAX_PARTNERS,
    });

    const created = await prisma.$transaction(async (tx) => {
      const r = await tx.rfq.create({
        data: {
          code: `TMP-${crypto.randomUUID()}`,
          customerId: req.user.id,
          categoryId,
          productId,
          title,
          quantity,
          unit,
          district,
          area,
          neededBy: needed,
          notes,
          expiresAt: new Date(Date.now() + RFQ_TTL_MS),
          items: { create: items.map((i) => ({ ...i, name: names.get(i.productId) })) },
          routes: { create: listings.map((l) => ({ partnerId: l.partnerId })) },
        },
      });
      return tx.rfq.update({
        where: { id: r.id },
        data: { code: code('RFQ', r.id) },
        include: rfqInclude,
      });
    });

    res.status(201).json(toRfqDto(created));
  } catch (e) { next(e); }
};

exports.mine = async (req, res, next) => {
  try {
    await expireStale();
    const rows = await prisma.rfq.findMany({
      where: { customerId: req.user.id },
      include: rfqInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(rows.map(toRfqDto));
  } catch (e) { next(e); }
};

async function ownRfq(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid RFQ id' });
    return null;
  }
  await expireStale();
  const rfq = await prisma.rfq.findUnique({ where: { id }, include: rfqInclude });
  if (!rfq || rfq.customerId !== req.user.id) {
    res.status(404).json({ error: 'RFQ not found' });
    return null;
  }
  return rfq;
}

exports.getOne = async (req, res, next) => {
  try {
    const rfq = await ownRfq(req, res);
    if (rfq) res.json(toRfqDto(rfq));
  } catch (e) { next(e); }
};

exports.quotations = async (req, res, next) => {
  try {
    const rfq = await ownRfq(req, res);
    if (!rfq) return;
    const rows = await prisma.quotation.findMany({
      where: { rfqId: rfq.id },
      include: quotationInclude,
      orderBy: [{ totalPaisa: 'asc' }, { id: 'asc' }],
    });
    res.json(rows.map(toQuotationDto));
  } catch (e) { next(e); }
};

exports.close = async (req, res, next) => {
  try {
    const rfq = await ownRfq(req, res);
    if (!rfq) return;
    await prisma.$transaction(async (tx) => {
      const r = await tx.rfq.updateMany({
        where: { id: rfq.id, status: { in: ['OPEN', 'QUOTED'] } },
        data: { status: 'CLOSED' },
      });
      if (r.count === 0) {
        const err = new Error('Only open RFQs can be closed');
        err.status = 409;
        throw err;
      }
      await tx.quotation.updateMany({ where: { rfqId: rfq.id, status: 'SENT' }, data: { status: 'REJECTED' } });
    });
    const fresh = await prisma.rfq.findUnique({ where: { id: rfq.id }, include: rfqInclude });
    res.json(toRfqDto(fresh));
  } catch (e) {
    if (e.status === 409) return res.status(409).json({ error: e.message });
    next(e);
  }
};