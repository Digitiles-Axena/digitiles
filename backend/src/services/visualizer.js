// Shared rules for visualizer assets: validation, response shapes and "visualizer-ready" products.
const r2 = require('./r2Service');

const SURFACES = ['floor', 'wall'];
const SOURCES = ['CATALOGUE_CROP', 'MANUFACTURER', 'PHOTO'];
const STYLE_TAGS = ['modern', 'minimalist', 'luxury', 'contemporary', 'classic', 'industrial'];
const FACE_TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg' };
const MAX_FACE_BYTES = 3 * 1024 * 1024;
const MAX_FACES = 8;
const ASPECT_TOLERANCE = 0.02;

const toNum = (v) => (v === null || v === undefined ? null : Number(v));

/** Key prefix a user may upload faces under for a product. Admins may reference any key of the product. */
const faceKeyPrefix = (productId, userId) => `textures/${productId}/${userId}-`;

function parseMm(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 50 && n <= 3000 ? n : null;
}

function parseList(value, allowed) {
  if (!Array.isArray(value)) return null;
  const out = [...new Set(value.map((v) => String(v).trim().toLowerCase()))];
  return out.every((v) => allowed.includes(v)) ? out : null;
}

function cleanText(value, max) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const s = String(value).trim();
  if (s === '') return null;
  return s.length > max ? false : s;
}

/** True when a face's pixel ratio matches the tile's mm ratio (either orientation) within 2%. */
function aspectMatches(face, widthMm, lengthMm) {
  const ratio = face.width / face.height;
  const a = widthMm / lengthMm;
  return [a, 1 / a].some((r) => Math.abs(ratio - r) / r <= ASPECT_TOLERANCE);
}

/**
 * Validates an asset body. With `partial`, only given fields are checked (used by partner edits).
 * Returns { error } or { data, faces } where faces is undefined when not given.
 */
function parseAssetBody(b, { productId, userId, isAdmin, partial = false, current = null }) {
  const data = {};

  if (b.source !== undefined || !partial) {
    if (!SOURCES.includes(b.source)) return { error: `source must be one of: ${SOURCES.join(', ')}` };
    data.source = b.source;
  }
  const sourceRef = cleanText(b.sourceRef, 200);
  if (sourceRef === false) return { error: 'sourceRef must be at most 200 characters' };
  if (sourceRef !== undefined) data.sourceRef = sourceRef;

  for (const field of ['widthMm', 'lengthMm']) {
    if (b[field] !== undefined || !partial) {
      const mm = parseMm(b[field]);
      if (mm === null) return { error: `${field} must be a whole number of millimetres between 50 and 3000` };
      data[field] = mm;
    }
  }

  if (b.surfaces !== undefined || !partial) {
    const surfaces = parseList(b.surfaces, SURFACES);
    if (!surfaces || surfaces.length === 0) {
      return { error: `surfaces must be a non-empty list of: ${SURFACES.join(', ')}` };
    }
    data.surfaces = surfaces;
  }

  const finish = cleanText(b.finish, 60);
  if (finish === false) return { error: 'finish must be at most 60 characters' };
  if (finish !== undefined) data.finish = finish;

  if (b.allowRotation !== undefined) {
    if (typeof b.allowRotation !== 'boolean') return { error: 'allowRotation must be true or false' };
    data.allowRotation = b.allowRotation;
  }

  let faces;
  if (b.faces !== undefined || !partial) {
    if (!Array.isArray(b.faces) || b.faces.length === 0 || b.faces.length > MAX_FACES) {
      return { error: `faces must be a list of 1 to ${MAX_FACES} images` };
    }
    const widthMm = data.widthMm ?? current?.widthMm;
    const lengthMm = data.lengthMm ?? current?.lengthMm;
    const anyPrefix = `textures/${productId}/`;
    const ownPrefix = faceKeyPrefix(productId, userId);
    faces = [];
    for (const [index, f] of b.faces.entries()) {
      const key = typeof f?.key === 'string' ? f.key : '';
      const width = Number(f?.width);
      const height = Number(f?.height);
      if (!key.startsWith(isAdmin ? anyPrefix : ownPrefix) || key.includes('..') || key.length > 300) {
        return { error: `faces[${index}].key is not an upload for this product` };
      }
      if (![width, height].every((n) => Number.isInteger(n) && n >= 64 && n <= 4096)) {
        return { error: `faces[${index}] width and height must be whole numbers of pixels between 64 and 4096` };
      }
      if (!aspectMatches({ width, height }, widthMm, lengthMm)) {
        return { error: `faces[${index}] proportions do not match a ${widthMm} x ${lengthMm} mm tile` };
      }
      faces.push({ index, r2Key: key, width, height });
    }
  } else if (data.widthMm !== undefined || data.lengthMm !== undefined) {
    // Size changed without new faces: the existing faces must still fit.
    const widthMm = data.widthMm ?? current.widthMm;
    const lengthMm = data.lengthMm ?? current.lengthMm;
    if (!current.faces.every((f) => aspectMatches(f, widthMm, lengthMm))) {
      return { error: `The current images do not match a ${widthMm} x ${lengthMm} mm tile. Upload new images.` };
    }
  }

  return { data, faces };
}

