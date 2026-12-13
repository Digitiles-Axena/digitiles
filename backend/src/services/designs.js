// Saved visualizer designs: validation and response shapes (documentation/visualizer/06-data-api-assets.md).
const { createHmac, randomBytes } = require('crypto');
const r2 = require('./r2Service');

const MODES = ['PHOTO', 'ROOM3D', 'AR_SNAPSHOT'];
/** Modes that keep a room photo and its marks (a live AR snapshot is saved as a photo design). */
const PHOTO_MODES = ['PHOTO', 'AR_SNAPSHOT'];
const ROOM_TYPES = ['bathroom', 'kitchen', 'living', 'bedroom', 'balcony', 'office'];
const SURFACE_IDS = ['floor', 'wall-0', 'wall-1', 'wall-2', 'wall-3'];
const PATTERNS = ['straight', 'brick-half', 'brick-third', 'diagonal', 'herringbone'];
const LIGHTING = ['daylight', 'evening', 'cool'];
const MAX_SURFACES = 12;
const MAX_DESIGNS_PER_USER = 100;
/** Serialized size caps: the room and surfaces are small; the photo marks carry the detected masks (run lengths). */
const MAX_ROOM_JSON = 16 * 1024;
const MAX_CAMERA_JSON = 512 * 1024;
const DESIGN_IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/webp': 'webp' };
const MAX_DESIGN_IMAGE_BYTES = 5 * 1024 * 1024;
const SIGNED_URL_SECONDS = 600;

/**
 * Key prefix for a user's design images (private bucket). The folder is a keyed hash of the user id, not the id: a
 * shared design's image link must not reveal who shared it.
 */
const ownerFolder = (userId) =>
  createHmac('sha256', process.env.JWT_SECRET || 'designs').update(`design-images:${userId}`).digest('hex').slice(0, 24);
const designKeyPrefix = (kind, userId) => `${kind === 'room' ? 'rooms' : 'thumbs'}/${ownerFolder(userId)}/`;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isColour = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const jsonSize = (v) => Buffer.byteLength(JSON.stringify(v), 'utf8');

/** A new share token: 128 random bits, URL-safe. */
const newShareToken = () => randomBytes(16).toString('base64url');
const isShareToken = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{22}$/.test(t);

function parseRoom(room) {
  if (!isObject(room)) return { error: 'room must be an object' };
  if (jsonSize(room) > MAX_ROOM_JSON) return { error: 'room is too large' };
  if (!ROOM_TYPES.includes(room.type)) return { error: `room.type must be one of: ${ROOM_TYPES.join(', ')}` };
  if (!isNum(room.lengthMm, 900, 15000) || !isNum(room.widthMm, 900, 15000)) {
    return { error: 'room.lengthMm and room.widthMm must be between 900 and 15000' };
  }
  if (!isNum(room.heightMm, 2100, 6000)) return { error: 'room.heightMm must be between 2100 and 6000' };
  if (room.lighting !== undefined && !LIGHTING.includes(room.lighting)) {
    return { error: `room.lighting must be one of: ${LIGHTING.join(', ')}` };
  }
  const openings = room.openings === undefined ? [] : room.openings;
  if (!Array.isArray(openings) || openings.length > 12) {
    return { error: 'room.openings must be a list of at most 12' };
  }
  for (const o of openings) {
    if (
      !isObject(o) ||
      !['door', 'window'].includes(o.kind) ||
      !isInt(o.wall, 0, 3) ||
      !isNum(o.offsetMm, 0, 15000) ||
      !isNum(o.widthMm, 1, 15000) ||
      !isNum(o.heightMm, 1, 6000) ||
      !isNum(o.sillMm, 0, 6000)
    ) {
      return { error: 'room.openings has an invalid opening' };
    }
  }
  return { room };
}

