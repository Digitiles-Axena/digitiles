const express = require('express');
const { tiles } = require('../controllers/calculatorController');
const { advice } = require('../controllers/calculatorAdviceController');
const { authenticate } = require('../middleware/auth');
const { perUserLimit, perIpLimit } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/tiles', perIpLimit({ max: 120, windowMs: 60 * 60 * 1000 }), tiles);
router.post('/advice', authenticate, perUserLimit({ max: 10, windowMs: 60 * 60 * 1000 }), advice);

module.exports = router;