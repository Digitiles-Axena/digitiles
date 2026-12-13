const express = require('express');
const { createUpload } = require('../controllers/visualizerUploadController');
const { segment, depth } = require('../controllers/visualizerSegmentController');
const { recommend } = require('../controllers/visualizerRecommendController');
const { record } = require('../controllers/visualizerEventController');
const { authenticate } = require('../middleware/auth');
const { perIpLimit, perUserLimit } = require('../middleware/rateLimit');

const router = express.Router();

const rawPhoto = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '2mb' });
const photoBody = (req, res, next) =>
  rawPhoto(req, res, (err) => {
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'The photo must be at most 2 MB' });
    if (err) return res.status(400).json({ error: 'The photo could not be read' });
    next();
  });

router.post(
  '/uploads',
  authenticate,
  perUserLimit({ max: 120, windowMs: 60 * 60 * 1000, message: 'Too many uploads. Please try again later.' }),
  createUpload
);

// The photo is the raw body (the global JSON parser leaves it alone).
router.post(
  '/segment',
  authenticate,
  perUserLimit({ max: 20, windowMs: 60 * 60 * 1000, message: 'Too many detection requests. Please try again later.' }),
  photoBody,
  segment
);

// Room depth for the wall layout, the fallback for phones that cannot run the depth model (same rules as /segment).
router.post(
  '/depth',
  authenticate,
  perUserLimit({ max: 20, windowMs: 60 * 60 * 1000, message: 'Too many room measuring requests. Please try again later.' }),
  photoBody,
  depth
);

// Tile suggestions from the catalogue (AI when configured, ranked rules otherwise).
router.post(
  '/recommend',
  authenticate,
  perUserLimit({ max: 20, windowMs: 60 * 60 * 1000, message: 'Too many suggestion requests. Please try again later.' }),
  recommend
);

// Anonymous analytics events, batched by the browser. Text bodies are JSON sent without a CORS preflight.
router.post(
  '/events',
  perIpLimit({ max: 60, windowMs: 60 * 60 * 1000, message: 'Too many events. Please try again later.' }),
  express.text({ type: 'text/plain', limit: '16kb' }),
  record
);

module.exports = router;
