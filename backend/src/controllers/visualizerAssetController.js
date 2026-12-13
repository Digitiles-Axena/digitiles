const prisma = require('../config/prisma');
const r2 = require('../services/r2Service');
const { parseAssetBody, verifyUploads, toAsset } = require('../services/visualizer');

const STATUSES = ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED'];
const include = {
  faces: { orderBy: { index: 'asc' } },
  product: true,
  uploader: { select: { id: true, username: true } },
};

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const sameSize = (a, b) =>
  [a.widthMm, a.lengthMm].sort((x, y) => x - y).join('x') === [b.widthMm, b.lengthMm].sort((x, y) => x - y).join('x');

/** Product fields filled from an approved asset when the product does not have them yet. */
function productFill(product, asset) {
  const data = {};
  if (product.widthMm == null && product.lengthMm == null) {
    data.widthMm = asset.widthMm;
    data.lengthMm = asset.lengthMm;
  }
  if (!product.surfaces || product.surfaces.length === 0) data.surfaces = asset.surfaces;
  if (!product.finish && asset.finish) data.finish = asset.finish;
  return data;
}

/** Refuses approval when the product already has a different size: the texture would render at the wrong scale. */
function sizeConflict(product, asset) {
  if (product.widthMm == null || product.lengthMm == null) return null;
  if (sameSize(product, asset)) return null;
  return `This texture is for a ${asset.widthMm} x ${asset.lengthMm} mm tile, but the product is ${product.widthMm} x ${product.lengthMm} mm.`;
}

async function approve(tx, asset, product, reviewerId, reviewNote) {
  const fill = productFill(product, asset);
  if (Object.keys(fill).length) {
    await tx.product.update({ where: { id: product.id }, data: fill });
  }
  return tx.visualizerAsset.update({
    where: { id: asset.id },
    data: { status: 'APPROVED', reviewedById: reviewerId, reviewedAt: new Date(), reviewNote: reviewNote ?? null },
    include,
  });
}

async function createAsset(req, res, { isAdmin }) {
  const b = req.body || {};
  const productId = parseId(b.productId);
  if (!productId) {
    return res.status(400).json({ error: 'productId must be a positive whole number' });
  }
  const parsed = parseAssetBody(b, { productId, userId: req.user.id, isAdmin });
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  let status = 'PENDING';
  if (isAdmin) {
    status = b.status === undefined ? 'APPROVED' : b.status;
    if (!['PENDING', 'APPROVED'].includes(status)) {
      return res.status(400).json({ error: 'status must be PENDING or APPROVED' });
    }
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return res.status(404).json({ error: 'Product not found' });
  if (!isAdmin) {
    const listing = await prisma.partnerProduct.findUnique({
      where: { partnerId_productId: { partnerId: req.user.id, productId } },
    });
    if (!listing) return res.status(403).json({ error: 'You can only add textures for products you list' });
  }
  if (status === 'APPROVED') {
    const conflict = sizeConflict(product, parsed.data);
    if (conflict) return res.status(409).json({ error: conflict });
  }

  if (!r2.isConfigured()) return res.status(503).json({ error: 'Image uploads are not available right now' });
  const uploadError = await verifyUploads(parsed.faces);
  if (uploadError) return res.status(400).json({ error: uploadError });

  const asset = await prisma.$transaction(async (tx) => {
    const created = await tx.visualizerAsset.create({
      data: {
        ...parsed.data,
        productId,
        status: 'PENDING',
        uploadedById: req.user.id,
        faces: { create: parsed.faces },
      },
      include,
    });
    return status === 'APPROVED' ? approve(tx, created, product, req.user.id, null) : created;
  });
  return res.status(201).json(toAsset(asset));
}

/* ---------- Partner ---------- */

exports.partnerList = async (req, res) => {
  const where = { uploadedById: req.user.id };
  if (req.query.productId !== undefined) {
    const productId = parseId(req.query.productId);
    if (!productId) return res.status(400).json({ error: 'productId must be a positive whole number' });
    where.productId = productId;
  }
  const items = await prisma.visualizerAsset.findMany({ where, include, orderBy: { updatedAt: 'desc' } });
  return res.json(items.map(toAsset));
};

exports.partnerCreate = (req, res) => createAsset(req, res, { isAdmin: false });

/** A partner may change their own asset while it is pending or rejected. Saving sends it back for review. */
exports.partnerUpdate = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid asset id' });
  const current = await prisma.visualizerAsset.findUnique({ where: { id }, include });
  if (!current || current.uploadedById !== req.user.id) {
    return res.status(404).json({ error: 'Texture not found' });
  }
  if (!['PENDING', 'REJECTED'].includes(current.status)) {
    return res.status(409).json({ error: 'Approved textures cannot be changed. Add a new texture instead.' });
  }
  const parsed = parseAssetBody(req.body || {}, {
    productId: current.productId,
    userId: req.user.id,
    isAdmin: false,
    partial: true,
    current,
  });
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  if (Object.keys(parsed.data).length === 0 && !parsed.faces) {
    return res.status(400).json({ error: 'Provide at least one field to update' });
  }

  if (parsed.faces) {
    if (!r2.isConfigured()) return res.status(503).json({ error: 'Image uploads are not available right now' });
    const uploadError = await verifyUploads(parsed.faces);
    if (uploadError) return res.status(400).json({ error: uploadError });
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (parsed.faces) {
      await tx.visualizerFace.deleteMany({ where: { assetId: id } });
      await tx.visualizerFace.createMany({ data: parsed.faces.map((f) => ({ ...f, assetId: id })) });
    }
    return tx.visualizerAsset.update({
      where: { id },
      data: { ...parsed.data, status: 'PENDING', reviewNote: null, reviewedAt: null, reviewedById: null },
      include,
    });
  });

  if (parsed.faces) {
    const kept = new Set(parsed.faces.map((f) => f.r2Key));
    const removed = current.faces.map((f) => f.r2Key).filter((k) => !kept.has(k));
    await r2.deleteObjects({ bucket: r2.buckets.public, keys: removed });
  }
  return res.json(toAsset(updated));
};

