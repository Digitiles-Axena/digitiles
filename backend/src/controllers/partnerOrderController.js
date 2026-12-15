const prisma = require('../config/prisma');
const { recalcOrder, cancelItem } = require('../services/orderStatus');

const STATUSES = ['PENDING', 'CONFIRMED', 'DELIVERED', 'CANCELLED'];

// status you may move TO, and the statuses you may move FROM
const TRANSITIONS = {
  CONFIRMED: ['PENDING'],
  DELIVERED: ['CONFIRMED'],
  CANCELLED: ['PENDING', 'CONFIRMED'],
};

function toPartnerItem(i) {
  return {
    id: i.id,
    orderId: i.orderId,
    status: i.status,
    productName: i.productName,
    quantityBoxes: i.quantityBoxes,
    pricePerBox: Number(i.pricePerBox),
    lineTotal: Number(i.pricePerBox) * i.quantityBoxes,
    createdAt: i.order ? i.order.createdAt : undefined,
    customer: i.order
      ? {
          username: i.order.customer.username,
          deliveryAddress: i.order.deliveryAddress,
          phone: i.order.phone,
          note: i.order.note,
        }
      : undefined,
  };
}

const orderInclude = {
  order: { include: { customer: { select: { username: true } } } },
};

exports.list = async (req, res, next) => {
  try {
    const { status } = req.query;
    if (status && !STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    }
    const items = await prisma.orderItem.findMany({
      where: { partnerId: req.user.id, ...(status && { status }) },
      include: orderInclude,
      orderBy: { id: 'desc' },
    });
    res.json(items.map(toPartnerItem));
  } catch (e) { next(e); }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid order item id' });

    const { status } = req.body || {};
    if (!TRANSITIONS[status]) {
      return res.status(400).json({ error: 'status must be one of: CONFIRMED, DELIVERED, CANCELLED' });
    }

    const item = await prisma.orderItem.findUnique({ where: { id } });
    if (!item || item.partnerId !== req.user.id) {
      return res.status(404).json({ error: 'Order item not found' });
    }
    if (!TRANSITIONS[status].includes(item.status)) {
      return res.status(409).json({ error: `Cannot change from ${item.status} to ${status}` });
    }

    const ok = await prisma.$transaction(async (tx) => {
      let changed;
      if (status === 'CANCELLED') {
        changed = await cancelItem(tx, item, TRANSITIONS.CANCELLED);
      } else {
        const r = await tx.orderItem.updateMany({
          where: { id, status: { in: TRANSITIONS[status] } },
          data: { status },
        });
        changed = r.count === 1;
      }
      if (changed) await recalcOrder(tx, item.orderId);
      return changed;
    });

    if (!ok) return res.status(409).json({ error: 'This item was just changed. Reload and try again.' });

    const updated = await prisma.orderItem.findUnique({ where: { id }, include: orderInclude });
    res.json(toPartnerItem(updated));
  } catch (e) { next(e); }
};