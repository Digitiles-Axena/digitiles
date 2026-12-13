const prisma = require('../config/prisma');
const r2 = require('../services/r2Service');
const {
  DESIGN_IMAGE_TYPES,
  MAX_DESIGN_IMAGE_BYTES,
  MAX_DESIGNS_PER_USER,
  designKeyPrefix,
  isShareToken,
  newShareToken,
  parseDesignBody,
  productIdsOf,
  productTotals,
  signed,
  toDesign,
  toSummary,
} = require('../services/designs');

const notFound = (res) => res.status(404).json({ error: 'Design not found' });

/** The design when it exists and belongs to the user, otherwise null. */
async function ownDesign(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return null;
  const d = await prisma.design.findUnique({ where: { id } });
  return d && d.userId === req.user.id ? d : null;
}

/** Every product on the design exists. */
async function missingProducts(surfaces) {
  const ids = productIdsOf(surfaces);
  if (ids.length === 0) return [];
  const found = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true } });
  const have = new Set(found.map((p) => p.id));
  return ids.filter((id) => !have.has(id));
}

/** An uploaded design image: under the user's prefix for its kind, present in the private bucket, right type and size. */
async function checkImage(key, kind, userId) {
  const label = kind === 'room' ? 'photoKey' : 'thumbKey';
  if (typeof key !== 'string' || !key.startsWith(designKeyPrefix(kind, userId)) || key.includes('..')) {
    return `${label} is not one of your uploads`;
  }
  const head = await r2.headObject({ bucket: r2.buckets.private, key });
  if (!head) return `${label} was not uploaded. Upload it again.`;
  if (!DESIGN_IMAGE_TYPES[head.contentType] || head.contentLength > MAX_DESIGN_IMAGE_BYTES) {
    return `${label} must be a JPEG or WebP image up to 5 MB`;
  }
  return null;
}

// Keys come from the database, so a delete only ever touches the design's own objects.
const removeImages = (keys) =>
  r2.deleteObjects({ bucket: r2.buckets.private, keys: keys.filter(Boolean) });

