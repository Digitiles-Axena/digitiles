const express = require('express');
const { tiles } = require('../controllers/calculatorController');
const { advice } = require('../controllers/calculatorAdviceController');
const { authenticate } = require('../middleware/auth');
const { perUserLimit } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/tiles', tiles);
router.post('/advice', authenticate, perUserLimit({ max: 10, windowMs: 60 * 60 * 1000 }), advice);

module.exports = router;