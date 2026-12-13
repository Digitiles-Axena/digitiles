const segmenter = require('../services/segmenter');

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SETS = 8;
const MAX_POINTS = 16;

/** Prompt sets from the query: 1–8 lists of 1–16 [x, y, label] points, x and y in 0..1, label 0 or 1. */
function parsePrompts(text) {
  let sets;
  try {
    sets = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(sets) || sets.length < 1 || sets.length > MAX_SETS) return null;
  for (const points of sets) {
    if (!Array.isArray(points) || points.length < 1 || points.length > MAX_POINTS) return null;
    for (const p of points) {
      if (!Array.isArray(p) || p.length !== 3) return null;
      const [x, y, label] = p;
      if (![x, y].every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1)) return null;
      if (label !== 0 && label !== 1) return null;
    }
  }
  return sets;
}

/** The photo from the raw request body as { buffer, contentType }, or null after answering with the problem. */
function photoOf(req, res) {
  if (!segmenter.isEnabled()) {
    res.status(503).json({ error: 'Server detection is not available right now' });
    return null;
  }
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!TYPES.includes(type)) {
    res.status(415).json({ error: `The photo must be one of: ${TYPES.join(', ')}` });
    return null;
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    res.status(400).json({ error: 'Send the photo as the request body' });
    return null;
  }
  if (req.body.length > MAX_BYTES) {
    res.status(413).json({ error: 'The photo must be at most 2 MB' });
    return null;
  }
  return { buffer: req.body, contentType: type };
}

/** Answers a model failure: busy (503 with Retry-After), an unreadable photo (400) or anything else (500). */
function failed(res, e, what) {
  if (e instanceof segmenter.SegmentError) {
    if (e.code === 'busy') {
      res.set('Retry-After', '10');
      return res.status(503).json({ error: 'Server detection is busy. Please try again shortly.' });
    }
    return res.status(400).json({ error: e.message });
  }
  console.error(`${what} failed:`, e);
  return res.status(500).json({ error: `${what} failed on this photo` });
}

/**
 * POST /api/visualizer/segment?prompts=[[[x,y,label],...],...] with the photo as the raw request body.
 * The fallback for phones that cannot run detection themselves. The photo is processed in memory and not kept.
 */
exports.segment = async (req, res) => {
  const photo = photoOf(req, res);
  if (!photo) return undefined;
  const sets = parsePrompts(String(req.query.prompts || ''));
  if (!sets) {
    return res.status(400).json({
      error: `prompts must be 1-${MAX_SETS} lists of 1-${MAX_POINTS} [x, y, label] points (x, y from 0 to 1; label 0 or 1)`,
    });
  }

  try {
    return res.json(await segmenter.segment(photo, sets));
  } catch (e) {
    return failed(res, e, 'Detection');
  }
};

/**
 * POST /api/visualizer/depth with the photo as the raw request body: the room's relative depth for the wall layout,
 * as { width, height, data } (base64 of 16-bit little-endian values, larger = nearer). The fallback for phones that
 * cannot run the depth model themselves. The photo is processed in memory and not kept.
 */
exports.depth = async (req, res) => {
  const photo = photoOf(req, res);
  if (!photo) return undefined;
  try {
    return res.json(await segmenter.depth(photo));
  } catch (e) {
    return failed(res, e, 'Measuring the room');
  }
};

exports.parsePrompts = parsePrompts;