/** GET /api/designs: the user's designs, newest first. */
exports.list = async (req, res, next) => {
  try {
    const designs = await prisma.design.findMany({
      where: { userId: req.user.id },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(await Promise.all(designs.map(toSummary)));
  } catch (e) {
    next(e);
  }
};

/** POST /api/designs */
exports.create = async (req, res, next) => {
  try {
    const parsed = parseDesignBody(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const { data } = parsed;

    if (!r2.isPrivateConfigured()) {
      console.warn('R2 private bucket is not configured: set R2_PRIVATE_BUCKET and the R2 credentials in .env');
      return res.status(503).json({ error: 'Saving designs is not available right now' });
    }
    const count = await prisma.design.count({ where: { userId: req.user.id } });
    if (count >= MAX_DESIGNS_PER_USER) {
      return res
        .status(409)
        .json({ error: `You can keep up to ${MAX_DESIGNS_PER_USER} designs. Delete one to save another.` });
    }
    const missing = await missingProducts(data.surfaces);
    if (missing.length) return res.status(400).json({ error: `Unknown product: ${missing.join(', ')}` });

    const imageError =
      (data.photoKey && (await checkImage(data.photoKey, 'room', req.user.id))) ||
      (await checkImage(data.thumbKey, 'thumb', req.user.id));
    if (imageError) return res.status(400).json({ error: imageError });

    const created = await prisma.design.create({ data: { ...data, userId: req.user.id } });
    res.status(201).json(await toDesign(created));
  } catch (e) {
    next(e);
  }
};

/** GET /api/designs/:id */
exports.get = async (req, res, next) => {
  try {
    const d = await ownDesign(req);
    if (!d) return notFound(res);
    res.json(await toDesign(d));
  } catch (e) {
    next(e);
  }
};

/** PATCH /api/designs/:id: title, room, surfaces, photo marks and a new rendered image. The photo itself stays. */
exports.update = async (req, res, next) => {
  try {
    const d = await ownDesign(req);
    if (!d) return notFound(res);
    if (req.body && (req.body.mode !== undefined || req.body.photoKey !== undefined)) {
      return res.status(400).json({ error: 'mode and photoKey cannot be changed; save a new design instead' });
    }
    const parsed = parseDesignBody(req.body, { partial: true, mode: d.mode });
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const { data } = parsed;
    if (Object.keys(data).length === 0) return res.status(400).json({ error: 'Nothing to change' });

    if (data.surfaces) {
      const missing = await missingProducts(data.surfaces);
      if (missing.length) return res.status(400).json({ error: `Unknown product: ${missing.join(', ')}` });
    }
    const newThumb = data.thumbKey && data.thumbKey !== d.thumbKey;
    if (newThumb) {
      const imageError = await checkImage(data.thumbKey, 'thumb', req.user.id);
      if (imageError) return res.status(400).json({ error: imageError });
    }

    const updated = await prisma.design.update({ where: { id: d.id }, data });
    if (newThumb) await removeImages([d.thumbKey]);
    res.json(await toDesign(updated));
  } catch (e) {
    next(e);
  }
};

/** DELETE /api/designs/:id: also deletes its photo and rendered image. */
exports.remove = async (req, res, next) => {
  try {
    const d = await ownDesign(req);
    if (!d) return notFound(res);
    await prisma.design.delete({ where: { id: d.id } });
    await removeImages([d.photoKey, d.thumbKey]);
    res.json({ id: d.id, deleted: true });
  } catch (e) {
    next(e);
  }
};

/** POST /api/designs/:id/share: an unlisted link. Sharing again returns the same link until it is revoked. */
exports.share = async (req, res, next) => {
  try {
    const d = await ownDesign(req);
    if (!d) return notFound(res);
    const updated = d.shareToken
      ? d
      : await prisma.design.update({
          where: { id: d.id },
          data: { shareToken: newShareToken(), sharedAt: new Date() },
        });
    res.json({ shareUrl: `/visualizer/d/${updated.shareToken}`, sharedAt: updated.sharedAt });
  } catch (e) {
    next(e);
  }
};

/** DELETE /api/designs/:id/share: the old link stops working at once. */
exports.unshare = async (req, res, next) => {
  try {
    const d = await ownDesign(req);
    if (!d) return notFound(res);
    if (d.shareToken) {
      await prisma.design.update({ where: { id: d.id }, data: { shareToken: null, sharedAt: null } });
    }
    res.json({ shareUrl: null });
  } catch (e) {
    next(e);
  }
};

/**
 * GET /api/shared/designs/:token: public. The rendered image and the product list only: never the room photo,
 * the photo marks or the owner.
 */
exports.shared = async (req, res, next) => {
  try {
    const token = req.params.token;
    if (!isShareToken(token)) return notFound(res);
    const d = await prisma.design.findUnique({ where: { shareToken: token } });
    if (!d) return notFound(res);

    const totals = productTotals(d.surfaces);
    const products = totals.length
      ? await prisma.product.findMany({
          where: { id: { in: totals.map((t) => t.productId) } },
          select: { id: true, name: true, brand: true, size: true, imageUrl: true },
        })
      : [];
    const byId = new Map(products.map((p) => [p.id, p]));
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Robots-Tag', 'noindex');
    res.json({
      title: d.title,
      mode: d.mode,
      roomType: d.roomType,
      imageUrl: await signed(d.thumbKey),
      // A product deleted from the catalogue since the design was saved is left out.
      products: totals.flatMap((t) => {
        const p = byId.get(t.productId);
        return p ? [{ ...p, surfaces: t.surfaces, quantityBoxes: t.quantityBoxes }] : [];
      }),
      sharedAt: d.sharedAt,
    });
  } catch (e) {
    next(e);
  }
};
