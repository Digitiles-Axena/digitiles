const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const listingSelect = {
  select: {
    id: true,
    pricePerBox: true,
    stockBoxes: true,
    availability: true,
    partner: { select: { id: true, username: true } },
  },
  orderBy: { pricePerBox: 'asc' },
};

// Prisma returns Decimal values as strings; convert them to plain numbers
const toNum = (v) => (v === null || v === undefined ? null : Number(v));

const shapeProduct = (p) => {
  const hasListings = p.listings.length > 0;
  const reference = toNum(p.referencePricePerBox);

  return {
    ...p,
    sqftPerBox: toNum(p.sqftPerBox),
    referencePricePerBox: reference,
    listings: p.listings.map((l) => ({ ...l, pricePerBox: toNum(l.pricePerBox) })),
    lowestPrice: hasListings ? toNum(p.listings[0].pricePerBox) : reference,
    priceSource: hasListings ? 'dealer' : reference !== null ? 'reference' : null,
  };
};

exports.getCategories = async (req, res, next) => {
  try {
    const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
    res.json(categories);
  } catch (e) { next(e); }
};

exports.getProducts = async (req, res, next) => {
  try {
    const { q, category, brand, minPrice, maxPrice } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);

    const where = {};
    const and = [];

    if (q) {
      and.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { brand: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
        ],
      });
    }
    if (category) where.category = { name: { equals: category, mode: 'insensitive' } };
    if (brand) where.brand = { equals: brand, mode: 'insensitive' };

    if (minPrice || maxPrice) {
      const price = {};
      if (minPrice) price.gte = Number(minPrice);
      if (maxPrice) price.lte = Number(maxPrice);
      and.push({
        OR: [
          // a dealer listing is in the price range
          { listings: { some: { pricePerBox: price } } },
          // no dealer listing, so the reference price is used instead
          { listings: { none: {} }, referencePricePerBox: price },
        ],
      });
    }

    if (and.length) where.AND = and;

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: { category: true, listings: listingSelect },
        orderBy: { name: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.product.count({ where }),
    ]);

    const items = products.map(shapeProduct);

    res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
};

exports.getProductById = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid product id' });

    const product = await prisma.product.findUnique({
      where: { id },
      include: { category: true, listings: listingSelect },
    });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    res.json(shapeProduct(product));
  } catch (e) { next(e); }
};