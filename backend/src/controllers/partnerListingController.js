const prisma = require('../config/prisma');

const AVAILABILITY = ['IN_STOCK', 'OUT_OF_STOCK'];
const MAX_STOCK_BOXES = 1000000;

function parsePrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 10000000 ? n : null;
}

// A whole number of boxes from 0 to MAX_STOCK_BOXES, or null if the value is not valid.
function parseStock(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= MAX_STOCK_BOXES ? n : null;
}

function toListing(l) {
  const result = {
    id: l.id,
    productId: l.productId,
    pricePerBox: Number(l.pricePerBox),
    stockBoxes: l.stockBoxes,
    availability: l.availability,
    updatedAt: l.updatedAt,
  };
  if (l.product) {
    result.product = {
      id: l.product.id,
      name: l.product.name,
      brand: l.product.brand,
      size: l.product.size,
      finish: l.product.finish,
      sqftPerBox: l.product.sqftPerBox != null ? Number(l.product.sqftPerBox) : null,
    };
  }
  return result;
}

exports.create = async (req, res) => {
  const { productId, pricePerBox, stockBoxes, availability } = req.body || {};

  const pid = Number(productId);
  if (!Number.isInteger(pid)) {
    return res.status(400).json({ error: 'productId must be a whole number' });
  }
  const price = parsePrice(pricePerBox);
  if (price === null) {
    return res.status(400).json({ error: 'pricePerBox must be a positive number' });
  }
  if (availability !== undefined && !AVAILABILITY.includes(availability)) {
    return res.status(400).json({ error: `availability must be one of: ${AVAILABILITY.join(', ')}` });
  }

  // Stock is optional so older clients keep working. When it is sent, availability must agree with it.
  let stock;
  let finalAvailability = availability;
  if (stockBoxes !== undefined) {
    stock = parseStock(stockBoxes);
    if (stock === null) {
      return res.status(400).json({ error: `stockBoxes must be a whole number from 0 to ${MAX_STOCK_BOXES}` });
    }
    if (stock === 0 && availability === 'IN_STOCK') {
      return res.status(400).json({ error: 'A listing with 0 boxes cannot be IN_STOCK' });
    }
    if (stock === 0) {
      finalAvailability = 'OUT_OF_STOCK';
    } else if (finalAvailability === undefined) {
      finalAvailability = 'IN_STOCK';
    }
  }

  const product = await prisma.product.findUnique({ where: { id: pid } });
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }

  try {
    const listing = await prisma.partnerProduct.create({
      data: {
        partnerId: req.user.id,
        productId: pid,
        pricePerBox: price,
        ...(stock !== undefined && { stockBoxes: stock }),
        ...(finalAvailability && { availability: finalAvailability }),
      },
      include: { product: true },
    });
    return res.status(201).json(toListing(listing));
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'You already listed this product. Update it instead.' });
    }
    throw err;
  }
};

exports.mine = async (req, res) => {
  const items = await prisma.partnerProduct.findMany({
    where: { partnerId: req.user.id },
    include: { product: true },
    orderBy: { updatedAt: 'desc' },
  });
  return res.json(items.map(toListing));
};

exports.update = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }

  const { pricePerBox, stockBoxes, availability } = req.body || {};
  const data = {};

  if (pricePerBox !== undefined) {
    const price = parsePrice(pricePerBox);
    if (price === null) {
      return res.status(400).json({ error: 'pricePerBox must be a positive number' });
    }
    data.pricePerBox = price;
  }
  if (availability !== undefined) {
    if (!AVAILABILITY.includes(availability)) {
      return res.status(400).json({ error: `availability must be one of: ${AVAILABILITY.join(', ')}` });
    }
    data.availability = availability;
  }
  if (stockBoxes !== undefined) {
    const stock = parseStock(stockBoxes);
    if (stock === null) {
      return res.status(400).json({ error: `stockBoxes must be a whole number from 0 to ${MAX_STOCK_BOXES}` });
    }
    if (stock === 0 && availability === 'IN_STOCK') {
      return res.status(400).json({ error: 'A listing with 0 boxes cannot be IN_STOCK' });
    }
    data.stockBoxes = stock;
    if (stock === 0) {
      data.availability = 'OUT_OF_STOCK';
    } else if (data.availability === undefined) {
      data.availability = 'IN_STOCK';
    }
  }
  if (Object.keys(data).length === 0) {
    return res.status(400).json({ error: 'Provide pricePerBox, stockBoxes and/or availability' });
  }

  const listing = await prisma.partnerProduct.findUnique({ where: { id } });
  if (!listing || listing.partnerId !== req.user.id) {
    return res.status(404).json({ error: 'Listing not found' });
  }

  const updated = await prisma.partnerProduct.update({
    where: { id },
    data,
    include: { product: true },
  });
  return res.json(toListing(updated));
};

exports.remove = async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'Invalid listing id' });
  }

  const listing = await prisma.partnerProduct.findUnique({ where: { id } });
  if (!listing || listing.partnerId !== req.user.id) {
    return res.status(404).json({ error: 'Listing not found' });
  }

  await prisma.partnerProduct.delete({ where: { id } });
  return res.json({ id, deleted: true });
};