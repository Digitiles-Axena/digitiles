const express = require('express');
const { accept } = require('../controllers/quotationController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);
router.post('/:id/accept', accept);

module.exports = router;