/** One surface: tile settings plus the quantity the customer saw (boxes, area), kept for the share page and RFQ. */
function parseSurface(s) {
  if (!isObject(s)) return 'each surface must be an object';
  if (!SURFACE_IDS.includes(s.id)) return `surface id must be one of: ${SURFACE_IDS.join(', ')}`;
  if (s.productId !== null && !isInt(s.productId, 1, 2147483647)) {
    return 'surface productId must be a product id or null';
  }
  if (!PATTERNS.includes(s.pattern)) return `surface pattern must be one of: ${PATTERNS.join(', ')}`;
  if (s.orientation !== 0 && s.orientation !== 90) return 'surface orientation must be 0 or 90';
  if (!isNum(s.groutMm, 0, 10)) return 'surface groutMm must be between 0 and 10';
  if (!isColour(s.groutColour) || !isColour(s.paint)) return 'surface colours must be #RRGGBB';
  if (!isNum(s.offsetU, -6000, 6000) || !isNum(s.offsetV, -6000, 6000)) {
    return 'surface offsets must be between -6000 and 6000 mm';
  }
  if (typeof s.randomRotation !== 'boolean') return 'surface randomRotation must be true or false';
  if (s.tiledHeightMm !== null && !isNum(s.tiledHeightMm, 100, 6000)) {
    return 'surface tiledHeightMm must be between 100 and 6000, or null';
  }
  if (!isInt(s.boxes, 0, 100000)) return 'surface boxes must be a whole number from 0 to 100000';
  if (!isNum(s.areaM2, 0, 10000)) return 'surface areaM2 must be between 0 and 10000';
  return null;
}

/** Only known keys are stored. */
const pickSurface = (s) => ({
  id: s.id,
  productId: s.productId,
  pattern: s.pattern,
  orientation: s.orientation,
  groutMm: s.groutMm,
  groutColour: s.groutColour,
  offsetU: s.offsetU,
  offsetV: s.offsetV,
  randomRotation: s.randomRotation,
  tiledHeightMm: s.tiledHeightMm,
  paint: s.paint,
  boxes: s.boxes,
  areaM2: s.areaM2,
});

function parseSurfaces(list) {
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_SURFACES) {
    return { error: `surfaces must be a list of 1 to ${MAX_SURFACES}` };
  }
  const seen = new Set();
  for (const s of list) {
    const error = parseSurface(s);
    if (error) return { error };
    if (seen.has(s.id)) return { error: 'each surface may appear once' };
    seen.add(s.id);
  }
  if (!list.some((s) => s.productId !== null)) return { error: 'at least one surface needs a product' };
  return { surfaces: list.map(pickSurface) };
}

/** The photo marks: lens, floor rectangle, scale, wall lines, outlines and detected masks. Checked for shape only. */
function parseCamera(camera) {
  if (!isObject(camera)) return { error: 'camera must be an object' };
  if (jsonSize(camera) > MAX_CAMERA_JSON) return { error: 'camera is too large' };
  const quad = camera.quad;
  const point = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => isNum(n, -1e5, 1e5));
  if (!Array.isArray(quad) || quad.length !== 4 || !quad.every(point)) {
    return { error: 'camera.quad must be four [x, y] points' };
  }
  if (camera.focal35 !== null && !isNum(camera.focal35, 5, 300)) {
    return { error: 'camera.focal35 must be a number or null' };
  }
  if (!isObject(camera.scale) || !isNum(camera.scale.mm, 200, 20000)) {
    return { error: 'camera.scale must give a length between 200 and 20000 mm' };
  }
  return { camera };
}

/**
 * Validates a design body. With `partial`, only given fields are checked (PATCH). Product ids are checked against
 * the database by the controller (`productIds`).
 */