/* ---------- Admin ---------- */

exports.adminList = async (req, res) => {
  const where = {};
  if (req.query.status !== undefined) {
    if (!STATUSES.includes(req.query.status)) {
      return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
    }
    where.status = req.query.status;
  }
  if (req.query.productId !== undefined) {
    const productId = parseId(req.query.productId);
    if (!productId) return res.status(400).json({ error: 'productId must be a positive whole number' });
    where.productId = productId;
  }
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 50, 1), 100);
  const [items, total] = await Promise.all([
    prisma.visualizerAsset.findMany({
      where,
      include,
      // Oldest pending first, so the queue is worked in order.
      orderBy: where.status === 'PENDING' ? { createdAt: 'asc' } : { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.visualizerAsset.count({ where }),
  ]);
  return res.json({ items: items.map(toAsset), page, limit, total, totalPages: Math.ceil(total / limit) });
};

exports.adminCreate = (req, res) => createAsset(req, res, { isAdmin: true });

exports.adminReview = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid asset id' });
  const b = req.body || {};
  if (!['APPROVED', 'REJECTED'].includes(b.status)) {
    return res.status(400).json({ error: 'status must be APPROVED or REJECTED' });
  }
  const note = typeof b.reviewNote === 'string' ? b.reviewNote.trim().slice(0, 500) : '';
  if (b.status === 'REJECTED' && !note) {
    return res.status(400).json({ error: 'reviewNote is required when rejecting, so the partner knows what to fix' });
  }

  const asset = await prisma.visualizerAsset.findUnique({ where: { id }, include });
  if (!asset) return res.status(404).json({ error: 'Texture not found' });

  if (b.status === 'REJECTED') {
    const updated = await prisma.visualizerAsset.update({
      where: { id },
      data: { status: 'REJECTED', reviewedById: req.user.id, reviewedAt: new Date(), reviewNote: note },
      include,
    });
    return res.json(toAsset(updated));
  }

  const conflict = sizeConflict(asset.product, asset);
  if (conflict) return res.status(409).json({ error: conflict });
  const updated = await prisma.$transaction((tx) => approve(tx, asset, asset.product, req.user.id, note || null));
  return res.json(toAsset(updated));
};

exports.adminDelete = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid asset id' });
  const asset = await prisma.visualizerAsset.findUnique({ where: { id }, include: { faces: true } });
  if (!asset) return res.status(404).json({ error: 'Texture not found' });
  await prisma.visualizerAsset.delete({ where: { id } });
  await r2.deleteObjects({ bucket: r2.buckets.public, keys: asset.faces.map((f) => f.r2Key) });
  return res.json({ id, deleted: true });
};
