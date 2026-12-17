const prisma = require('../config/prisma');
const { rfqInclude, quotationInclude, toRfqDto, toQuotationDto } = require('../services/rfqMapper');
const { expireStale } = require('../services/rfqService');

const MAX_TOTAL_PAISA = 2000000000;
const MAX_VALIDITY_MS = 90 * 24 * 3600 * 1000;

const int = (v, min, max) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

exports.listRfqs = async (req, res, next) => {
  try {
    await expireStale();
    const rows = await prisma.rfq.findMany({
      where: { routes: { some: { partnerId: req.user.id } }, status: { in: ['OPEN', 'QUOTED'] } },
      include: rfqInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(rows.map(toRfqDto));
  } catch (e) { next(e); }
};

exports.myQuotations = async (req, res, next) => {
  try {
    await expireStale();
    const rows = await prisma.quotation.findMany({
      where: { partnerId: req.user.id },
      include: quotationInclude,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(rows.map(toQuotationDto));
  } catch (e) { next(e); }
};

exports.submitQuotation = async (req, res, next) => {
  try {
    const rfqId = Number(req.params.id);
    if (!Number.isInteger(rfqId)) return res.status(400).json({ error: 'Invalid RFQ id' });

    const b = req.body || {};
    if (!Array.isArray(b.lines) || b.lines.length < 1 || b.lines.length > 50) {
      return res.status(400).json({ error: 'lines must be a list of 1 to 50 items' });
    }
    const lines = [];
    for (const l of b.lines) {
      const productId = int(l && l.productId, 1, 1e9);
      const boxes = int(l && l.boxes, 1, 100000);
      const unitPricePaisa = int(l && l.unitPrice, 1, 100000000); // paisa
      const description = typeof (l && l.description) === 'string' ? l.description.trim().slice(0, 300) : '';
      if (!productId || !boxes || !unitPricePaisa || !description) {
        return res.status(400).json({ error: 'each line needs productId, boxes, unitPrice (paisa) and description' });
      }
      lines.push({ productId, boxes, unitPricePaisa, description });
    }

    const deliveryPaisa = b.deliveryCharge === undefined ? 0 : int(b.deliveryCharge, 0, 100000000);
    const discountPaisa = b.discount === undefined ? 0 : int(b.discount, 0, MAX_TOTAL_PAISA);
    const vatBps = b.vatRateBps === undefined ? 0 : int(b.vatRateBps, 0, 3000);
    const leadTimeDays = b.leadTimeDays === undefined ? 0 : int(b.leadTimeDays, 0, 365);
    if (deliveryPaisa === null || discountPaisa === null || vatBps === null || leadTimeDays === null) {
      return res.status(400).json({ error: 'deliveryCharge, discount, vatRateBps (0 to 3000) or leadTimeDays is invalid' });
    }
    const terms = b.terms === undefined || b.terms === null ? '' : String(b.terms).trim();
    if (terms.length > 2000) return res.status(400).json({ error: 'terms must be up to 2000 characters' });

    const validUntil = new Date(b.validUntil);
    if (
      Number.isNaN(validUntil.getTime()) ||
      validUntil.getTime() <= Date.now() ||
      validUntil.getTime() > Date.now() + MAX_VALIDITY_MS
    ) {
      return res.status(400).json({ error: 'validUntil must be a future date within 90 days' });
    }

    // the server computes every total
    const subtotalPaisa = lines.reduce((s, l) => s + l.boxes * l.unitPricePaisa, 0);
    if (discountPaisa > subtotalPaisa) return res.status(400).json({ error: 'discount cannot exceed the subtotal' });
    const vatPaisa = Math.round(((subtotalPaisa - discountPaisa) * vatBps) / 10000);
    const totalPaisa = subtotalPaisa - discountPaisa + vatPaisa + deliveryPaisa;
    if (totalPaisa > MAX_TOTAL_PAISA) return res.status(400).json({ error: 'Quotation total is too large' });

    await expireStale();
    const rfq = await prisma.rfq.findUnique({
      where: { id: rfqId },
      include: { routes: { where: { partnerId: req.user.id } } },
    });
    if (!rfq || rfq.routes.length === 0) return res.status(404).json({ error: 'RFQ not found' });
    if (!['OPEN', 'QUOTED'].includes(rfq.status)) {
      return res.status(409).json({ error: 'This RFQ is no longer accepting quotations' });
    }

    const created = await prisma.$transaction(async (tx) => {
      const last = await tx.quotation.findFirst({
        where: { rfqId, partnerId: req.user.id },
        orderBy: { version: 'desc' },
      });
      if (last && last.status === 'ACCEPTED') {
        const err = new Error('Your quotation was already accepted');
        err.status = 409;
        throw err;
      }
      await tx.quotation.updateMany({
        where: { rfqId, partnerId: req.user.id, status: 'SENT' },
        data: { status: 'SUPERSEDED' },
      });
      const q = await tx.quotation.create({
        data: {
          rfqId,
          partnerId: req.user.id,
          version: last ? last.version + 1 : 1,
          supersedesId: last ? last.id : null,
          subtotalPaisa, discountPaisa, deliveryPaisa, vatBps, vatPaisa, totalPaisa,
          validUntil, leadTimeDays, terms,
          lines: { create: lines },
        },
        include: quotationInclude,
      });
      await tx.rfq.updateMany({ where: { id: rfqId, status: 'OPEN' }, data: { status: 'QUOTED' } });
      return q;
    });

    res.status(201).json(toQuotationDto(created));
  } catch (e) {
    if (e.status === 409) return res.status(409).json({ error: e.message });
    if (e.code === 'P2002') return res.status(409).json({ error: 'Please retry' });
    next(e);
  }
};