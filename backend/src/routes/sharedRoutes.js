const express = require('express');
const { shared } = require('../controllers/designController');
const { perIpLimit } = require('../middleware/rateLimit');

const router = express.Router();

// Public: anyone with the link. Tokens are 128-bit random, so they cannot be guessed.
router.get('/designs/:token', perIpLimit({ max: 120, windowMs: 60 * 60 * 1000 }), shared);

module.exports = router;
