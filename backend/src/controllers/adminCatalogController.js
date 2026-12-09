const prisma = require('../config/prisma');

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function cleanText(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const s = String(value).trim();
  return s === '' ? null : s;
}

function parseSqft(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 100000 ? n : null;
}

function toProduct(p) {
  return {
    id: p.id,
    categoryId: p.categoryId,
    name: p.name,
    description: p.description,
    sku: p.sku,
    brand: p.brand,
    size: p.size,
    finish: p.finish,
    sqftPerBox: p.sqftPerBox != null ? Number(p.sqftPerBox) : null,
    imageUrl: p.imageUrl,
  };
}

/* ---------- Categories ---------- */

exports.createCategory = async (req, res) => {
  const b = req.body || {};
  const name = cleanText(b.name);
  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }
  try {
    const category = await prisma.category.create({
      data: { name, description: cleanText(b.description) },
    });
    return res.status(201).json(category);
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A category with this name already exists' });
    }
    throw err;
  }
};

exports.updateCategory = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid category id' });
  }
  const b = req.body || {};
  const data = {};
  if (b.name !== undefined) {
    const name = cleanText(b.name);
    if (!name) {
      return res.status(400).json({ error: 'name cannot be empty' });
    }
    data.name = name;
  }
  if (b.description !== undefined) {
    data.description = cleanText(b.description);
  }
  if (Object.keys(data).length === 0) {
    return res.status(400).json({ error: 'Provide name and/or description' });
  }
  try {
    const category = await prisma.category.update({ where: { id }, data });
    return res.json(category);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Category not found' });
    }
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A category with this name already exists' });
    }
    throw err;
  }
};

exports.deleteCategory = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid category id' });
  }
  const category = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
  if (!category) {
    return res.status(404).json({ error: 'Category not found' });
  }
  if (category._count.products > 0) {
    return res.status(409).json({ error: 'Category still has products. Move or delete them first.' });
  }
  await prisma.category.delete({ where: { id } });
  return res.json({ id, deleted: true });
};

/* ---------- Products ---------- */

exports.createProduct = async (req, res) => {
  const b = req.body || {};
  const name = cleanText(b.name);
  const categoryId = parseId(b.categoryId);

  if (!name) {
    return res.status(400).json({ error: 'name is required' });
  }
  if (!categoryId) {
    return res.status(400).json({ error: 'categoryId must be a positive whole number' });
  }

  let sqftPerBox = null;
  if (b.sqftPerBox !== undefined && b.sqftPerBox !== null) {
    sqftPerBox = parseSqft(b.sqftPerBox);
    if (sqftPerBox === null) {
      return res.status(400).json({ error: 'sqftPerBox must be a positive number' });
    }
  }

  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  if (!category) {
    return res.status(404).json({ error: 'Category not found' });
  }

  try {
    const product = await prisma.product.create({
      data: {
        name,
        categoryId,
        description: cleanText(b.description),
        sku: cleanText(b.sku),
        brand: cleanText(b.brand),
        size: cleanText(b.size),
        finish: cleanText(b.finish),
        imageUrl: cleanText(b.imageUrl),
        sqftPerBox,
      },
    });
    return res.status(201).json(toProduct(product));
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A product with this sku already exists' });
    }
    throw err;
  }
};

exports.updateProduct = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid product id' });
  }
  const b = req.body || {};
  const data = {};

  if (b.name !== undefined) {
    const name = cleanText(b.name);
    if (!name) {
      return res.status(400).json({ error: 'name cannot be empty' });
    }
    data.name = name;
  }

  for (const field of ['description', 'sku', 'brand', 'size', 'finish', 'imageUrl']) {
    if (b[field] !== undefined) {
      data[field] = cleanText(b[field]);
    }
  }

  if (b.sqftPerBox !== undefined) {
    if (b.sqftPerBox === null) {
      data.sqftPerBox = null;
    } else {
      const sqft = parseSqft(b.sqftPerBox);
      if (sqft === null) {
        return res.status(400).json({ error: 'sqftPerBox must be a positive number' });
      }
      data.sqftPerBox = sqft;
    }
  }

  if (b.categoryId !== undefined) {
    const categoryId = parseId(b.categoryId);
    if (!categoryId) {
      return res.status(400).json({ error: 'categoryId must be a positive whole number' });
    }
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    data.categoryId = categoryId;
  }

  if (Object.keys(data).length === 0) {
    return res.status(400).json({ error: 'Provide at least one field to update' });
  }

  try {
    const product = await prisma.product.update({ where: { id }, data });
    return res.json(toProduct(product));
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Product not found' });
    }
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A product with this sku already exists' });
    }
    throw err;
  }
};

exports.deleteProduct = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ error: 'Invalid product id' });
  }
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  await prisma.product.delete({ where: { id } });
  return res.json({ id, deleted: true });
};