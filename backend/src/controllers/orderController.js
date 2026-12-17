const { recalcOrder, cancelItem } = require('../services/orderStatus');
const prisma = require('../config/prisma');

class CheckoutError extends Error {
  constructor(message, status = 409) {
    super(message);
    this.status = status;
  }
}

function toOrder(o) {
  return {
    id: o.id,
    status: o.status,
    paymentMethod: o.paymentMethod,
    totalAmount: Number(o.totalAmount),
    deliveryAddress: o.deliveryAddress,
    phone: o.phone,
    note: o.note,
    createdAt: o.createdAt,
    items: (o.items || []).map((i) => ({
      id: i.id,
      status: i.status,
      productName: i.productName,
      quantityBoxes: i.quantityBoxes,
      pricePerBox: Number(i.pricePerBox),
      lineTotal: Number(i.pricePerBox) * i.quantityBoxes,
      partnerId: i.partnerId,
    })),
  };
}

exports.checkout = async (req, res, next) => {
  try {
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

    const order = await prisma.$transaction(async (tx) => {
      const cartItems = await tx.cartItem.findMany({
        where: { userId: req.user.id },
        include: { listing: { include: { product: true } } },
        orderBy: { id: 'asc' },
      });
      if (cartItems.length === 0) {
        throw new CheckoutError('Your cart is empty', 400);
      }

      let total = 0;
      const lines = [];

      for (const item of cartItems) {
        const l = item.listing;
        if (l.partnerId === req.user.id) {
          throw new CheckoutError('Remove your own listing from the cart first');
        }

        // Atomic stock decrement: only succeeds if enough stock remains right now
        const result = await tx.partnerProduct.updateMany({
          where: { id: l.id, stockBoxes: { gte: item.quantityBoxes } },
          data: { stockBoxes: { decrement: item.quantityBoxes } },
        });
        if (result.count === 0) {
          throw new CheckoutError(`Not enough stock for "${l.product.name}"`);
        }

        // Keep availability in sync with the new stock level
        await tx.partnerProduct.updateMany({
          where: { id: l.id, stockBoxes: 0 },
          data: { availability: 'OUT_OF_STOCK' },
        });

        total += Number(l.pricePerBox) * item.quantityBoxes;
          lines.push({
          listingId: l.id,
          partnerId: l.partnerId,
          productId: l.productId,
          productName: l.product.name,
          quantityBoxes: item.quantityBoxes,
          pricePerBox: l.pricePerBox,
        });
      }

      const created = await tx.order.create({
        data: {
          customerId: req.user.id,
          paymentMethod: 'COD',
          totalAmount: total,
          deliveryAddress: address,
          phone: phoneNo,
          note: note || null,
          items: { create: lines },
        },
        include: { items: true },
      });

      await tx.cartItem.deleteMany({ where: { userId: req.user.id } });
      return created;
    });

    res.status(201).json(toOrder(order));
  } catch (e) {
    if (e instanceof CheckoutError) {
      return res.status(e.status).json({ error: e.message });
    }
    next(e);
  }
};

exports.mine = async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user.id },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(orders.map(toOrder));
  } catch (e) { next(e); }
};

exports.getOne = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order || order.customerId !== req.user.id) {
      return res.status(404).json({ error: 'Order not found' });
    }
    res.json(toOrder(order));
  } catch (e) { next(e); }
};
exports.cancel = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid order id' });

    const order = await prisma.order.findUnique({ where: { id }, include: { items: true } });
    if (!order || order.customerId !== req.user.id) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const pending = order.items.filter((i) => i.status === 'PENDING');
    if (pending.length === 0) {
      return res.status(409).json({ error: 'Only pending items can be cancelled' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      for (const item of pending) {
        await cancelItem(tx, item, ['PENDING']);
      }
      return recalcOrder(tx, id);
    });

    res.json(toOrder(updated));
  } catch (e) { next(e); }
};