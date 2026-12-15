const express = require('express');
const orders = require('../controllers/orderController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.post('/', orders.checkout);
router.get('/', orders.mine);
router.get('/:id', orders.getOne);
router.post('/:id/cancel', orders.cancel);
module.exports = router;