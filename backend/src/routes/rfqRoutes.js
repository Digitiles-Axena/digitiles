const express = require('express');
const rfq = require('../controllers/rfqController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.post('/', rfq.create);
router.get('/', rfq.mine);
router.get('/:id', rfq.getOne);
router.get('/:id/quotations', rfq.quotations);
router.post('/:id/close', rfq.close);

module.exports = router;