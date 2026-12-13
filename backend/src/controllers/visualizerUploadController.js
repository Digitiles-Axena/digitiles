const { randomUUID } = require('crypto');
const prisma = require('../config/prisma');
const r2 = require('../services/r2Service');
const { FACE_TYPES, MAX_FACE_BYTES, faceKeyPrefix } = require('../services/visualizer');
const { DESIGN_IMAGE_TYPES, MAX_DESIGN_IMAGE_BYTES, designKeyPrefix } = require('../services/designs');

const KINDS = ['face', 'room', 'thumb'];

/**
 * POST /api/visualizer/uploads: a presigned URL for one image.
 * face: a tile texture (partners and admins, public bucket).
 * room, thumb: a saved design's room photo or rendered image (any signed-in user, private bucket).
 */
exports.createUpload = async (req, res) => {
  const b = req.body || {};
  if (!KINDS.includes(b.kind)) {
    return res.status(400).json({ error: `kind must be one of: ${KINDS.join(', ')}` });
  }
  if (b.kind !== 'face') return createDesignUpload(req, res, b);

  const isAdmin = req.user.roles.includes('ADMIN');
  if (!isAdmin && !req.user.roles.includes('PARTNER')) {
    return res.status(403).json({ error: 'Only partners and admins can upload tile images' });
  }
  const ext = FACE_TYPES[b.contentType];
  if (!ext) {
    return res.status(400).json({ error: `contentType must be one of: ${Object.keys(FACE_TYPES).join(', ')}` });
  }
  const bytes = Number(b.bytes);
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_FACE_BYTES) {
    return res.status(400).json({ error: 'bytes must be a whole number up to 3 MB' });
  }
  const productId = Number(b.productId);
  if (!Number.isInteger(productId) || productId < 1) {
    return res.status(400).json({ error: 'productId must be a positive whole number' });
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) {
    return res.status(404).json({ error: 'Product not found' });
  }
  if (!isAdmin) {
    const listing = await prisma.partnerProduct.findUnique({
      where: { partnerId_productId: { partnerId: req.user.id, productId } },
    });
    if (!listing) {
      return res.status(403).json({ error: 'You can only upload images for products you list' });
    }
  }

  if (!r2.isConfigured()) {
    console.warn('R2 is not configured: set the R2_* variables in .env');
    return res.status(503).json({ error: 'Image uploads are not available right now' });
  }

  const key = `${faceKeyPrefix(productId, req.user.id)}${randomUUID()}.${ext}`;
  const expiresIn = 300;
  const uploadUrl = await r2.presignPut({
    bucket: r2.buckets.public,
    key,
    contentType: b.contentType,
    contentLength: bytes,
    expiresIn,
  });
  return res.status(201).json({
    key,
    uploadUrl,
    publicUrl: r2.publicUrl(key),
    expiresIn,
    headers: { 'Content-Type': b.contentType },
  });
};

async function createDesignUpload(req, res, b) {
  const ext = DESIGN_IMAGE_TYPES[b.contentType];
  if (!ext) {
    return res
      .status(400)
      .json({ error: `contentType must be one of: ${Object.keys(DESIGN_IMAGE_TYPES).join(', ')}` });
  }
  const bytes = Number(b.bytes);
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > MAX_DESIGN_IMAGE_BYTES) {
    return res.status(400).json({ error: 'bytes must be a whole number up to 5 MB' });
  }
  if (!r2.isPrivateConfigured()) {
    console.warn('R2 private bucket is not configured: set R2_PRIVATE_BUCKET and the R2 credentials in .env');
    return res.status(503).json({ error: 'Saving designs is not available right now' });
  }

  const key = `${designKeyPrefix(b.kind, req.user.id)}${randomUUID()}.${ext}`;
  const expiresIn = 300;
  const uploadUrl = await r2.presignPut({
    bucket: r2.buckets.private,
    key,
    contentType: b.contentType,
    contentLength: bytes,
    expiresIn,
    cacheControl: 'private, max-age=600',
  });
  return res.status(201).json({
    key,
    uploadUrl,
    publicUrl: null,
    expiresIn,
    headers: { 'Content-Type': b.contentType },
  });
}
