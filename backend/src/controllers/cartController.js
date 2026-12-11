const prisma = require('../config/prisma');

function parseQty(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : null;
}

const listingInclude = {
  include: {
    product: { select: { id: true, name: true, brand: true, size: true, sqftPerBox: true, imageUrl: true } },
    partner: { select: { id: true, username: true } },
  },
};

function toCartItem(item) {
  const l = item.listing;
  const price = Number(l.pricePerBox);
  return {
    id: item.id,
    listingId: l.id,
    quantityBoxes: item.quantityBoxes,
    pricePerBox: price,
    lineTotal: price * item.quantityBoxes,
    stockBoxes: l.stockBoxes,
    availability: l.availability,
    problem:
      l.availability === 'OUT_OF_STOCK' || l.stockBoxes === 0
        ? 'Out of stock'
        : item.quantityBoxes > l.stockBoxes
        ? `Only ${l.stockBoxes} boxes left`
        : null,
    product: {
      ...l.product,
      sqftPerBox: l.product.sqftPerBox != null ? Number(l.product.sqftPerBox) : null,
    },
    dealer: l.partner,
  };
}

async function loadCart(userId) {
  const items = await prisma.cartItem.findMany({
    where: { userId },
    include: { listing: listingInclude },
    orderBy: { createdAt: 'asc' },
  });
  const shaped = items.map(toCartItem);
  return {
    items: shaped,
    totalBoxes: shaped.reduce((s, i) => s + i.quantityBoxes, 0),
    totalAmount: shaped.reduce((s, i) => s + i.lineTotal, 0),
    hasProblems: shaped.some((i) => i.problem),
  };
}

exports.get = async (req, res, next) => {
  try {
    res.json(await loadCart(req.user.id));
  } catch (e) { next(e); }
};

exports.add = async (req, res, next) => {
  try {
    const { listingId, quantityBoxes } = req.body || {};
    const lid = Number(listingId);
    if (!Number.isInteger(lid)) {
      return res.status(400).json({ error: 'listingId must be a whole number' });
    }
    const qty = parseQty(quantityBoxes === undefined ? 1 : quantityBoxes);
    if (qty === null) {
      return res.status(400).json({ error: 'quantityBoxes must be a whole number, 1 or more' });
    }

    const listing = await prisma.partnerProduct.findUnique({ where: { id: lid } });
    if (!listing) return res.status(404).json({ error: 'Listing not found' });
    if (listing.partnerId === req.user.id) {
      return res.status(400).json({ error: 'You cannot buy your own listing' });
    }
    if (listing.availability !== 'IN_STOCK' || listing.stockBoxes < 1) {
      return res.status(409).json({ error: 'This listing is out of stock' });
    }

    const existing = await prisma.cartItem.findUnique({
      where: { userId_listingId: { userId: req.user.id, listingId: lid } },
    });
    const newQty = (existing ? existing.quantityBoxes : 0) + qty;
    if (newQty > listing.stockBoxes) {
      return res.status(409).json({ error: `Only ${listing.stockBoxes} boxes available` });
    }

    await prisma.cartItem.upsert({
      where: { userId_listingId: { userId: req.user.id, listingId: lid } },
      create: { userId: req.user.id, listingId: lid, quantityBoxes: qty },
      update: { quantityBoxes: newQty },
    });
    res.status(201).json(await loadCart(req.user.id));
  } catch (e) { next(e); }
};

exports.update = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid cart item id' });
    const qty = parseQty(req.body && req.body.quantityBoxes);
    if (qty === null) {
      return res.status(400).json({ error: 'quantityBoxes must be a whole number, 1 or more' });
    }

    const item = await prisma.cartItem.findUnique({ where: { id }, include: { listing: true } });
    if (!item || item.userId !== req.user.id) {
      return res.status(404).json({ error: 'Cart item not found' });
    }
    if (item.listing.availability !== 'IN_STOCK' || qty > item.listing.stockBoxes) {
      return res.status(409).json({ error: `Only ${item.listing.stockBoxes} boxes available` });
    }

    await prisma.cartItem.update({ where: { id }, data: { quantityBoxes: qty } });
    res.json(await loadCart(req.user.id));
  } catch (e) { next(e); }
};

exports.remove = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid cart item id' });

    const item = await prisma.cartItem.findUnique({ where: { id } });
    if (!item || item.userId !== req.user.id) {
      return res.status(404).json({ error: 'Cart item not found' });
    }
    await prisma.cartItem.delete({ where: { id } });
    res.json(await loadCart(req.user.id));
  } catch (e) { next(e); }
};