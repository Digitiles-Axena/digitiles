const express = require('express');
const partner = require('../controllers/partnerRfqController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, requireRole('PARTNER'));

router.get('/rfqs', partner.listRfqs);
router.post('/rfqs/:id/quotations', partner.submitQuotation);
router.get('/quotations', partner.myQuotations);

module.exports = router;