function parseDesignBody(b, { partial = false, mode } = {}) {
  const data = {};
  if (!isObject(b)) return { error: 'The body must be a JSON object' };

  if (b.title !== undefined || !partial) {
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    if (title.length < 1 || title.length > 80) return { error: 'title must be 1 to 80 characters' };
    data.title = title;
  }
  if (!partial) {
    if (!MODES.includes(b.mode)) return { error: `mode must be one of: ${MODES.join(', ')}` };
    data.mode = b.mode;
  }
  const designMode = data.mode || mode;

  if (b.roomType !== undefined || !partial) {
    if (!ROOM_TYPES.includes(b.roomType)) return { error: `roomType must be one of: ${ROOM_TYPES.join(', ')}` };
    data.roomType = b.roomType;
  }
  if (b.style !== undefined) {
    if (b.style !== null && (typeof b.style !== 'string' || b.style.length > 40)) {
      return { error: 'style must be at most 40 characters' };
    }
    data.style = b.style || null;
  }
  if (b.room !== undefined || !partial) {
    const r = parseRoom(b.room);
    if (r.error) return r;
    data.room = r.room;
  }
  if (b.surfaces !== undefined || !partial) {
    const r = parseSurfaces(b.surfaces);
    if (r.error) return r;
    data.surfaces = r.surfaces;
  }
  if (PHOTO_MODES.includes(designMode)) {
    if (b.camera !== undefined || !partial) {
      const r = parseCamera(b.camera);
      if (r.error) return r;
      data.camera = r.camera;
    }
    if (!partial) {
      if (typeof b.photoKey !== 'string') return { error: 'photoKey is required for a photo design' };
      if (!isInt(b.photoW, 1, 4096) || !isInt(b.photoH, 1, 4096)) {
        return { error: 'photoW and photoH must be whole numbers up to 4096' };
      }
      data.photoKey = b.photoKey;
      data.photoW = b.photoW;
      data.photoH = b.photoH;
    }
  } else if (b.camera !== undefined && b.camera !== null) {
    return { error: 'camera is only for photo designs' };
  }
  if (b.thumbKey !== undefined || !partial) {
    if (typeof b.thumbKey !== 'string') return { error: 'thumbKey is required' };
    data.thumbKey = b.thumbKey;
  }
  return { data };
}

const productIdsOf = (surfaces) => [...new Set(surfaces.map((s) => s.productId).filter((id) => id !== null))];

/** Total boxes per product, in surface order. */
function productTotals(surfaces) {
  const out = new Map();
  for (const s of surfaces || []) {
    if (s.productId === null) continue;
    const cur = out.get(s.productId) || { productId: s.productId, surfaces: [], quantityBoxes: 0 };
    cur.surfaces.push(s.id);
    cur.quantityBoxes += s.boxes || 0;
    out.set(s.productId, cur);
  }
  return [...out.values()];
}

const signed = (key) =>
  key ? r2.presignGet({ bucket: r2.buckets.private, key, expiresIn: SIGNED_URL_SECONDS }) : Promise.resolve(null);

const shareUrlOf = (token) => (token ? `/visualizer/d/${token}` : null);

async function toSummary(d) {
  return {
    id: d.id,
    title: d.title,
    mode: d.mode,
    roomType: d.roomType,
    thumbUrl: await signed(d.thumbKey),
    products: (d.surfaces || [])
      .filter((s) => s.productId !== null)
      .map((s) => ({ productId: s.productId, surface: s.id, boxes: s.boxes })),
    shareUrl: shareUrlOf(d.shareToken),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

async function toDesign(d) {
  const [photoUrl, thumbUrl] = await Promise.all([signed(d.photoKey), signed(d.thumbKey)]);
  return {
    id: d.id,
    title: d.title,
    mode: d.mode,
    roomType: d.roomType,
    style: d.style,
    room: d.room,
    camera: d.camera,
    surfaces: d.surfaces,
    photo: d.photoKey ? { url: photoUrl, width: d.photoW, height: d.photoH } : null,
    thumbUrl,
    shareUrl: shareUrlOf(d.shareToken),
    sharedAt: d.sharedAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

module.exports = {
  MODES,
  PHOTO_MODES,
  ROOM_TYPES,
  SURFACE_IDS,
  MAX_DESIGNS_PER_USER,
  DESIGN_IMAGE_TYPES,
  MAX_DESIGN_IMAGE_BYTES,
  designKeyPrefix,
  newShareToken,
  isShareToken,
  parseDesignBody,
  productIdsOf,
  productTotals,
  signed,
  toSummary,
  toDesign,
};
