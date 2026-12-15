const express = require('express');
const partnerOrders = require('../controllers/partnerOrderController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('PARTNER'));

router.get('/', partnerOrders.list);
router.patch('/items/:id', partnerOrders.updateStatus);

module.exports = router;