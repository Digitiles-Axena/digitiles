const express = require('express');
const { partnerList, partnerCreate, partnerUpdate } = require('../controllers/visualizerAssetController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('PARTNER'));

router.get('/', partnerList);
router.post('/', partnerCreate);
router.patch('/:id', partnerUpdate);

module.exports = router;