/** Checks that every face was uploaded to R2 with an allowed type and size. Returns an error text or null. */
async function verifyUploads(faces) {
  for (const f of faces) {
    const head = await r2.headObject({ bucket: r2.buckets.public, key: f.r2Key });
    if (!head) return `Image ${f.index + 1} was not uploaded. Upload it again.`;
    if (head.contentLength > MAX_FACE_BYTES) return `Image ${f.index + 1} is larger than 3 MB.`;
    if (!FACE_TYPES[head.contentType]) return `Image ${f.index + 1} must be WebP or JPEG.`;
  }
  return null;
}

function toFace(f) {
  return { index: f.index, key: f.r2Key, url: r2.publicUrl(f.r2Key), width: f.width, height: f.height };
}

function toAsset(a) {
  const out = {
    id: a.id,
    productId: a.productId,
    status: a.status,
    source: a.source,
    sourceRef: a.sourceRef,
    widthMm: a.widthMm,
    lengthMm: a.lengthMm,
    surfaces: a.surfaces,
    finish: a.finish,
    roughness: toNum(a.roughness),
    allowRotation: a.allowRotation,
    faces: (a.faces || []).slice().sort((x, y) => x.index - y.index).map(toFace),
    reviewNote: a.reviewNote,
    reviewedAt: a.reviewedAt,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
  if (a.product) {
    out.product = {
      id: a.product.id,
      name: a.product.name,
      brand: a.product.brand,
      size: a.product.size,
      finish: a.product.finish,
      widthMm: a.product.widthMm,
      lengthMm: a.product.lengthMm,
    };
  }
  if (a.uploader) out.uploader = { id: a.uploader.id, username: a.uploader.username };
  return out;
}

/** Prisma include for the newest approved asset of a product. */
const approvedAssetInclude = {
  where: { status: 'APPROVED', faces: { some: {} } },
  orderBy: { updatedAt: 'desc' },
  take: 1,
  include: { faces: { orderBy: { index: 'asc' } } },
};

/** Prisma where-clause for visualizer-ready products. */
function readyWhere(surface) {
  return {
    widthMm: { not: null },
    lengthMm: { not: null },
    surfaces: surface ? { has: surface } : { isEmpty: false },
    visualizerAssets: { some: approvedAssetInclude.where },
  };
}

/** The `visualizer` field of a product response, or null when the product is not visualizer-ready. */
function visualizerInfo(p) {
  const asset = (p.visualizerAssets || [])[0];
  if (!asset || !p.widthMm || !p.lengthMm || !(p.surfaces || []).length) return null;
  const faces = asset.faces.map(toFace).filter((f) => f.url);
  if (faces.length === 0) return null;
  return {
    assetId: asset.id,
    widthMm: p.widthMm,
    lengthMm: p.lengthMm,
    thicknessMm: toNum(p.thicknessMm),
    surfaces: p.surfaces,
    finish: asset.finish || p.finish || null,
    roughness: toNum(asset.roughness),
    allowRotation: asset.allowRotation,
    faces: faces.map(({ url, width, height }) => ({ url, width, height })),
  };
}

module.exports = {
  SURFACES,
  SOURCES,
  STYLE_TAGS,
  FACE_TYPES,
  MAX_FACE_BYTES,
  faceKeyPrefix,
  parseMm,
  parseList,
  aspectMatches,
  parseAssetBody,
  verifyUploads,
  toAsset,
  approvedAssetInclude,
  readyWhere,
  visualizerInfo,
};
