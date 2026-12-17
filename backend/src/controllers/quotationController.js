const crypto = require('crypto');
const prisma = require('../config/prisma');
const { orderInclude, toOrderDto, toSnapshotDto } = require('../services/rfqMapper');

const toTaka = (paisa) => (paisa / 100).toFixed(2);

class AcceptError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

exports.accept = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid quotation id' });

    const { deliveryAddress, phone, note } = req.body || {};
    const address = typeof deliveryAddress === 'string' ? deliveryAddress.trim() : '';
    const phoneNo = typeof phone === 'string' ? phone.trim() : '';
    if (address.length < 5 || address.length > 500) {
      return res.status(400).json({ error: 'deliveryAddress is required (5 to 500 characters)' });
    }
    if (!/^[0-9+\-\s]{6,20}$/.test(phoneNo)) {
      return res.status(400).json({ error: 'phone is required (digits, +, - and spaces only)' });
    }
    if (note !== undefined && note !== null && (typeof note !== 'string' || note.length > 500)) {
      return res.status(400).json({ error: 'note must be text up to 500 characters' });
    }

    const orderId = await prisma.$transaction(async (tx) => {
      const q = await tx.quotation.findUnique({
        where: { id },
        include: { rfq: true, lines: true },
      });
      if (!q || q.rfq.customerId !== req.user.id) throw new AcceptError('Quotation not found', 404);

      // only one request can win these two conditional updates
      const taken = await tx.quotation.updateMany({
        where: { id, status: 'SENT', validUntil: { gt: new Date() } },
        data: { status: 'ACCEPTED' },
      });
      if (taken.count === 0) throw new AcceptError('This quotation is no longer available');

      const closed = await tx.rfq.updateMany({
        where: { id: q.rfqId, status: { in: ['OPEN', 'QUOTED'] } },
        data: { status: 'ACCEPTED' },
      });
      if (closed.count === 0) throw new AcceptError('This RFQ is no longer open');

      await tx.quotation.updateMany({
        where: { rfqId: q.rfqId, status: 'SENT', NOT: { id } },
        data: { status: 'REJECTED' },
      });

      const order = await tx.order.create({
        data: {
          customerId: req.user.id,
          paymentMethod: 'COD',
          totalAmount: toTaka(q.totalPaisa),
          deliveryAddress: address,
          phone: phoneNo,
          note: note || null,
          items: {
            create: q.lines.map((l) => ({
              partnerId: q.partnerId,
              productId: l.productId,
              productName: l.description,
              quantityBoxes: l.boxes,
              pricePerBox: toTaka(l.unitPricePaisa),
            })),
          },
        },
      });

      // frozen copy of the agreed terms; the hash covers the exact text stored
      const payload = JSON.stringify({
        quotationId: q.id,
        version: q.version,
        rfqCode: q.rfq.code,
        partnerId: q.partnerId,
        lines: q.lines.map((l) => ({
          productId: l.productId,
          description: l.description,
          boxes: l.boxes,
          unitPricePaisa: l.unitPricePaisa,
        })),
        subtotalPaisa: q.subtotalPaisa,
        discountPaisa: q.discountPaisa,
        deliveryPaisa: q.deliveryPaisa,
        vatBps: q.vatBps,
        vatPaisa: q.vatPaisa,
        totalPaisa: q.totalPaisa,
        validUntil: q.validUntil.toISOString(),
        leadTimeDays: q.leadTimeDays,
        terms: q.terms,
        acceptedAt: new Date().toISOString(),
      });
      await tx.commercialSnapshot.create({
        data: {
          orderId: order.id,
          quotationId: q.id,
          payload,
          hash: crypto.createHash('sha256').update(payload).digest('hex'),
        },
      });
      return order.id;
    });

    const order = await prisma.order.findUnique({ where: { id: orderId }, include: orderInclude });
    res.status(201).json({ order: toOrderDto(order), snapshot: toSnapshotDto(order.snapshot) });
  } catch (e) {
    if (e instanceof AcceptError) return res.status(e.status).json({ error: e.message });
    next(e);
  }
};