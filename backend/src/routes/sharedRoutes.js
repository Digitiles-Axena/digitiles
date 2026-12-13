const express = require('express');
const { shared } = require('../controllers/designController');

const router = express.Router();

// Public: anyone with the link. Tokens are 128-bit random, so they cannot be guessed.
router.get('/designs/:token', shared);

module.exports = router;
